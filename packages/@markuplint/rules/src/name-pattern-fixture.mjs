// An extended spec with families of attribute names (a key ending with `-*`), which the bundled spec data does not
// have for HTML yet: `foo-*` on every element (`#extends`), experimental; and on `div`, `bar-*` (an integer),
// `bar-baz-*` (a longer prefix, any value), `cond-*` (only with `hidden`), `old-*` (obsolete), `dep-*` (deprecated) and
// `ns-*` (non-standard). The specs of the rules
// that look an attribute up (`findAttrSpec`) share it.
export default {
	def: {
		'#globalAttrs': {
			'#extends': {
				'foo-*': { type: 'Any', experimental: true },
			},
		},
	},
	specs: [
		{
			name: 'div',
			attributes: {
				'bar-*': { type: 'Int' },
				'bar-baz-*': { type: 'Any' },
				'cond-*': { type: 'Any', condition: '[hidden]' },
				'old-*': { type: 'Any', obsolete: true },
				'dep-*': { type: 'Any', deprecated: true },
				'ns-*': { type: 'Any', nonStandard: true },
			},
		},
	],
};
