import { defineRule, type ESTree } from '@oxlint/plugins'

const LINE_BREAK = /[\n\r\u2028\u2029]/u

/**
 * Whether the template uses something only backticks give: a placeholder, a tag, or a line break. An escaped `\${`
 * counts too: in quotes it reads as a placeholder that doesn't interpolate.
 */
function needsBackticks(node: ESTree.TemplateLiteral): boolean {
	if (node.expressions.length > 0) {
		return true
	}

	if (node.parent.type === 'TaggedTemplateExpression' && node.parent.quasi === node) {
		return true
	}

	return node.quasis.some(
		(quasi) => LINE_BREAK.test(quasi.value.raw) || (quasi.value.cooked ?? '').includes('${'),
	)
}

/** Single quotes, or double quotes when only they avoid escaping. */
function pickQuote(text: string): "'" | '"' {
	return text.includes("'") && !text.includes('"') ? '"' : "'"
}

/** Rewrites a template's raw text as the body of a quoted string: `` \` `` and `\$` lose their backslash. */
function quoteRaw(raw: string, quote: "'" | '"'): string {
	let body = ''
	let index = 0

	while (index < raw.length) {
		const char = raw.charAt(index)
		const next = raw.charAt(index + 1)

		if (char === '\\') {
			body += next === '`' || next === '$' ? next : `${char}${next}`
			index += 2
		} else {
			body += char === quote ? `\\${char}` : char
			index += 1
		}
	}

	return `${quote}${body}${quote}`
}

/**
 * Reports a template literal with no placeholder, tag or line break and fixes it to a quoted string, so backticks always
 * mean a template.
 */
export const preferStringLiterals = defineRule({
	meta: {
		type: 'suggestion',
		docs: {
			description:
				'Require quotes, not backticks, for strings that use no template literal feature.',
			url: 'https://github.com/crutchcrew/configg/blob/main/packages/oxlint-plugin/docs/rules/prefer-string-literals.md',
		},
		fixable: 'code',
		messages: {
			stringLiteral: 'This template literal has no placeholder, tag or line break, so use quotes.',
		},
		schema: [],
	},
	create(context) {
		return {
			TemplateLiteral(node): void {
				const [quasi] = node.quasis

				if (needsBackticks(node) || quasi === undefined) {
					return
				}

				const quote = pickQuote(quasi.value.cooked ?? quasi.value.raw)

				context.report({
					node,
					messageId: 'stringLiteral',
					// As a statement on its own, a quoted string could become a directive such as 'use strict'
					fix: (fixer) =>
						node.parent.type === 'ExpressionStatement'
							? null
							: fixer.replaceText(node, quoteRaw(quasi.value.raw, quote)),
				})
			},
		}
	},
})
