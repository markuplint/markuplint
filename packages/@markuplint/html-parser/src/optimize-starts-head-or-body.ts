import type { HtmlParser } from './parser.js';
import type { MLASTNodeTreeItem, MLASTToken } from '@markuplint/ml-ast';

export type Replacements = {
	readonly code: string;
	readonly heads: readonly string[];
	readonly bodies: readonly string[];
};

// U+FFFD (Unicode Replacement Character) cannot appear in real-world tag
// names, so the placeholder never collides with an author-written element.
const UNDUPLICATED_CHAR = '\uFFFD';

const PLACEHOLDER = new RegExp(`x-${UNDUPLICATED_CHAR}[hb]`, 'g');

// eslint-disable-next-line no-control-regex -- WHATWG HTML spec requires matching NULL character
const TAG_NAME = /(?<=<\/?)(?:head|body)(?=[\0\t\n\f\r />])/gi;

/**
 * @see https://html.spec.whatwg.org/multipage/parsing.html#tag-name-state
 * > U+002F SOLIDUS (/): Switch to the self-closing start tag state.
 */
export function isStartsHeadTagOrBodyTag(rawCode: string) {
	return /^\s*<(?:head|body)[\s/>]/i.test(rawCode);
}

/**
 * Why this optimization exists: when HTML source starts with `<head>` or
 * `<body>` without a preceding `<html>` tag, parse5 — following the HTML
 * standard's tree construction — treats those tags as implicit structural
 * tags rather than parsing them literally, which yields an AST that no
 * longer maps to the source. Replacing the tag names with unique placeholder
 * names makes parse5 treat them as custom elements and parse them literally;
 * `optimizeStartsHeadTagOrBodyTagResume` restores the original names on the
 * resulting AST.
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

export function optimizeStartsHeadTagOrBodyTagResume(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	parser: HtmlParser,
	nodeList: readonly MLASTNodeTreeItem[],
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	names: OriginalNames,
) {
	for (const node of nodeList) {
		// The parent may hold another object than the node list for the same invalid node, so its children are
		// restored too
		for (const token of 'childNodes' in node ? [node, ...node.childNodes] : [node]) {
			restoreRaw(parser, token, names);
		}

		// An element that the source omits is where the tag after it is, and has no name there
		if (node.type === 'starttag' && node.raw !== '') {
			for (const attr of node.attributes) {
				for (const token of attr.type === 'attr' ? [attr, attr.name, attr.value] : [attr]) {
					restoreRaw(parser, token, names);
				}
				if (attr.type === 'attr') {
					Object.assign(attr, { nodeName: names.restore(attr.nodeName, attr.name.offset) });
				}
			}
			const nodeName = names.at(node.offset + '<'.length);
			if (nodeName) {
				parser.updateElement(node, { nodeName, elementType: 'html' });
			}
		} else if (node.type === 'endtag') {
			const nodeName = names.at(node.offset + '</'.length);
			if (nodeName) {
				parser.updateElement(node, { nodeName });
			}
		}
	}

	return nodeList;
}

function restoreRaw(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	parser: HtmlParser,
	token: MLASTToken,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	names: OriginalNames,
) {
	if (token.raw.includes(UNDUPLICATED_CHAR)) {
		parser.updateRaw(token, names.restore(token.raw, token.offset));
	}
}

/**
 * The original names of the placeholders, by their position in the source. The setup also replaces what only looks like
 * a tag (in a comment, a value, a text, a block of a template language), and not all of these come back as tags, so the
 * names cannot be taken in the order of the tags; and a source may have the characters of a placeholder itself. A
 * placeholder has the length of the name, so an offset is the same in both codes.
 */
export class OriginalNames {
	readonly #names: ReadonlyMap<number, string>;

	/**
	 * @param rawCode - The source that {@link optimizeStartsHeadTagOrBodyTagSetup} has replaced names in
	 */
	constructor(rawCode: string) {
		this.#names = new Map([...rawCode.matchAll(TAG_NAME)].map(({ index, 0: name }) => [index, name]));
	}

	/**
	 * @param offset - An offset in the code
	 * @returns The name whose placeholder starts there, or `null` when none does
	 */
	at(offset: number) {
		return this.#names.get(offset) ?? null;
	}

	/**
	 * @param raw - A part of the code
	 * @param offset - Where it starts in the code
	 * @returns The part as it is written in the source
	 */
	restore(raw: string, offset: number) {
		return raw.replaceAll(PLACEHOLDER, (placeholder, index: number) => this.at(offset + index) ?? placeholder);
	}
}
