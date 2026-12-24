import { findTags } from './find-tags.js';

/** What only a document has. The end tags are not here: a source with one of them may be the end of a document */
const PARTS_OF_DOCUMENT: ReadonlySet<string> = new Set(['doctype ', 'starttag html', 'starttag head', 'starttag body']);

/**
 * Only a source that has a doctype or `<html>` is treated as a
 * document; everything else is a fragment. The distinction matters because
 * parse5's `parse()` applies the HTML standard's full document parsing
 * algorithm — inserting implicit `<html>`, `<head>`, and `<body>` — while
 * `parseFragment()` parses the content as-is.
 *
 * What can be before a doctype and `<html>` does not matter: comments and white space, a block of a template language,
 * and the text of one that the parser does not know (`<%@ page %>`).
 *
 * > Optionally, a single U+FEFF BYTE ORDER MARK (BOM) character.
 *
 * > Any number of comments and ASCII whitespace.
 *
 * @see https://html.spec.whatwg.org/multipage/syntax.html#writing
 *
 * An element before them is not allowed, and it may be a tag of a template language that is removed (`<cfset>`,
 * `<c:set>`), so the source may still be a document. It is one when it has two of the parts that only a document has.
 * One alone is a tag that is not allowed where it is (`<div>a<html>b</div>`, `<p>a<!doctype html>b</p>`).
 *
 * @param code - The source, with the blocks of the template language masked
 * @returns `true` if the source is a fragment
 */
export function isDocumentFragment(code: string) {
	if (!/<!doctype|<html/i.test(code)) {
		return true;
	}
	const parts = new Set<string>();
	let hasElement = false;
	for (const { kind, name } of findTags(code)) {
		const tag = `${kind} ${name}`;
		if (PARTS_OF_DOCUMENT.has(tag)) {
			parts.add(tag);
			const isStart = !hasElement && (kind === 'doctype' || name === 'html');
			if (isStart || (parts.size > 1 && (parts.has('doctype ') || parts.has('starttag html')))) {
				return false;
			}
		}
		hasElement ||= kind === 'starttag';
	}
	return true;
}
