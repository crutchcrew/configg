# configg/prefer-template-coercion

Category: **Suggestion**. On as an error in both base presets, `configs.client` and `configs.scripts`. Fixable.

## What it does

Reports `String(value)` and fixes it to `` `${value}` ``. It only reports the global `String` called with one argument: `String` passed as a function (`ids.map(String)`), `String.raw`, `new String()` and a `String` the file declares or imports are left alone.

## Why is this bad?

A template literal turns a value into a string the same way `String()` does, and there should be one way to write it. The template literal is also the one that gets checked: the presets' type-aware `typescript/restrict-template-expressions` reports values that don't make a useful string, such as objects, arrays and `unknown`, where `String()` takes anything.

So a value of type `unknown` has to be narrowed before it goes in a template literal, for example `error instanceof Error ? error.message : 'unknown error'`. A `Symbol` can't go in one at all (it throws), so call its `.toString()` or read `.description`.

The presets also set `eslint/no-implicit-coercion` to `{ string: false }`, because that rule's fix for `'' + value` is `String(value)`. `eslint/prefer-template` reports that concatenation instead.

## Examples

Examples of **incorrect** code for this rule:

```ts
expect(String(error)).toContain('foreign_key_check failed')

const label = String(count + 1)
```

Examples of **correct** code for this rule:

```ts
expect(`${error}`).toContain('foreign_key_check failed')

const label = `${count + 1}`

const names = ids.map(String)
```
