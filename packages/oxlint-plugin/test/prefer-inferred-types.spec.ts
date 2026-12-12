import { RuleTester } from 'oxlint/plugins-dev'
import { describe, it } from 'vite-plus/test'

import { preferInferredTypes } from '../src/rules/prefer-inferred-types.ts'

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
	'const links = view.links.flatMap<ChannelLink>((link) => [link])',
	'const names = users.map((user) => user.name)',
	'const total = items.reduce<number>((sum, item) => sum + item.size, 0)',
	// The annotation adds `readonly`, which the type argument can't
	'const slugs: readonly string[] = sections.flatMap((section) => section.pages)',
	'const pair: [string, number] = entries.map((entry) => entry.key)',
	// Not an array method, so nothing types the callback from an array
	'const handler = on("click", (event: MouseEvent) => event.target)',
	'promise.then((value: string) => value)',
	// The annotation is on a value built from the call, not on the call's result
	'const first: User = users.map((user) => user)[0]',
	'const keys: string[] = Object.keys(record)',
	'const values: Map<string, number> = Object.fromEntries(entries)',
	'const items = Array.from({ length: 3 }, (_, index) => index)',
	'class Store { items = list.map((item) => item.id) }',
	// A `readonly` index signature says more than the type argument can
	'const table: { readonly [id: string]: number } = Object.fromEntries(pairs)',
	// The array doesn't type an explicit `this` parameter
	'users.map(function (this: Context, user) { return this.prefix + user.name }, context)',
	// `reduce<T>()` would make the accumulator `readonly` too
	'const ids: ReadonlyArray<string> = items.reduce((all, item) => all.concat(item.id), [])',
	// Through `?.` the annotation adds `undefined`, which the type argument can't
	'const total: number | undefined = items?.reduce((sum, item) => sum + item, 0)',
]

const invalid: RuleTester.TestCases['invalid'] = [
	{
		code: 'const links: ChannelLink[] = view.links.flatMap((link: { title?: string }) => [link])',
		errors: [
			{ messageId: 'resultAnnotation', data: { call: '.flatMap<T>()' } },
			{
				messageId: 'genericCallbackParameter',
				data: { method: '.flatMap', call: '.flatMap<T>()' },
			},
		],
	},
	{
		code: 'const names: Array<string> = users.map((user) => user.name)',
		errors: [{ messageId: 'resultAnnotation', data: { call: '.map<T>()' } }],
	},
	{
		code: 'let scored: Candidate[] = (videos ?? []).map((video) => score(video))',
		errors: [{ messageId: 'resultAnnotation', data: { call: '.map<T>()' } }],
	},
	{
		code: 'const live: Video[] = videos.filter((video): video is Video => video.live)',
		errors: [{ messageId: 'resultAnnotation', data: { call: '.filter<T>()' } }],
	},
	// Without a type predicate there is no `filter<S>()` to move the type into
	{
		code: 'const live: Video[] = videos.filter((video) => video.live)',
		errors: [{ messageId: 'redundantResultAnnotation' }],
	},
	{
		code: 'users.filter((user: User) => user.admin)',
		errors: [{ messageId: 'callbackParameter', data: { method: '.filter' } }],
	},
	{
		code: 'const byId: Record<string, User> = users.reduce((all, user) => all, {})',
		errors: [{ messageId: 'resultAnnotation', data: { call: '.reduce<T>()' } }],
	},
	{
		code: 'const results: (R | undefined)[] = Array.from({ length: count })',
		errors: [{ messageId: 'resultAnnotation', data: { call: 'Array.from<T>()' } }],
	},
	// Mapping adds `Array.from`'s second type argument, the result's element type
	{
		code: 'const values: number[] = Array.from(strings, (text) => Number(text))',
		errors: [{ messageId: 'resultAnnotation', data: { call: 'Array.from<T, U>()' } }],
	},
	{
		code: 'const byId: Record<string, User> = Object.fromEntries(pairs)',
		errors: [{ messageId: 'resultAnnotation', data: { call: 'Object.fromEntries<T>()' } }],
	},
	{
		code: 'const byId: { [id: string]: User } = Object.fromEntries(pairs)',
		errors: [{ messageId: 'resultAnnotation', data: { call: 'Object.fromEntries<T>()' } }],
	},
	{
		code: 'class Store { ids: string[] = list?.map((item) => item.id) }',
		errors: [{ messageId: 'resultAnnotation', data: { call: '.map<T>()' } }],
	},
	{
		code: 'rows.forEach((row: Row, index: number) => print(row, index))',
		errors: [
			{ messageId: 'callbackParameter', data: { method: '.forEach' } },
			{ messageId: 'callbackParameter', data: { method: '.forEach' } },
		],
	},
	{
		code: 'items.reduce((all: Record<string, Item>, item) => all, {})',
		errors: [
			{
				messageId: 'genericCallbackParameter',
				data: { method: '.reduce', call: '.reduce<T>()' },
			},
		],
	},
	{
		code: 'users.some(function ({ name }: User) { return name === "" })',
		errors: [{ messageId: 'callbackParameter', data: { method: '.some' } }],
	},
	{
		code: 'users.sort((a: User, b = fallback) => a.age - b.age)',
		errors: [{ messageId: 'callbackParameter', data: { method: '.sort' } }],
	},
	{
		code: 'users.find((user: User = fallback) => user.admin)',
		errors: [{ messageId: 'callbackParameter', data: { method: '.find' } }],
	},
	{
		code: 'Array.from(nodes, (node: Element) => node.id)',
		errors: [
			{
				messageId: 'genericCallbackParameter',
				data: { method: 'Array.from', call: 'Array.from<T, U>()' },
			},
		],
	},
	// `reduce<U>()` needs an initial value, so a one-argument `reduce` has no type argument to suggest
	{
		code: 'const max: number = numbers.reduce((a, b) => Math.max(a, b))',
		errors: [{ messageId: 'redundantResultAnnotation' }],
	},
	{
		code: 'numbers.reduce((a: number, b) => a + b)',
		errors: [{ messageId: 'callbackParameter', data: { method: '.reduce' } }],
	},
	// The call already names the type, so the annotation only repeats it
	{
		code: 'const names: string[] = users.map<string>((user) => user.name)',
		errors: [{ messageId: 'redundantResultAnnotation' }],
	},
	{
		code: 'items.reduce<number>((sum: number, item) => sum + item, 0)',
		errors: [{ messageId: 'callbackParameter', data: { method: '.reduce' } }],
	},
	{
		code: 'Array.from<string, number>(names, (name: string) => name.length)',
		errors: [{ messageId: 'callbackParameter', data: { method: 'Array.from' } }],
	},
]

describe('configg/prefer-inferred-types', () => {
	ruleTester.run('prefer-inferred-types', preferInferredTypes, { valid, invalid })
})
