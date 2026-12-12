import { defineRule, type ESTree } from '@oxlint/plugins'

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

/** Callback methods that take a type parameter, which is where a type for the callback belongs. */
const GENERIC_CALLBACK_METHODS = new Set([
	'.filter',
	'.flatMap',
	'.map',
	'.reduce',
	'.reduceRight',
	'Array.from',
])

/** Array methods whose type parameter is the result's element type (`filter`'s needs a type-predicate callback). */
const ELEMENT_TYPE_METHODS = new Set(['filter', 'flatMap', 'map'])

/** Array methods whose type parameter is the whole result type. */
const RESULT_TYPE_METHODS = new Set(['reduce', 'reduceRight'])

/** Static `Array` methods whose type parameter is the result's element type. */
const ARRAY_STATIC_METHODS = new Set(['from', 'of'])

interface MethodCall {
	readonly name: string
	readonly object: ESTree.Expression
	readonly call: ESTree.CallExpression
}

function unwrap(node: ESTree.Expression): ESTree.Expression {
	let current = node

	while (current.type === 'ParenthesizedExpression' || current.type === 'ChainExpression') {
		current = current.expression
	}

	return current
}

/** The method name and receiver of a call such as `items.map(…)`, `items?.map(…)` or `Array.from(…)`. */
function methodCall(node: ESTree.Expression): MethodCall | null {
	const call = unwrap(node)

	if (call.type !== 'CallExpression') {
		return null
	}

	const callee = unwrap(call.callee)

	if (
		callee.type !== 'MemberExpression' ||
		callee.computed ||
		callee.property.type !== 'Identifier'
	) {
		return null
	}

	return { name: callee.property.name, object: callee.object, call }
}

function isGlobalName(node: ESTree.Expression, name: string): boolean {
	const unwrapped = unwrap(node)

	return unwrapped.type === 'Identifier' && unwrapped.name === name
}

function isArrayType(type: ESTree.TSType): boolean {
	if (type.type === 'TSArrayType') {
		return true
	}

	if (type.type === 'TSParenthesizedType') {
		return isArrayType(type.typeAnnotation)
	}

	return (
		type.type === 'TSTypeReference' &&
		type.typeName.type === 'Identifier' &&
		type.typeName.name === 'Array'
	)
}

function isStringRecordType(type: ESTree.TSType): boolean {
	if (
		type.type === 'TSTypeReference' &&
		type.typeName.type === 'Identifier' &&
		type.typeName.name === 'Record'
	) {
		return type.typeArguments?.params[0]?.type === 'TSStringKeyword'
	}

	if (type.type !== 'TSTypeLiteral' || type.members.length !== 1) {
		return false
	}

	const [member] = type.members

	return (
		member?.type === 'TSIndexSignature' &&
		member.parameters[0]?.typeAnnotation.typeAnnotation.type === 'TSStringKeyword'
	)
}

/**
 * The call the annotation could move into as a type argument, written for the message: `.map<T>()`. Readonly arrays,
 * tuples and other shapes the type argument can't produce stay allowed, since the annotation says something there.
 */
function typeArgumentTarget(type: ESTree.TSType, initializer: ESTree.Expression): string | null {
	const target = methodCall(initializer)

	if (target === null) {
		return null
	}

	const { name, object } = target

	if (RESULT_TYPE_METHODS.has(name)) {
		return `.${name}<T>()`
	}

	if (ELEMENT_TYPE_METHODS.has(name) && isArrayType(type)) {
		return `.${name}<T>()`
	}

	if (ARRAY_STATIC_METHODS.has(name) && isGlobalName(object, 'Array') && isArrayType(type)) {
		return `Array.${name}<T>()`
	}

	if (name === 'fromEntries' && isGlobalName(object, 'Object') && isStringRecordType(type)) {
		return 'Object.fromEntries<T>()'
	}

	return null
}

function parameterAnnotation(parameter: ESTree.ParamPattern): ESTree.TSTypeAnnotation | null {
	if (parameter.type === 'AssignmentPattern') {
		return parameter.left.typeAnnotation ?? null
	}

	if (parameter.type === 'TSParameterProperty') {
		return null
	}

	return parameter.typeAnnotation ?? null
}

type Callback = ESTree.ArrowFunctionExpression | ESTree.Function

function isCallback(node: ESTree.Node | undefined): node is Callback {
	return node?.type === 'ArrowFunctionExpression' || node?.type === 'FunctionExpression'
}

/** The callback of an array method call, whose parameters the call already types. */
function typedCallback(
	node: ESTree.CallExpression,
): { readonly method: string; readonly callback: Callback } | null {
	const target = methodCall(node)

	if (target === null) {
		return null
	}

	const { name, object, call } = target
	const [first, second] = call.arguments

	if (name === 'from' && isGlobalName(object, 'Array')) {
		return isCallback(second) ? { method: 'Array.from', callback: second } : null
	}

	return CALLBACK_METHODS.has(name) && isCallback(first)
		? { method: `.${name}`, callback: first }
		: null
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
				'`{{method}}()` already types this parameter from the array, so drop the annotation. To name a type, pass it as the type argument: `{{method}}<T>()`.',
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

			const call = typeArgumentTarget(annotation.typeAnnotation, initializer)

			if (call !== null) {
				context.report({ node: annotation, messageId: 'resultAnnotation', data: { call } })
			}
		}

		return {
			CallExpression(node): void {
				const target = typedCallback(node)

				if (target === null) {
					return
				}

				const { method, callback } = target

				const messageId = GENERIC_CALLBACK_METHODS.has(method)
					? 'genericCallbackParameter'
					: 'callbackParameter'

				for (const parameter of callback.params) {
					const annotation = parameterAnnotation(parameter)

					if (annotation !== null) {
						context.report({ node: annotation, messageId, data: { method } })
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
