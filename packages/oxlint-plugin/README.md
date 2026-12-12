# @configg/oxlint-plugin

[![npm version](https://img.shields.io/npm/v/@configg/oxlint-plugin)](https://www.npmjs.com/package/@configg/oxlint-plugin)
[![license](https://img.shields.io/npm/l/@configg/oxlint-plugin)](./LICENSE)

The `configg` [oxlint](https://oxc.rs/docs/guide/usage/linter) plugin.

The base presets in [`@configg/oxc/lint`](../oxc#linter) load this plugin and turn its rules on, so with `configs.client` or `configs.scripts` in `extends` there's nothing to install or configure.

To use it without the presets:

```sh
bun add -d @configg/oxlint-plugin oxlint
```

```ts
// oxlint.config.ts

import { defineConfig } from 'oxlint'

export default defineConfig({
	jsPlugins: ['@configg/oxlint-plugin'],
	rules: {
		'configg/prefer-inferred-types': 'error',
		'configg/prefer-string-literals': 'error',
		'configg/prefer-template-coercion': 'error',
	},
})
```

The plugin ships as TypeScript, so run oxlint under Bun (`bunx --bun oxlint`): Node refuses to strip types from files in `node_modules`.

## Rules

| Rule                                                                   | What it reports                                                                                          |
| ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| [`prefer-inferred-types`](./docs/rules/prefer-inferred-types.md)       | Annotations on array method callback parameters, and result annotations that belong in the type argument |
| [`prefer-string-literals`](./docs/rules/prefer-string-literals.md)     | Template literals with no placeholder, tag or line break. Fixable                                        |
| [`prefer-template-coercion`](./docs/rules/prefer-template-coercion.md) | `String(value)` calls, which a template literal replaces. Fixable                                        |
