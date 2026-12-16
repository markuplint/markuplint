// An extended spec whose `svg` takes a `flag` attribute that is ineffective on every `svg`. No attribute of the
// bundled spec data is ineffective on a root `svg` (`xmlns` is ineffective only on one that is not), so the rule has
// no other way to report on one. `mode` and `level` are ineffective by a condition on their own values, written with
// `=` and the `i` flag and with an escaped name.
export default {
	specs: [
		{
			name: 'svg:svg',
			attributes: {
				flag: { type: 'Any', ineffective: 'svg' },
				mode: { type: 'Any', ineffective: "[mode='off' i]" },
				level: { type: 'Any', ineffective: '[*|le\\vel="low"]' },
			},
		},
	],
};
