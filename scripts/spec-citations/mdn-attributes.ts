import type { BCDCandidate } from '../../packages/@markuplint/html-spec/generator/bcd.ts';
import type { PageResult } from './types.ts';

import { toBCDKey } from '../../packages/@markuplint/html-spec/generator/bcd.ts';

/**
 * @module Whether MDN lists a key of BCD as an attribute: one signal that the decisions of
 * `@markuplint/html-spec`'s `generator/bcd-attribute-review.ts` are made and read against. MDN's page of an element
 * has an "Attributes" section that people write and keep, the kind of information that BCD's tree of features lacks.
 * It is a signal and not the decision: MDN misses an attribute that only a specification defines, and the entry of
 * the decisions says why in that case.
 *
 * The pages are the Markdown of `mdn/content`; only names are read, and nothing of the prose is kept.
 */

/** What MDN says of a key. */
export type MDNListing = 'listed' | 'not-listed' | 'no-page' | 'unknown';

const RAW = 'https://raw.githubusercontent.com/mdn/content/main/files/en-us/web';

/**
 * The elements that MDN documents on a shared page.
 */
const SHARED_PAGES: Readonly<Record<string, string>> = {
	h1: 'heading_elements',
	h2: 'heading_elements',
	h3: 'heading_elements',
	h4: 'heading_elements',
	h5: 'heading_elements',
	h6: 'heading_elements',
};

/**
 * @param candidate - A key of BCD that the sources lack
 * @returns The page of `mdn/content` that tells whether the key is an attribute: the page of the element, whose
 *   Attributes section lists them, or, for a global attribute of a namespace, the page of the attribute itself
 *   (in lowercase; the folders of SVG's `xlink:*` are `xlink_colon_*`)
 */
export function mdnPageURL(candidate: BCDCandidate) {
	const { namespace, element } = candidate;
	if (element === null) {
		// HTML and MathML names have no colon, so BCD's key is the name. MDN's SVG folders spell the colon `_colon_`
		// (`xlink_colon_href`), where BCD's keys spell it `_` (`xlink_href`).
		const name = toBCDKey(candidate.name).toLowerCase();
		// Indexed by the namespace: a namespace added to `BCDNamespace` is a type error here until its folder is written
		const page = {
			html: `html/reference/global_attributes/${name}`,
			svg: `svg/reference/attribute/${candidate.name.toLowerCase().replace(':', '_colon_')}`,
			mathml: `mathml/reference/global_attributes/${name}`,
		}[namespace];
		return `${RAW}/${page}/index.md`;
	}
	const local = element.replace(/^(?:svg|mml):/, '').toLowerCase();
	const page = {
		html: `html/reference/elements/${SHARED_PAGES[local] ?? local}`,
		svg: `svg/reference/element/${local}`,
		mathml: `mathml/reference/element/${local}`,
	}[namespace];
	return `${RAW}/${page}/index.md`;
}

/**
 * @param markdown - A page of an element
 * @returns The names that its "Attributes" section lists (`` - `name` ``, `` - [`name`](…) ``,
 *   `{{SVGAttr("name")}}`, `{{htmlattrxref("name", "element")}}`), as written; `null` when the page has no such
 *   section; the names of one item that are joined by commas (`` - `src`, `srcset` ``) are all read. A section from
 *   which no name is read has a form that this does not know ({@link judgeListing}).
 */
export function readAttributesSection(markdown: string): string[] | null {
	const names: string[] = [];
	let inSection = false;
	let found = false;
	for (const line of markdown.split(/\r?\n/)) {
		const heading = /^## (.*)$/.exec(line);
		if (heading) {
			inSection = /^attributes\b/i.test(heading[1]?.trim() ?? '');
			found ||= inSection;
			continue;
		}
		if (!inSection) {
			continue;
		}
		const joined = /^- ((?:\[?`[^`]+`(?:\]\([^)]*\))?(?:, ?)?)+)/.exec(line);
		if (joined?.[1]) {
			names.push(...[...joined[1].matchAll(/`([^`]+)`/g)].map(match => match[1] ?? ''));
			continue;
		}
		const macro = /^- \[?\{\{\s*(?:SVGAttr|htmlattrxref|HTMLAttrDef|MathMLAttr)\(\s*["']([^"']+)["']/i.exec(line);
		if (macro?.[1]) {
			names.push(macro[1]);
		}
	}
	return found ? names : null;
}

/**
 * @param markdown - A page of MDN
 * @returns Whether its front matter says the page documents an attribute (`page-type: html-attribute`,
 *   `svg-attribute`, `mathml-attribute`): a page of the same name for something else is no listing
 */
function isAttributePage(markdown: string) {
	return /^page-type:\s*\S*attribute\S*\s*$/m.test(markdown.split(/^---\s*$/m)[1] ?? '');
}

/**
 * @param candidate - A key of BCD that the sources lack
 * @param page - What reading the MDN page gave
 * @returns Whether MDN lists the key as an attribute: `listed`; `not-listed` (the page of the element does not list
 *   it, or the page of a global attribute is of another kind); `no-page` (no page: what MDN does not document, or
 *   what it has moved); `unknown` (the page could not be read, has no Attributes section, or has one in a form that
 *   is not read: MDN may have renamed the heading)
 */
export function judgeListing(candidate: BCDCandidate, page?: PageResult): MDNListing {
	if (page?.status !== 'ok') {
		return page?.status === 'failed' && page.permanent === true ? 'no-page' : 'unknown';
	}
	if (candidate.element === null) {
		return isAttributePage(page.html) ? 'listed' : 'not-listed';
	}
	const names = readAttributesSection(page.html);
	if (names === null || names.length === 0) {
		return 'unknown';
	}
	return names.some(name => name.toLowerCase() === candidate.name.toLowerCase()) ? 'listed' : 'not-listed';
}

/**
 * @param candidates - The keys of BCD that the sources lack
 * @param fetchPages - Reads the pages (the watch's own, which retries and times out); a page of one element is read
 *   once
 * @returns What MDN says of each key, by path
 */
export async function readMDNListings(
	candidates: readonly BCDCandidate[],
	fetchPages: (urls: Iterable<string>) => Promise<Map<string, PageResult>>,
) {
	const urls = new Map(candidates.map(candidate => [candidate.key, mdnPageURL(candidate)]));
	const pages = await fetchPages(new Set(urls.values()));
	return new Map(
		candidates.map(candidate => [candidate.key, judgeListing(candidate, pages.get(urls.get(candidate.key) ?? ''))]),
	);
}
