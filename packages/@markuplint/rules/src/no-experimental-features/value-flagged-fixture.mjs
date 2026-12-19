// An extended spec with experimental keywords of attributes that are not experimental themselves:
// - MathML `mi`: `mode`, whose whole value is one (`experimentalValues`), `tokens`, whose tokens are
//   (`experimentalTokens`), `both`, which has one keyword in both lists, and `flag`, which is experimental itself as well
// - MathML `mo`, an experimental element, with `mode` as `mi` has it
// - HTML `link`: `rel`, which the bundled spec has, gains a keyword (the extended spec merges into it)
// The bundled spec data has no attribute with these fields that the tests could rely on staying.
export default {
	specs: [
		{
			name: 'mml:mi',
			attributes: {
				mode: { type: { enum: ['a', 'b'] }, experimentalValues: ['b'] },
				tokens: { type: 'Any', experimentalTokens: ['new'] },
				both: { type: 'Any', experimentalValues: ['b'], experimentalTokens: ['b'] },
				flag: { type: 'Any', experimental: true, experimentalValues: ['x'] },
			},
		},
		{
			name: 'mml:mo',
			experimental: true,
			attributes: {
				mode: { type: { enum: ['a', 'b'] }, experimentalValues: ['b'] },
			},
		},
		{
			name: 'link',
			attributes: {
				rel: { experimentalTokens: ['messages'] },
			},
		},
	],
};
