import type { CheerioAPI } from 'cheerio';

import type { Section } from './types.ts';

import * as cheerio from 'cheerio';

import { normalizeSpecText } from './normalize.ts';

type Cheerio = ReturnType<CheerioAPI>;
type El = Cheerio[number];
type Tag = Extract<El, { tagName: string }>;

export type Page = {
	readonly $: CheerioAPI;
	readonly ids: ReadonlyMap<string, El>;
	/** Headings in document order. */
	readonly headings: readonly El[];
	/** Document-order index of every element, to find the heading before an element. */
	readonly order: ReadonlyMap<El, number>;
	/**
	 * The page is a ReSpec source that the browser would still render:
	 * ids such as `dfn-naming-prohibited` do not exist in its markup yet, so
	 * an anchor check against it would report phantom failures. It is told
	 * from a rendered page by the respec script still being there and no
	 * heading having been numbered: rendering removes the one and adds the other. `fetch.ts` reads the same flag to
	 * fetch such a page from the W3C spec generator instead.
	 */
	readonly unprocessed: boolean;
};

/**
 * Annotations the spec sites inject and numbering that shifts when a section is inserted. `.sl-anchor-link` is the
 * link that Starlight (docs.astro.build) draws beside a heading, with a text for screen readers.
 */
const NOISE = '.mdn-anno, .self-link, .secno, .sl-anchor-link, script, style, template';
/**
 * What Starlight wraps a heading in, with its anchor link: the heading has no sibling that is prose, and the prose
 * that it titles follows the wrapper.
 */
const HEADING_WRAPPER = '.sl-heading-wrapper';
const HEADING = /^h[1-6]$/;
const BLOCK = 'p, li, dd, dt, tr, pre, table, blockquote, section';
/** Elements that end a line of text; a space is put around them so words from adjacent blocks do not fuse. */
const BREAKING = 'p, li, dd, dt, tr, td, th, div, section, h1, h2, h3, h4, h5, h6, ul, ol, pre, table, blockquote, br';

export function parsePage(html: string): Page {
	const $ = cheerio.load(html);
	const ids = new Map<string, El>();
	const order = new Map<El, number>();
	const headings: El[] = [];
	let index = 0;
	$('*').each((_, el) => {
		order.set(el, index++);
		const id = (el as Tag).attribs['id'];
		if (id !== undefined && !ids.has(id)) {
			ids.set(id, el);
		}
		if (HEADING.test((el as Tag).tagName)) {
			headings.push(el);
		}
	});
	// An anchor named by `name` is a target too, but only when no element has that id (the HTML fragment-navigation rule); old W3C Recommendations use nothing else.
	$('a[name]').each((_, el) => {
		const name = (el as Tag).attribs['name'];
		if (name !== undefined && !ids.has(name)) {
			ids.set(name, el);
		}
	});
	return { $, ids, headings, order, unprocessed: $('script[src*="respec"]').length > 0 && $('.secno').length === 0 };
}

const pageTexts = new WeakMap<Page, string>();

/** The text of the whole page, where a `:~:text=` directive is searched (a text fragment is not limited to its fragment's section). */
export function pageText(page: Page): string {
	let text = pageTexts.get(page);
	if (text === undefined) {
		const body = page.$('body').clone();
		body.find('script, style, template').remove();
		text = plainText(page.$, body);
		pageTexts.set(page, text);
	}
	return text;
}

function plainText($: CheerioAPI, copy: Cheerio): string {
	copy.find(BREAKING).each((_, el) => {
		$(el).before(' ').after(' ');
	});
	return normalizeSpecText(copy.text());
}

function textOf($: CheerioAPI, nodes: readonly El[]): string {
	return normalizeSpecText(
		nodes
			.map(node => {
				if ($(node).is(NOISE)) {
					return '';
				}
				const copy = $(node).clone();
				copy.find(NOISE).remove();
				return plainText($, copy);
			})
			.join(' '),
	);
}

function secnoOf($: CheerioAPI, heading: El): string | null {
	const secno = $(heading).find('.secno').first().text().trim().replace(/\.$/, '');
	return secno === '' ? null : secno;
}

/** The `section` a heading titles, when the page nests sections (ReSpec) rather than listing headings flat. */
function sectionTitledBy($: CheerioAPI, heading: El): El | null {
	const parent = $(heading).parent();
	const holder = parent.is('.header-wrapper') ? parent.parent() : parent;
	return holder.is('section') ? (holder[0] ?? null) : null;
}

function ownProse($: CheerioAPI, section: El): string {
	const copy = $(section).clone();
	copy.find('section').remove();
	copy.find(NOISE).remove();
	return plainText($, copy);
}

function levelOf(heading: El): number {
	return Number((heading as Tag).tagName.slice(1));
}

function extractHeading($: CheerioAPI, heading: El): { unit: string; scope: string; secno: string | null } {
	const secno = secnoOf($, heading);
	const section = sectionTitledBy($, heading);
	if (section !== null) {
		return { unit: ownProse($, section), scope: textOf($, [section]), secno };
	}
	const unit: El[] = [heading];
	const scope: El[] = [heading];
	let inUnit = true;
	// The siblings to read are those of the wrapper, when there is one, and a wrapper among them stands for its heading.
	const parent = $(heading).parent();
	const origin = parent.is(HEADING_WRAPPER) ? (parent[0] ?? heading) : heading;
	const headingOf = (el: El): El | null =>
		HEADING.test((el as Tag).tagName)
			? el
			: $(el).is(HEADING_WRAPPER)
				? ($(el).children('h1, h2, h3, h4, h5, h6')[0] ?? null)
				: null;
	for (const sibling of $(origin).nextAll().toArray()) {
		const siblingHeading = headingOf(sibling);
		if (siblingHeading !== null) {
			inUnit = false;
			if (levelOf(siblingHeading) <= levelOf(heading)) {
				break;
			}
		}
		if (inUnit) {
			unit.push(sibling);
		}
		scope.push(sibling);
	}
	return { unit: textOf($, unit), scope: textOf($, scope), secno };
}

/**
 * The `dd`s that describe a `dt`. A description belongs to every term of the run of `dt`s before it (the HTML
 * Standard lists `basefont`, `big`, `font` and others as consecutive terms with one description), and ends at the
 * next term. The term alone, which is all that `closest(BLOCK)` finds for the id of a `dfn`, is the name of the
 * thing and says nothing of what the specification says about it.
 */
function descriptionsOf($: CheerioAPI, block: El): El[] {
	if ((block as Tag).tagName !== 'dt') {
		return [];
	}
	const descriptions: El[] = [];
	for (const sibling of $(block).nextAll().toArray()) {
		const tag = (sibling as Tag).tagName;
		if (tag === 'dd') {
			descriptions.push(sibling);
		} else if (tag !== 'dt' || descriptions.length > 0) {
			break;
		}
	}
	return descriptions;
}

/**
 * The table that defines a property, when `el` is the name in its `Name:` row.
 *
 * A property is defined by a table of rows (Name, Value, Initial, …) and its id is on the `Name:` row, which is the
 * nearest block. Taken alone, that row says which property it is and nothing of what the specification says about
 * it, so a change of its values or its initial value would never be seen (`color-interpolation` gained
 * `<color-interpolation-method>` while the watch read it as unchanged). The tables are `table.propdef` in the CSS
 * specifications and `table.svg-propdef` in SVG 2. Only a `Name:` row stands for the whole table: SVG Animations
 * defines its attributes in `table.propdef` as well, one attribute to a row under a header row, and the row of an
 * attribute is the unit that is read, as it was before.
 */
function propdefOf($: CheerioAPI, el: El): El | null {
	const table = $(el).closest('table.propdef, table.svg-propdef')[0];
	if (table === undefined) {
		return null;
	}
	const first = $(el).closest('tr').children().first();
	return first.is('th') && /^Name:?$/.test(first.text().trim()) ? table : null;
}

function headingBefore(page: Page, el: El): El | null {
	const at = page.order.get(el) ?? 0;
	let found: El | null = null;
	for (const heading of page.headings) {
		if ((page.order.get(heading) ?? 0) > at) {
			break;
		}
		found = heading;
	}
	return found;
}

/**
 * Extracts the part of a page a citation's fragment stands for.
 *
 * The hash is taken over the smallest unit that holds the fragment (a
 * paragraph, an algorithm, a heading's own prose) so that an edit elsewhere in
 * a large section does not read as a change to the cited passage. Quotes are
 * looked up in the larger scope, because a README often cites a section's
 * heading while quoting a sentence from a subsection under it.
 */
export function extractSection(page: Page, fragment: string): Section {
	const el = page.ids.get(fragment);
	if (el === undefined) {
		return { status: 'missing' };
	}
	const { $ } = page;

	// A heading often carries empty aliases (`<span id="old-name"></span>`) so that an old link keeps working.
	const enclosingHeading = $(el).closest('h1, h2, h3, h4, h5, h6')[0];
	if (enclosingHeading !== undefined) {
		return { status: 'found', ...extractHeading($, enclosingHeading) };
	}
	if ((el as Tag).tagName === 'section') {
		const heading = $(el).find('h1, h2, h3, h4, h5, h6').first()[0];
		return {
			status: 'found',
			unit: ownProse($, el),
			scope: textOf($, [el]),
			secno: heading === undefined ? null : secnoOf($, heading),
		};
	}

	const algorithm = $(el).closest('div[data-algorithm]')[0];
	const block = algorithm ?? propdefOf($, el) ?? $(el).closest(BLOCK)[0] ?? el;
	const heading = headingBefore(page, el);
	const context = heading === null ? null : extractHeading($, heading);
	// SVG 2 gives an element the id of the paragraph that introduces it, and puts what defines it (categories, content
	// model, attributes) in the `div.element-summary` that follows, in the same section and sometimes past a note.
	// The paragraph alone is a sentence of introduction, which would leave a change of the definition unseen. The box
	// is the one of the element that the id names (`LinearGradientElement` and `elementdef-linearGradient`), so that a
	// paragraph that merely comes before it does not take its text. An old id that the page keeps inside the paragraph,
	// on an element that holds nothing but whitespace (Bikeshed's `span.bs-old-id`, `pservers-LinearGradientElement`),
	// names the same element as the paragraph, so the box is matched with the id of the paragraph as well as its own.
	const isAlias = block !== el && $(el).children().length === 0 && $(el).text().trim() === '';
	const anchors = new Set(
		[$(el).attr('id'), isAlias ? $(block).attr('id') : undefined]
			.filter(id => id !== undefined)
			.map(id => id.toLowerCase()),
	);
	const summary = $(block)
		.nextUntil('h1, h2, h3, h4, h5, h6')
		.filter('div.element-summary')
		.toArray()
		.find(box =>
			$(box)
				.find('dfn[id^="elementdef-"]')
				.toArray()
				.some(dfn =>
					anchors.has(`${($(dfn).attr('id') ?? '').slice('elementdef-'.length)}element`.toLowerCase()),
				),
		);
	const unit =
		(block as Tag).tagName === 'section'
			? ownProse($, block)
			: textOf($, summary === undefined ? [block, ...descriptionsOf($, block)] : [block, summary]);
	return { status: 'found', unit, scope: context?.scope ?? unit, secno: context?.secno ?? null };
}
