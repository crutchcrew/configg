import { defineRule, type ESTree } from '@oxlint/plugins'

import {
	type Callback,
	hasTypePredicate,
	isArrayType,
	isCallback,
	isGlobalName,
	isOptionalChain,
	isReadonlyType,
	isStringRecordType,
	methodCall,
} from '../shared/syntax.ts'

/** Array methods whose callback TypeScript types from the array, so an annotation on its parameters is redundant. */
const CALLBACK_METHODS = new Set([
	'every',
	'filter',
	'find',
	'findIndex',
	'findLast',
	'findLastIndex',
	'flatMap',
	'forEach',
	'map',
	'reduce',
	'reduceRight',
	'some',
	'sort',
	'toSorted',
])

/** Array methods whose type parameter is the result's element type. */
const ELEMENT_TYPE_METHODS = new Set(['flatMap', 'map'])

/** Array methods whose type parameter is the whole result type. */
const RESULT_TYPE_METHODS = new Set(['reduce', 'reduceRight'])

/** Static `Array` methods whose type parameter is the result's element type. */
const ARRAY_STATIC_METHODS = new Set(['from', 'of'])

/** `Array.from` takes a second type argument, the result's element type, when it maps. */
function arrayFromCall(call: ESTree.CallExpression): string {
	return call.arguments.length > 1 ? 'Array.from<T, U>()' : 'Array.from<T>()'
}

/** Whether the call has a type parameter that a type for its callback or result can move into. */
function hasTypeArguments(call: ESTree.CallExpression): boolean {
	return call.typeArguments !== null && call.typeArguments !== undefined
}

function takesTypeArgument(name: string, call: ESTree.CallExpression): boolean {
	if (hasTypeArguments(call)) {
		return false
	}

	// `reduce<U>()` is the overload with an initial value
	if (RESULT_TYPE_METHODS.has(name)) {
		return call.arguments.length > 1
	}

	// `filter<S>()` is the overload for a type-predicate callback
	if (name === 'filter') {
		return hasTypePredicate(call.arguments[0])
	}

	return ELEMENT_TYPE_METHODS.has(name)
}

interface ResultReport {
	readonly messageId: 'resultAnnotation' | 'redundantResultAnnotation'
	readonly call: string
}

// Without a type parameter to move into, or with the type argument already written, the annotation only repeats
function annotationReport(rewrite: string, movable: boolean): ResultReport {
	return movable
		? { messageId: 'resultAnnotation', call: rewrite }
		: { messageId: 'redundantResultAnnotation', call: rewrite }
}

/**
 * How to report an annotation on the result of `initializer`, with the call it could move into as a type argument,
 * written for the message: `.map<T>()`. Readonly arrays, tuples and other shapes the type argument can't produce stay
 * allowed, since the annotation says something there.
 */
function resultReport(type: ESTree.TSType, initializer: ESTree.Expression): ResultReport | null {
	const target = methodCall(initializer)

	if (target === null) {
		return null
	}

	const { name, object, call } = target

	if (RESULT_TYPE_METHODS.has(name)) {
		// `reduce<T>()` would make a `readonly` accumulator, and the annotation on `items?.reduce()` adds `undefined`
		if (isReadonlyType(type) || isOptionalChain(initializer)) {
			return null
		}

		return annotationReport(`.${name}<T>()`, takesTypeArgument(name, call))
	}

	if ((ELEMENT_TYPE_METHODS.has(name) || name === 'filter') && isArrayType(type)) {
		return annotationReport(`.${name}<T>()`, takesTypeArgument(name, call))
	}

	if (ARRAY_STATIC_METHODS.has(name) && isGlobalName(object, 'Array') && isArrayType(type)) {
		return annotationReport(
			name === 'from' ? arrayFromCall(call) : `Array.${name}<T>()`,
			!hasTypeArguments(call),
		)
	}

	if (name === 'fromEntries' && isGlobalName(object, 'Object') && isStringRecordType(type)) {
		return annotationReport('Object.fromEntries<T>()', !hasTypeArguments(call))
	}

	return null
}

function parameterAnnotation(parameter: ESTree.ParamPattern): ESTree.TSTypeAnnotation | null {
	if (parameter.type === 'AssignmentPattern') {
		return parameter.left.typeAnnotation ?? null
	}

	// An explicit `this` parameter types the callback's `this`, which the array doesn't
	if (
		parameter.type === 'TSParameterProperty' ||
		(parameter.type === 'Identifier' && parameter.name === 'this')
	) {
		return null
	}

	return parameter.typeAnnotation ?? null
}

interface TypedCallback {
	readonly method: string
	readonly callback: Callback
	/** The call with the type argument a type for the callback belongs in, or null when the method has none. */
	readonly generic: string | null
}

/** The callback of an array method call, whose parameters the call already types. */
function typedCallback(node: ESTree.CallExpression): TypedCallback | null {
	const target = methodCall(node)

	if (target === null) {
		return null
	}

	const { name, object, call } = target
	const [first, second] = call.arguments

	if (name === 'from' && isGlobalName(object, 'Array')) {
		return isCallback(second)
			? {
					method: 'Array.from',
					callback: second,
					generic: hasTypeArguments(call) ? null : arrayFromCall(call),
				}
			: null
	}

	if (!CALLBACK_METHODS.has(name) || !isCallback(first)) {
		return null
	}

	const generic = takesTypeArgument(name, call) ? `.${name}<T>()` : null

	return { method: `.${name}`, callback: first, generic }
}

/**
 * Require types to come from inference around array methods. A callback passed to `map`, `filter`, `reduce` and the
 * rest is typed by the array it is called on, so annotating its parameters can only repeat that type or replace it with
 * a looser one. A variable annotated with the result's type should pass that type to the call instead, so the type is
 * checked where the value is built.
 */
export const preferInferredTypes = defineRule({
	meta: {
		type: 'suggestion',
		docs: {
			description:
				'Require array method callbacks to take their parameter types from the call, and result types to go in the type argument.',
			url: 'https://github.com/crutchcrew/configg/blob/main/packages/oxlint-plugin/docs/rules/prefer-inferred-types.md',
		},
		messages: {
			callbackParameter:
				'`{{method}}()` already types this parameter from the array, so drop the annotation.',
			genericCallbackParameter:
				'`{{method}}()` already types this parameter from the array, so drop the annotation. To name a type, pass it as the type argument: `{{call}}`.',
			redundantResultAnnotation: 'The call infers this type, so drop the annotation.',
			resultAnnotation:
				'The call infers this type, so drop the annotation. To name the type, pass it as the type argument: `{{call}}`.',
		},
		schema: [],
	},
	create(context) {
		function checkAnnotation(
			annotation: ESTree.TSTypeAnnotation | null | undefined,
			initializer: ESTree.Expression | null,
		): void {
			if (annotation === null || annotation === undefined || initializer === null) {
				return
			}

			const report = resultReport(annotation.typeAnnotation, initializer)

			if (report !== null) {
				context.report({
					node: annotation,
					messageId: report.messageId,
					data: { call: report.call },
				})
			}
		}

		return {
			CallExpression(node): void {
				const target = typedCallback(node)

				if (target === null) {
					return
				}

				const { method, callback, generic } = target

				for (const parameter of callback.params) {
					const annotation = parameterAnnotation(parameter)

					if (annotation !== null) {
						context.report({
							node: annotation,
							messageId: generic === null ? 'callbackParameter' : 'genericCallbackParameter',
							data: { method, call: generic ?? '' },
						})
					}
				}
			},
			VariableDeclarator(node): void {
				if (node.id.type === 'Identifier') {
					checkAnnotation(node.id.typeAnnotation, node.init)
				}
			},
			PropertyDefinition(node): void {
				checkAnnotation(node.typeAnnotation, node.value)
			},
		}
	},
})
