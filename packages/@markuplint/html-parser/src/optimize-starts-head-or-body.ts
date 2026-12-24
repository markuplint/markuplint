import { findTags } from './find-tags.js';

export type Replacements = {
	readonly code: string;
	readonly heads: readonly string[];
	readonly bodies: readonly string[];
};

// U+FFFD (Unicode Replacement Character) cannot appear in real-world tag
// names, so the placeholder never collides with an author-written element.
const UNDUPLICATED_CHAR = '\uFFFD';

// eslint-disable-next-line no-control-regex -- WHATWG HTML spec requires matching NULL character
const TAG_NAME = /(?<=<\/?)(?:head|body)(?=[\0\t\n\f\r />])/gi;

/**
 * What can be before `<head>` and `<body>` does not change what they start: comments and white space, a block of a
 * template language, and an end tag (`</head>`), whose element another file starts.
 *
 * @param rawCode - The source, with the blocks of the template language masked
 * @returns Whether its first start tag is `<head>` or `<body>`, with no doctype before it
 */
export function isStartsHeadTagOrBodyTag(rawCode: string) {
	for (const { kind, name } of findTags(rawCode)) {
		if (kind !== 'endtag' && kind !== 'comment') {
			return name === 'head' || name === 'body';
		}
	}
	return false;
}

/**
 * Why this optimization exists: when a fragment starts with `<head>` or
 * `<body>` without a preceding `<html>` tag, parse5 — following the HTML
 * standard's tree construction — treats those tags as implicit structural
 * tags rather than parsing them literally, which yields an AST that no
 * longer maps to the source. Replacing the tag names with unique placeholder
 * names makes parse5 treat them as custom elements and parse them literally.
 *
 * Only parse5 is given the code with the placeholders. A placeholder has the
 * length of the name, so an offset is the same in both codes, and `HtmlParser`
 * makes the nodes from the source: no placeholder is in a node, and none has to
 * be taken back.
 */
export function optimizeStartsHeadTagOrBodyTagSetup(rawCode: string): Replacements {
	if (!isStartsHeadTagOrBodyTag(rawCode)) {
		return {
			code: rawCode,
			heads: [],
			bodies: [],
		};
	}

	const heads: string[] = [];
	const bodies: string[] = [];

	const code = rawCode.replaceAll(TAG_NAME, tag => {
		const prefix = `x-${UNDUPLICATED_CHAR}`;
		let name: string;
		if (/^head$/i.test(tag)) {
			name = `${prefix}h`;
			heads.push(tag);
		} else if (/^body/i.test(tag)) {
			name = `${prefix}b`;
			bodies.push(tag);
		} else {
			throw new Error('Never error');
		}
		return name;
	});
	return {
		code,
		heads,
		bodies,
	};
}
