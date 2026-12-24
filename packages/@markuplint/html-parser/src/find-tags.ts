/** A start tag, an end tag, a doctype or a comment of a source */
export type FoundTag = {
	readonly kind: 'starttag' | 'endtag' | 'doctype' | 'comment';
	/** The name in lower case; empty for a doctype and a comment */
	readonly name: string;
	readonly offset: number;
	/** Where it ends, or `null` when the source ends in it */
	readonly endOffset: number | null;
};

/** A comment up to its end, which `<!-->`, `<!--->` and `--!>` are as well */
const COMMENT = /<!--(?:-?>|[\s\S]*?--!?>)/y;

const DOCTYPE = /<!doctype[^>]*>?/iy;

/**
 * `<!…>` and `<?…>`: what starts so is no tag, whatever is in it. `<%…%>` is a text for HTML, and one that holds code
 * (`<% List<String> a; %>`)
 */
const OTHER = /<(?:%[\s\S]*?%|[!?][^>]*)>/y;

// eslint-disable-next-line no-control-regex -- WHATWG HTML spec requires matching NULL character
const TAG_NAME = /<\/?[a-z][^\0\t\n\f\r />]*/iy;

/** What a tag has after its name. A `>` in a quoted value does not end it */
const ATTRIBUTES = /(?:[^=>]|=(?!\s*["'])|=\s*(?:"[^"]*"|'[^']*'))*>/y;

/** The elements whose content is text up to their end tag. The one of `plaintext` has no end */
const TEXT_CONTENT: ReadonlySet<string> = new Set([
	'script',
	'style',
	'title',
	'textarea',
	'xmp',
	'iframe',
	'noembed',
	'noframes',
]);

/**
 * Finds the tags, the doctypes and the comments of a source in its order, to tell what the source is before it is
 * parsed: a whole document (`<!doctype html>`, `<html>`) or a part of one, and which part (`<head>`, `<body>`).
 *
 * A tag in a comment, in the value of an attribute or in an element whose content is text is not found, nor is what is
 * in a block of a template language, which is masked as `<!…>` (see `ignoreBlock` of `@markuplint/parser-utils`).
 *
 * @param code - The source, with the blocks of the template language masked
 * @param start - Where to start, which is in the content of the source and in no tag
 * @yields The tags, the doctypes and the comments. The last one is a tag or a comment that the source ends in, or an
 *   element whose content the source ends in, when it has one
 */
export function* findTags(code: string, start = 0): Generator<FoundTag, void, undefined> {
	let offset = code.indexOf('<', start);
	while (offset !== -1) {
		let end = offset + 1;
		const doctype = sticky(DOCTYPE, code, offset);
		const tag = sticky(TAG_NAME, code, offset);
		if (doctype) {
			end = offset + doctype.length;
			yield { kind: 'doctype', name: '', offset, endOffset: end };
		} else if (tag) {
			const isEndTag = code[offset + 1] === '/';
			const kind = isEndTag ? 'endtag' : 'starttag';
			const name = tag.slice(isEndTag ? 2 : 1).toLowerCase();
			const attributes = sticky(ATTRIBUTES, code, offset + tag.length);
			if (attributes === null) {
				yield { kind, name, offset, endOffset: null };
				return;
			}
			end = offset + tag.length + attributes.length;
			yield { kind, name, offset, endOffset: end };
			if (kind === 'starttag' && name === 'plaintext') {
				return;
			}
			if (!isEndTag && TEXT_CONTENT.has(name)) {
				const endTag = new RegExp(`</${name}[\\s/>]`, 'gi');
				endTag.lastIndex = end;
				const found = endTag.exec(code);
				if (!found) {
					return;
				}
				end = found.index;
			}
		} else if (code.startsWith('<!--', offset)) {
			const comment = sticky(COMMENT, code, offset);
			if (comment === null) {
				yield { kind: 'comment', name: '', offset, endOffset: null };
				return;
			}
			end = offset + comment.length;
			yield { kind: 'comment', name: '', offset, endOffset: end };
		} else {
			end = offset + (sticky(OTHER, code, offset)?.length ?? 1);
		}
		offset = code.indexOf('<', end);
	}
}

function sticky(pattern: RegExp, code: string, offset: number) {
	pattern.lastIndex = offset;
	return pattern.exec(code)?.[0] ?? null;
}
