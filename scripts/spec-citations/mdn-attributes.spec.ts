import type { BCDCandidate } from '../../packages/@markuplint/html-spec/generator/bcd.ts';
import type { PageResult } from './types.ts';

import { describe, expect, test } from 'vitest';

import { judgeListing, mdnPageURL, readAttributesSection, readMDNListings } from './mdn-attributes.ts';

const candidate = (namespace: BCDCandidate['namespace'], element: string | null, name: string): BCDCandidate => ({
	key: element === null ? `${namespace}.global_attributes.${name}` : `${namespace}.elements.${element}.${name}`,
	name,
	element,
	namespace,
});

const PAGE = `
## Syntax

- \`not-an-attribute\`

## Attributes

- \`allow\`
  - : Specifies a policy.
- \`allowpaymentrequest\` {{deprecated_inline}} {{non-standard_inline}}
  - : Set to true.
- [\`credentialless\`](/en-US/docs/x) {{Experimental_Inline}}
- {{SVGAttr("viewBox")}}
  - : The bound.
- {{htmlattrxref("loading", "iframe")}}
- [Core attributes](/en-US/docs/Web/SVG/Reference/Attribute#core_attributes)

### Sub heading

- \`nested\`

## Examples

- \`after-the-section\`
`;

const ok = (html: string): PageResult => ({ status: 'ok', html });
const attributePage = (type: string) => ok(`---\ntitle: anchor\npage-type: ${type}\n---\n\nText\n`);

describe('readAttributesSection', () => {
	test('reads the names that the Attributes section lists, with every way MDN writes one', () => {
		expect(readAttributesSection(PAGE)).toStrictEqual([
			'allow',
			'allowpaymentrequest',
			'credentialless',
			'viewBox',
			'loading',
			'nested',
		]);
	});

	test('reads every name of an item that joins them with commas, and the macro of an attribute definition', () => {
		expect(
			readAttributesSection(
				'## Attributes\n\n- `width`, `height`\n  - : Size.\n- [`src`](/x), `srcset` — see `other`\n- {{HTMLAttrDef("sizes")}}\n',
			),
		).toStrictEqual(['width', 'height', 'src', 'srcset', 'sizes']);
	});

	test('reads a page with CRLF line ends', () => {
		expect(readAttributesSection(PAGE.replaceAll('\n', '\r\n'))).toContain('allow');
	});

	test('is null for a page without the section', () => {
		expect(readAttributesSection('## Syntax\n\n- `a`\n')).toBeNull();
	});

	test('is empty for a section that lists nothing in a form it reads', () => {
		expect(readAttributesSection('## Attributes\n\n<dl><dt>a</dt></dl>\n')).toStrictEqual([]);
	});
});

describe('mdnPageURL', () => {
	test.each([
		[candidate('html', 'iframe', 'credentialless'), 'html/reference/elements/iframe'],
		[candidate('html', 'h2', 'align'), 'html/reference/elements/heading_elements'],
		[candidate('svg', 'svg:feImage', 'fetchpriority'), 'svg/reference/element/feimage'],
		[candidate('mathml', 'mml:mtable', 'frame'), 'mathml/reference/element/mtable'],
		[candidate('html', null, 'anchor'), 'html/reference/global_attributes/anchor'],
		[candidate('svg', null, 'font-width'), 'svg/reference/attribute/font-width'],
		[candidate('svg', null, 'xlink:href'), 'svg/reference/attribute/xlink_colon_href'],
		[candidate('mathml', null, 'href'), 'mathml/reference/global_attributes/href'],
	])('%o is read at %s', (item, page) => {
		expect(mdnPageURL(item)).toBe(
			`https://raw.githubusercontent.com/mdn/content/main/files/en-us/web/${page}/index.md`,
		);
	});
});

describe('judgeListing', () => {
	test('is listed when the Attributes section has the name, without regard to case', () => {
		expect(judgeListing(candidate('html', 'iframe', 'credentialless'), ok(PAGE))).toBe('listed');
		expect(judgeListing(candidate('svg', 'svg:view', 'viewbox'), ok(PAGE))).toBe('listed');
	});

	test('is not listed when the page of the element lacks the name', () => {
		expect(
			judgeListing(candidate('html', 'iframe', 'cross-origin-top-navigation-by-user-activation'), ok(PAGE)),
		).toBe('not-listed');
	});

	test('a name outside the Attributes section is not listed', () => {
		expect(judgeListing(candidate('html', 'iframe', 'after-the-section'), ok(PAGE))).toBe('not-listed');
	});

	test('a global attribute is listed when MDN has a page of an attribute for it', () => {
		expect(judgeListing(candidate('html', null, 'anchor'), attributePage('html-attribute'))).toBe('listed');
		expect(judgeListing(candidate('svg', null, 'font-width'), attributePage('svg-attribute'))).toBe('listed');
		expect(judgeListing(candidate('html', null, 'anchor'), attributePage('css-property'))).toBe('not-listed');
	});

	test('a page that is gone is no-page, and one that could not be read is unknown', () => {
		const gone: PageResult = { status: 'failed', message: 'HTTP 404', permanent: true };
		const failed: PageResult = { status: 'failed', message: 'HTTP 503' };
		expect(judgeListing(candidate('html', null, 'anchor'), gone)).toBe('no-page');
		expect(judgeListing(candidate('html', 'iframe', 'allow'), failed)).toBe('unknown');
		expect(judgeListing(candidate('html', 'iframe', 'allow'))).toBe('unknown');
	});

	test('a section that lists nothing in a form that is read is unknown, and so is a page without a section', () => {
		expect(judgeListing(candidate('html', 'iframe', 'allow'), ok('## Attributes\n\ntext\n'))).toBe('unknown');
		expect(judgeListing(candidate('html', 'iframe', 'allow'), ok('## Syntax\n'))).toBe('unknown');
	});
});

describe('readMDNListings', () => {
	test('reads the page of an element once for all its keys', async () => {
		const asked: string[] = [];
		const fetchPages = (urls: Iterable<string>) => {
			const pages = new Map<string, PageResult>();
			for (const url of urls) {
				asked.push(url);
				pages.set(
					url,
					url.includes('/iframe/') ? ok(PAGE) : { status: 'failed', message: 'HTTP 404', permanent: true },
				);
			}
			return Promise.resolve(pages);
		};
		const listings = await readMDNListings(
			[
				candidate('html', 'iframe', 'allow'),
				candidate('html', 'iframe', 'svgView'),
				candidate('html', 'canvas', 'moz-opaque'),
			],
			fetchPages,
		);
		expect(asked.toSorted()).toStrictEqual([
			'https://raw.githubusercontent.com/mdn/content/main/files/en-us/web/html/reference/elements/canvas/index.md',
			'https://raw.githubusercontent.com/mdn/content/main/files/en-us/web/html/reference/elements/iframe/index.md',
		]);
		expect(listings.get('html.elements.iframe.allow')).toBe('listed');
		expect(listings.get('html.elements.iframe.svgView')).toBe('not-listed');
		expect(listings.get('html.elements.canvas.moz-opaque')).toBe('no-page');
	});
});
