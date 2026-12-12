import type { ESTree } from '@oxlint/plugins'

/* Syntax helpers for rules that match array method calls. */

export interface MethodCall {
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
export function methodCall(node: ESTree.Expression): MethodCall | null {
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

export function isGlobalName(node: ESTree.Expression, name: string): boolean {
	const unwrapped = unwrap(node)

	return unwrapped.type === 'Identifier' && unwrapped.name === name
}

export function isArrayType(type: ESTree.TSType): boolean {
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

export function isStringRecordType(type: ESTree.TSType): boolean {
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

	// A `readonly` index signature says more than `Object.fromEntries<T>()` can
	return (
		member?.type === 'TSIndexSignature' &&
		!member.readonly &&
		member.parameters[0]?.typeAnnotation.typeAnnotation.type === 'TSStringKeyword'
	)
}

export type Callback = ESTree.ArrowFunctionExpression | ESTree.Function

export function isCallback(node: ESTree.Node | undefined): node is Callback {
	return node?.type === 'ArrowFunctionExpression' || node?.type === 'FunctionExpression'
}

/** Whether `filter`'s callback declares a type predicate, which its generic overload needs. */
export function hasTypePredicate(node: ESTree.Node | undefined): boolean {
	return isCallback(node) && node.returnType?.typeAnnotation.type === 'TSTypePredicate'
}
