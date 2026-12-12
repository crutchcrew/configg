import { RuleTester } from 'oxlint/plugins-dev'
import { describe, it } from 'vite-plus/test'

import { preferStringLiterals } from '../src/rules/prefer-string-literals.ts'

// RuleTester needs Node.js, so this spec runs under `vp test` (Vitest) rather than `bun test`
RuleTester.describe = (text, fn): void => {
	describe(text, fn)
}

RuleTester.it = (text, fn): void => {
	it(text, fn)
}

const ruleTester = new RuleTester({
	languageOptions: { parserOptions: { lang: 'ts' }, sourceType: 'module' },
})

// Test code is written with quotes so the backticks under test stay readable
const valid: RuleTester.TestCases['valid'] = [
	"const label = 'plain'",
	'const label = `Hello, ${name}`',
	'const query = sql`select 1`',
	'const pattern = String.raw`\\d+`',
	'const block = `first\nsecond`',
	// In quotes, `${` reads as a placeholder that doesn't interpolate
	'const text = `\\${name}`',
	'type Greeting = `hello ${string}`',
]

const invalid: RuleTester.TestCases['invalid'] = [
	{
		code: 'const label = `plain`',
		output: "const label = 'plain'",
		errors: [{ messageId: 'stringLiteral' }],
	},
	{
		code: 'expect(text).toContain(`foreign_key_check failed`)',
		output: "expect(text).toContain('foreign_key_check failed')",
		errors: [{ messageId: 'stringLiteral' }],
	},
	// A single quote inside: double quotes need no escape
	{
		code: "const label = `it's`",
		output: 'const label = "it\'s"',
		errors: [{ messageId: 'stringLiteral' }],
	},
	// Escapes only backticks need lose their backslash; the rest stay as written
	{
		code: 'const label = `a \\` b \\$c \\n \\\\`',
		output: "const label = 'a ` b $c \\n \\\\'",
		errors: [{ messageId: 'stringLiteral' }],
	},
	// Both quote kinds inside: single quotes, escaped
	{
		code: 'const quoted = `it\'s "here"`',
		output: String.raw`const quoted = 'it\'s "here"'`,
		errors: [{ messageId: 'stringLiteral' }],
	},
	{
		code: 'const empty = ``',
		output: "const empty = ''",
		errors: [{ messageId: 'stringLiteral' }],
	},
	{
		code: 'type Name = `plain`',
		output: "type Name = 'plain'",
		errors: [{ messageId: 'stringLiteral' }],
	},
	// On its own as a statement it could turn into a directive, so there is no fix
	{
		code: '`use strict`',
		output: null,
		errors: [{ messageId: 'stringLiteral' }],
	},
]

describe('configg/prefer-string-literals', () => {
	ruleTester.run('prefer-string-literals', preferStringLiterals, { valid, invalid })
})
