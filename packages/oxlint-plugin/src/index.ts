import { definePlugin } from '@oxlint/plugins'

import { preferInferredTypes } from './rules/prefer-inferred-types.ts'

/** The `configg` oxlint plugin. The base presets in `@configg/oxc/lint` load it and turn its rules on. */
export default definePlugin({
	meta: { name: 'configg' },
	rules: {
		'prefer-inferred-types': preferInferredTypes,
	},
})
