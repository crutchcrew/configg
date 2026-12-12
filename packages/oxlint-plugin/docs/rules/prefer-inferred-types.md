# configg/prefer-inferred-types

Category: **Suggestion**. On as an error in both base presets, `configs.client` and `configs.scripts`.

## What it does

Reports type annotations around array methods that inference already covers:

- **Callback parameters.** A callback passed to `map`, `flatMap`, `filter`, `reduce`, `reduceRight`, `find`, `findIndex`, `findLast`, `findLastIndex`, `some`, `every`, `forEach`, `sort` or `toSorted`, or as `Array.from`'s second argument, takes its parameter types from the array.
- **Result annotations.** A variable or class field set from `map`, `flatMap`, `filter`, `reduce`, `reduceRight`, `Array.from`, `Array.of` or `Object.fromEntries` and annotated with the call's result type. Drop the annotation, and pass the type as the call's type argument (`.map<T>()`) if it needs a name. A mapping `Array.from` takes two, the source and result element types (`Array.from<T, U>()`). `filter` only has a type parameter for a callback with a type predicate (`(user): user is Admin => …`), so for any other callback the message only says to drop the annotation.

It leaves annotations that say more than a type argument can: `readonly` arrays, tuples, `readonly` index signatures, and records keyed by anything but `string`. It also leaves an explicit `this` parameter, which the array doesn't type.

Oxlint's JavaScript plugins get no type information, so the rule matches syntax only. It doesn't catch other annotations that repeat an inferred type.

## Why is this bad?

A callback parameter annotation can only repeat the array's element type or replace it with a looser one, and the looser one hides what the real type guarantees. A variable annotation on the result checks the value after it is built. A type argument names the same type at the call, so the callback is checked against it as it builds the value.

## Examples

Examples of **incorrect** code for this rule:

```ts
const links: ChannelLink[] = view.links.flatMap((link: { title?: Text; url?: string }) =>
	link.url === undefined ? [] : [{ title: String(link.title), url: link.url }],
)

const byId: Record<string, User> = users.reduce((all: Record<string, User>, user) => {
	all[user.id] = user
	return all
}, {})
```

Examples of **correct** code for this rule:

```ts
const links = view.links.flatMap<ChannelLink>((link) => [
	{ title: link.title.toString(), url: link.url },
])

const byId = users.reduce<Record<string, User>>((all, user) => {
	all[user.id] = user
	return all
}, {})

// `readonly` is more than `.map<string>()` can say
const slugs: readonly string[] = pages.map((page) => page.slug)
```
