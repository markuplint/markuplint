export default {
	category: 'syntax',
	fixable: true,
	// Mirrors parse5's `end-tag-without-matching-open-element`. This rule
	// reads the end tags that parse5's tree construction ignored, so the
	// detection is by definition aligned with parse5's judgement. What it
	// leaves alone of them (the end tag of a start tag that depends on a
	// template language, see `getStrayTags`) is not to be reported by the
	// `parse-error` channel either.
	mirrorsParseErrorCodes: ['end-tag-without-matching-open-element'],
} as const;
