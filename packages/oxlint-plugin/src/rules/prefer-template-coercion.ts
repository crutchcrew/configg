import { defineRule, type ESTree, type Scope, type SourceCode } from '@oxlint/plugins'

/** Whether `String` here is a binding the code declares, such as an import or a function, rather than the global. */
function isDeclaredLocally(
	sourceCode: SourceCode,
	identifier: ESTree.IdentifierReference,
): boolean {
	let scope: Scope | null = sourceCode.getScope(identifier)

	while (scope !== null) {
		const variable = scope.set.get(identifier.name)

		if (variable !== undefined) {
			return variable.defs.length > 0
		}

		scope = scope.upper
	}

	return false
}

/** Nodes whose statements follow one another, so a statement there may continue the one before it. */
const STATEMENT_LISTS = new Set([
	'BlockStatement',
	'Program',
	'StaticBlock',
	'SwitchCase',
	'TSModuleBlock',
])

/** Tokens a statement in a list can follow without continuing an expression. */
const STATEMENT_STARTS = new Set([';', ':', '{'])

/**
 * Whether `node` opens an expression statement in a statement list, where without semicolons a line break before it
 * may not end the statement before. An `if` or loop body is left alone: a `;` there would empty it.
 */
function startsListedStatement(node: ESTree.CallExpression): boolean {
	let current: ESTree.Node | null = node.parent

	while (current !== null && current.start === node.start) {
		if (current.type === 'ExpressionStatement') {
			return STATEMENT_LISTS.has(current.parent.type)
		}

		current = current.parent
	}

	return false
}

/**
 * Reports `String(value)` and fixes it to `` `${value}` ``. A template literal turns a value into a string the same
 * way, and type-aware `typescript/restrict-template-expressions` then checks what goes in, which it can't do for a
 * `String()` call.
 */
export const preferTemplateCoercion = defineRule({
	meta: {
		type: 'suggestion',
		docs: {
			description:
				'Require template literals, not `String()` calls, to turn a value into a string.',
			url: 'https://github.com/crutchcrew/configg/blob/main/packages/oxlint-plugin/docs/rules/prefer-template-coercion.md',
		},
		fixable: 'code',
		messages: {
			templateCoercion: 'Use a template literal instead of calling `String()`.',
		},
		schema: [],
	},
	create(context) {
		const { sourceCode } = context

		return {
			CallExpression(node): void {
				const { callee, arguments: args } = node
				const [argument] = args

				if (
					callee.type !== 'Identifier' ||
					callee.name !== 'String' ||
					node.optional ||
					args.length !== 1 ||
					argument === undefined ||
					argument.type === 'SpreadElement' ||
					isDeclaredLocally(sourceCode, callee)
				) {
					return
				}

				const template = `\`\${${sourceCode.getText(argument)}}\``
				// Without semicolons, a template opening a statement would tag the expression before it
				const before = startsListedStatement(node) ? sourceCode.getTokenBefore(node) : null
				const guard = before === null || STATEMENT_STARTS.has(before.value) ? '' : ';'

				context.report({
					node,
					messageId: 'templateCoercion',
					// A comment in the call, such as a lint directive, would be lost, so leave those to hand
					fix: (fixer) =>
						sourceCode.getCommentsInside(node).length > 0
							? null
							: fixer.replaceText(node, `${guard}${template}`),
				})
			},
		}
	},
})
