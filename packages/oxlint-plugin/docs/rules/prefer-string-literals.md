# configg/prefer-string-literals

Category: **Suggestion**. On as an error in both base presets, `configs.client` and `configs.scripts`. Fixable.

## What it does

Reports a template literal that uses nothing only backticks give, and fixes it to a quoted string. Backticks stay where they are needed:

- a placeholder: `` `Hello, ${name}` ``
- a tag: `` sql`select 1` ``, `` String.raw`\d+` ``
- a line break in the text
- an escaped placeholder, `` `\${name}` ``, which in quotes reads as one that doesn't interpolate (`eslint/no-template-curly-in-string`)

The fix uses single quotes, or double quotes when the text holds a `'` and no `"`, escapes the chosen quote, and drops the backslash from `` \` `` and `\$`. Oxfmt and Prettier then settle the quote style. A template literal that is a statement on its own is reported without a fix, since a quoted string there could become a directive such as `'use strict'`.

## Why is this bad?

Backticks say "this string is built from parts". With quotes for every other string, a template literal always means a template, and plain strings look the same everywhere.

## Examples

Examples of **incorrect** code for this rule:

```ts
expect(message).toContain(`foreign_key_check failed`)

const label = `it's`
```

Examples of **correct** code for this rule:

```ts
expect(message).toContain('foreign_key_check failed')

const label = "it's"

expect(message).toEndWith(`First 10: ${JSON.stringify(violations.slice(0, 10))}`)
```
