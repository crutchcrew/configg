import { definePlugin } from '@oxlint/plugins'

import { preferInferredTypes } from './rules/prefer-inferred-types.ts'
import { preferStringLiterals } from './rules/prefer-string-literals.ts'
import { preferTemplateCoercion } from './rules/prefer-template-coercion.ts'

/** The `configg` oxlint plugin. The base presets in `@configg/oxc/lint` load it and turn its rules on. */
export default definePlugin({
	meta: { name: 'configg' },
	rules: {
		'prefer-inferred-types': preferInferredTypes,
		'prefer-string-literals': preferStringLiterals,
		'prefer-template-coercion': preferTemplateCoercion,
	},
})
