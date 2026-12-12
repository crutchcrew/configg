import { RuleTester } from 'oxlint/plugins-dev'
import { describe, it } from 'vite-plus/test'

import { preferTemplateCoercion } from '../src/rules/prefer-template-coercion.ts'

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

const valid: RuleTester.TestCases['valid'] = [
	'const text = `${error}`',
	// Passed as a function, not called
	'const names = ids.map(String)',
	'const pattern = String.raw`\\d+`',
	'const empty = String()',
	'const joined = String(...parts)',
	'const wrapper = new String(value)',
	'const text = String?.(value)',
	// A local `String` is not the global
	'function String(value: number) { return value } const text = String(1)',
	'import { String } from "./effect"; const schema = String(input)',
	'const text = Utils.String(value)',
]

const invalid: RuleTester.TestCases['invalid'] = [
	{
		code: 'expect(String(error)).toContain("failed")',
		output: 'expect(`${error}`).toContain("failed")',
		errors: [{ messageId: 'templateCoercion' }],
	},
	{
		code: 'const label = String(count + 1)',
		output: 'const label = `${count + 1}`',
		errors: [{ messageId: 'templateCoercion' }],
	},
	{
		code: 'const id = String(user?.id ?? "none").padStart(4)',
		output: 'const id = `${user?.id ?? "none"}`.padStart(4)',
		errors: [{ messageId: 'templateCoercion' }],
	},
	{
		code: 'const names = ids.map((id) => String(id))',
		output: 'const names = ids.map((id) => `${id}`)',
		errors: [{ messageId: 'templateCoercion' }],
	},
	// Without semicolons, a template opening a statement would tag the call before it
	{
		code: 'log()\nString(value).trim()',
		output: 'log()\n;`${value}`.trim()',
		errors: [{ messageId: 'templateCoercion' }],
	},
	{
		code: 'log();\nString(value).trim()',
		output: 'log();\n`${value}`.trim()',
		errors: [{ messageId: 'templateCoercion' }],
	},
	{
		code: 'String(value).trim()',
		output: '`${value}`.trim()',
		errors: [{ messageId: 'templateCoercion' }],
	},
	// The fix would drop the comment
	{
		code: 'const text = String(/* why */ value)',
		output: null,
		errors: [{ messageId: 'templateCoercion' }],
	},
	// A `;` in an unbraced body would empty it
	{
		code: 'if (ready) String(value).trim()\nelse String(other).trim()',
		output: 'if (ready) `${value}`.trim()\nelse `${other}`.trim()',
		errors: [{ messageId: 'templateCoercion' }, { messageId: 'templateCoercion' }],
	},
	{
		code: 'function run() {\n\tString(value).trim()\n}',
		output: 'function run() {\n\t`${value}`.trim()\n}',
		errors: [{ messageId: 'templateCoercion' }],
	},
	{
		code: 'const nested = String(String(value))',
		output: 'const nested = `${String(value)}`',
		errors: [{ messageId: 'templateCoercion' }, { messageId: 'templateCoercion' }],
	},
]

describe('configg/prefer-template-coercion', () => {
	ruleTester.run('prefer-template-coercion', preferTemplateCoercion, { valid, invalid })
})
