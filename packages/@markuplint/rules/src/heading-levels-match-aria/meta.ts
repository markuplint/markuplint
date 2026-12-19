export default {
	category: 'a11y',
	specConformance: {
		sources: ['html', 'aria-in-html', 'wai-aria'],
		level: 'opinion',
		cites: [
			'https://html.spec.whatwg.org/multipage/sections.html#get-an-element%27s-computed-heading-level',
			'https://w3c.github.io/html-aam/#el-h1-h6',
			'https://w3c.github.io/aria/#heading',
		],
	},
} as const;
