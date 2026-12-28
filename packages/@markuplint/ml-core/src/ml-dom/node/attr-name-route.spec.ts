import type { AttrNameRoute } from '@markuplint/ml-ast';
import type { MLMLSpec } from '@markuplint/ml-spec';

import { parser as htmlParser } from '@markuplint/html-parser';
import spec from '@markuplint/html-spec';
import { ARIA_RECOMMENDED_VERSION, getComputedRole } from '@markuplint/ml-spec';
import { describe, test, expect } from 'vitest';

import { convertRuleset } from '../../convert-ruleset.js';

import { MLDocument } from './document.js';

type Options = {
	readonly route?: AttrNameRoute;
	readonly componentNameVariants?: boolean;
};

/** An HTML source read by the HTML parser, in a document that says how its attribute names reach the DOM. */
function html(source: string, options?: Options) {
	return new MLDocument(
		htmlParser.parse(source),
		convertRuleset(),
		[spec as unknown as MLMLSpec, {}],
		{ ariaVersion: ARIA_RECOMMENDED_VERSION },
		{ attrNameRoute: options?.route, componentNameVariants: options?.componentNameVariants },
	);
}

/** A JSX source: its `{...}` values are dynamic, its tags are case-sensitive, and an unknown tag is a component. */
async function jsx(source: string, options?: Options) {
	const jsxParser = await import('@markuplint/jsx-parser');
	return new MLDocument(
		jsxParser.parser.parse(source),
		convertRuleset(),
		[spec as unknown as MLMLSpec, {}],
		{ ariaVersion: ARIA_RECOMMENDED_VERSION },
		{
			tagNameCaseSensitive: true,
			attrNameCaseSensitive: true,
			attrNameRoute: options?.route ?? 'dom-api',
			duplicateAttrPrecedence: jsxParser.parser.duplicateAttrPrecedence,
			componentNameVariants: options?.componentNameVariants,
		},
	);
}

function attrOf(document: MLDocument<any, any>, selector: string, index = 0) {
	const el = document.querySelector(selector);
	const attr = el?.getAttributeTokens()[index];
	if (!el || !attr) {
		throw new TypeError(`No attribute ${index} on ${selector}`);
	}
	return attr;
}

describe('an attribute name that the HTML parser reads', () => {
	test('[ml-attr-name-route-001] is the name that the DOM gives it, whatever the case written', () => {
		const document = html('<div DATA-X="1"></div><svg VIEWBOX="0 0 1 1" ROLE="img"></svg>');
		const div = attrOf(document, 'div');
		expect(div.nameKey).toBe('data-x');
		expect(div.isNamedBy('data-x')).toBe(true);
		expect(div.isNamedBy('DATA-X')).toBe(true);
		// The parser restores the case that SVG gives its names
		const viewBox = attrOf(document, 'svg', 0);
		expect(viewBox.nameKey).toBe('viewBox');
		expect(viewBox.isNamedBy('viewBox')).toBe(true);
		expect(viewBox.isNamedBy('viewbox')).toBe(true);
		const role = attrOf(document, 'svg', 1);
		expect(role.nameKey).toBe('role');
		expect(role.isNamedBy('role')).toBe(true);
	});

	test('[ml-attr-name-route-002] is found by the lookups of the element in any case', () => {
		const document = html('<a HREF="x"></a><svg VIEWBOX="0 0 1 1"></svg>');
		const a = document.querySelector('a');
		expect(a?.getAttribute('href')).toBe('x');
		expect(a?.hasAttribute('HREF')).toBe(true);
		expect(a?.getAttributeToken('href')).toHaveLength(1);
		expect(a?.getAttributePretended('href')).toBe('x');
		expect(document.querySelector('svg')?.hasAttribute('viewBox')).toBe(true);
	});

	test('[ml-attr-name-route-003] folds only the ASCII letters', () => {
		// U+212A KELVIN SIGN is not an ASCII `K`
		const kelvin = String.fromCodePoint(8490);
		const attr = attrOf(html(`<div x-${kelvin}="1"></div>`), 'div');
		expect(attr.isNamedBy('x-k')).toBe(false);
		expect(attr.isNamedBy(`x-${kelvin}`)).toBe(true);
	});

	test('[ml-attr-name-route-004] of a custom element is folded as an HTML element', () => {
		const attr = attrOf(html('<x-a ID="1"></x-a>'), 'x-a');
		expect(attr.nameKey).toBe('id');
		expect(attr.isNamedBy('id')).toBe(true);
	});

	test('[ml-attr-name-route-005] the first of two spellings of one name is the one that the DOM keeps', () => {
		const el = html('<div id="a" ID="b"></div>').querySelector('div');
		expect(el?.getAttribute('id')).toBe('a');
		// Every attribute that was written is still there for a rule to check
		expect(el?.attributes).toHaveLength(2);
		expect(el?.getAttributeToken('id')).toHaveLength(2);
	});
});

describe('an attribute name that code sets through the DOM API', () => {
	test('[ml-attr-name-route-006] on an HTML element is folded, as setAttribute does', async () => {
		const document = await jsx('<div><div ROLE="button" /></div>');
		const attr = attrOf(document, 'div > div');
		expect(attr.nameKey).toBe('role');
		expect(attr.isNamedBy('role')).toBe(true);
		expect(document.querySelector('div > div')?.getAttribute('role')).toBe('button');
	});

	test('[ml-attr-name-route-007] on an SVG element stays as written', async () => {
		const document = await jsx('<svg ROLE="img" viewBox="0 0 1 1" viewbox="0 0 2 2" />');
		const role = attrOf(document, 'svg', 0);
		expect(role.nameKey).toBe('ROLE');
		expect(role.isNamedBy('role')).toBe(false);
		expect(role.isNamedBy('ROLE')).toBe(true);
		const svg = document.querySelector('svg');
		expect(svg?.getAttribute('role')).toBeNull();
		expect(svg?.hasAttribute('ROLE')).toBe(true);
		expect(attrOf(document, 'svg', 1).isNamedBy('viewbox')).toBe(false);
		expect(attrOf(document, 'svg', 2).isNamedBy('viewBox')).toBe(false);
	});

	test('[ml-attr-name-route-008] the computed role of an SVG element does not read ROLE as role', async () => {
		const roleOf = async (source: string) => {
			const document = await jsx(source);
			const el = document.querySelector('svg, div');
			return el ? getComputedRole(document.specs, el, ARIA_RECOMMENDED_VERSION, true).role?.name : undefined;
		};

		expect(await roleOf('<div ROLE="button" />')).toBe('button');
		expect(await roleOf('<svg ROLE="button" />')).not.toBe('button');
		expect(await roleOf('<svg role="button" />')).toBe('button');
	});

	test('[ml-attr-name-route-009] the last of two spellings of one name is the one that the DOM keeps', async () => {
		const el = (await jsx('<div id="a" ID="b" />')).querySelector('div');
		expect(el?.getAttribute('id')).toBe('b');
		expect(el?.attributes).toHaveLength(2);
	});

	test('[ml-attr-name-route-010] a name of the framework with a capital letter is not folded into one of the DOM', async () => {
		// `defaultValue` is a prop of React, not an attribute, so `defaultvalue` is not it
		const attrs = (await jsx('<input defaultValue="a" defaultvalue="b" />'))
			.querySelector('input')
			?.getAttributeTokens();
		expect(attrs?.[0]?.isNamedBy('defaultValue')).toBe(true);
		expect(attrs?.[1]?.isNamedBy('defaultValue')).toBe(false);
		// A name of the DOM is found by its lower-case spelling, which React spells in camel case
		const document = await jsx('<input tabIndex="0" />');
		expect(attrOf(document, 'input').isNamedBy('tabindex')).toBe(true);
	});
});

describe('an attribute name that is in an HTML string unless it is dynamic', () => {
	test('[ml-attr-name-route-011] a static one is read by the HTML parser and a dynamic one is set by code', async () => {
		const document = await jsx('<svg VIEWBOX="0 0 1 1" ROLE={r} />', { route: 'dom-api-when-dynamic' });
		// Static: the parser restores `viewBox`
		expect(attrOf(document, 'svg', 0).nameKey).toBe('viewBox');
		expect(attrOf(document, 'svg', 0).isNamedBy('viewbox')).toBe(true);
		// Dynamic: set as written
		expect(attrOf(document, 'svg', 1).nameKey).toBe('ROLE');
		expect(attrOf(document, 'svg', 1).isNamedBy('role')).toBe(false);
	});
});

describe('an attribute name of a component', () => {
	test('[ml-attr-name-route-012] is a prop, which is not folded', async () => {
		const attr = attrOf(await jsx('<Comp fooBar="1" />'), 'Comp');
		expect(attr.isNamedBy('fooBar')).toBe(true);
		expect(attr.isNamedBy('foobar')).toBe(false);
		expect(attr.isNamedBy('FOOBAR')).toBe(false);
	});

	test('[ml-attr-name-route-013] of a Vue component is the camel case of its name', async () => {
		const document = await jsx('<Comp my-label="1" />', { componentNameVariants: true });
		const attr = attrOf(document, 'Comp');
		expect(attr.isNamedBy('myLabel')).toBe(true);
		expect(attr.isNamedBy('mylabel')).toBe(false);
		// and the lookups of the element read it so
		expect(document.querySelector('Comp')?.getAttribute('myLabel')).toBe('1');
	});

	test('[ml-attr-name-route-014] is exact for the fromAttr of a pretender', async () => {
		const pretender = (source: string) =>
			jsx(source).then(document => {
				const el = document.querySelector('Comp');
				return el?.getAttributePretended('label');
			});
		expect(await pretender('<Comp label="a" />')).toBe('a');
		expect(await pretender('<Comp Label="a" />')).toBeNull();
	});
});

describe('the prefix of a name', () => {
	test('[ml-attr-name-route-017] is read as the DOM reads the name, or as written', async () => {
		const attr = attrOf(html('<div DATA-X="1"></div>'), 'div');
		expect(attr.isPrefixedBy('data-')).toBe(true);
		expect(attr.isPrefixedBy('DATA-')).toBe(true);
		expect(attr.isPrefixedBy('aria-')).toBe(false);
		// The attribute of a prop is its name as written
		const prop = attrOf(await jsx('<Comp fooBar="1" />'), 'Comp');
		expect(prop.isPrefixedBy('foo')).toBe(true);
		expect(prop.isPrefixedBy('FOO')).toBe(false);
		// On an SVG element that code sets, a name is as written
		const svg = attrOf(await jsx('<svg DATA-X="1" />'), 'svg');
		expect(svg.isPrefixedBy('DATA-')).toBe(true);
		expect(svg.isPrefixedBy('data-')).toBe(false);
		// A prefix with a capital letter, on an HTML element that code sets, is the prefix of a name of the framework
		const html5 = attrOf(await jsx('<div dataX="1" />'), 'div');
		expect(html5.isPrefixedBy('data')).toBe(true);
		expect(html5.isPrefixedBy('DATA')).toBe(false);
	});
});

describe('the suggestion of the framework for a name', () => {
	test('[ml-attr-name-route-018] is made for a spelling of another case as well', async () => {
		const jsxParser = await import('@markuplint/jsx-parser');
		const document = new MLDocument(
			jsxParser.parser.parse('<div tabindex="0" TABINDEX="1" tabIndex="2" />'),
			convertRuleset(),
			[{ ...(spec as unknown as MLMLSpec), acceptedAttrNames: 'idl' }, {}],
			{ ariaVersion: ARIA_RECOMMENDED_VERSION },
			{
				tagNameCaseSensitive: true,
				attrNameCaseSensitive: true,
				attrNameRoute: 'dom-api',
				duplicateAttrPrecedence: jsxParser.parser.duplicateAttrPrecedence,
			},
		);
		const el = document.querySelector('div');
		expect(el?.getAttributeToken('tabindex').map(attr => attr.candidate)).toStrictEqual([
			'tabIndex',
			'tabIndex',
			undefined,
		]);
	});
});

describe('an attribute selector', () => {
	test('[ml-attr-name-route-015] matches the name that the DOM gives the attribute', () => {
		const document = html('<svg VIEWBOX="0 0 1 1"></svg><div ROLE="x"></div><x-a DATA-A="1"></x-a>');
		expect(document.querySelector('svg')?.matches('[viewBox]')).toBe(true);
		// An SVG element matches a selector by the case of its names
		expect(document.querySelector('svg')?.matches('[viewbox]')).toBe(false);
		expect(document.querySelector('div')?.matches('[role]')).toBe(true);
		expect(document.querySelector('div')?.matches('[ROLE]')).toBe(true);
		expect(document.querySelector('x-a')?.matches('[data-a]')).toBe(true);
	});

	test('[ml-attr-name-route-016] does not match what the DOM keeps apart on an SVG element', async () => {
		const document = await jsx('<svg VIEWBOX="0 0 1 1" ROLE="img" />');
		const svg = document.querySelector('svg');
		expect(svg?.matches('[VIEWBOX]')).toBe(true);
		expect(svg?.matches('[viewBox]')).toBe(false);
		expect(svg?.matches('[role]')).toBe(false);
		expect(svg?.matches('[ROLE]')).toBe(true);
	});
});

describe('an attribute selector with a namespace', () => {
	test('[ml-attr-name-route-030] matches the local name of a prefixed attribute', () => {
		const svg = html('<svg XLINK:HREF="#a"></svg>').querySelector('svg');
		expect(svg?.matches('[xlink|href]')).toBe(true);
		expect(svg?.matches('[*|href]')).toBe(true);
		expect(svg?.matches('[xml|href]')).toBe(false);
	});
});

describe('an attribute selector on a component', () => {
	test('[ml-attr-name-route-024] matches the prop as the framework names it', async () => {
		const plain = (await jsx('<Foo fooBar="a" />')).querySelector('Foo');
		expect(plain?.matches('[fooBar]')).toBe(true);
		expect(plain?.matches('[foobar]')).toBe(false);
		const vue = (await jsx('<Foo my-label="a" />', { componentNameVariants: true })).querySelector('Foo');
		expect(vue?.matches('[myLabel]')).toBe(true);
		expect(vue?.matches('[my-label]')).toBe(true);
		expect(vue?.matches('[mylabel]')).toBe(false);
	});
});

describe('the namespace of a prefixed attribute name', () => {
	test('[ml-attr-name-route-022] is that of the prefix however the HTML parser reads its case', () => {
		const document = html('<svg XLINK:HREF="#a" xlink:title="b"></svg>');
		const upper = attrOf(document, 'svg', 0);
		const lower = attrOf(document, 'svg', 1);
		expect(upper.namespaceURI).toBe('http://www.w3.org/1999/xlink');
		expect(upper.localName).toBe('href');
		expect(lower.namespaceURI).toBe('http://www.w3.org/1999/xlink');
		expect(lower.localName).toBe('title');
	});

	test('[ml-attr-name-route-023] is none for a prefix that code sets in another case', async () => {
		const document = await jsx('<svg XLINK:HREF="#a" xlink:title="b"></svg>');
		expect(attrOf(document, 'svg', 0).namespaceURI).toBeNull();
		expect(attrOf(document, 'svg', 1).namespaceURI).toBe('http://www.w3.org/1999/xlink');
	});
});

describe('whether two names are one for an element', () => {
	test('[ml-attr-name-route-019] follows the HTML parser and the DOM API on an HTML element', async () => {
		const parsed = html('<div></div>').querySelector('div');
		expect(parsed?.isSameAttrName('ALT', 'alt')).toBe(true);
		expect(parsed?.isSameAttrName('alt', 'title')).toBe(false);
		const set = (await jsx('<div></div>')).querySelector('div');
		expect(set?.isSameAttrName('title', 'title')).toBe(true);
		expect(set?.isSameAttrName('TITLE', 'title')).toBe(false);
		expect(set?.isSameAttrName('defaultValue', 'defaultvalue')).toBe(false);
	});

	test('[ml-attr-name-route-020] keeps the spelling that code sets on an SVG element, and folds what the parser reads', async () => {
		const parsed = html('<svg></svg>').querySelector('svg');
		expect(parsed?.isSameAttrName('viewbox', 'viewBox')).toBe(true);
		const set = (await jsx('<svg></svg>')).querySelector('svg');
		expect(set?.isSameAttrName('viewbox', 'viewBox')).toBe(false);
		expect(set?.isSameAttrName('viewBox', 'viewBox')).toBe(true);
	});

	test('[ml-attr-name-route-031] reads a name that no attribute has as a static one where only dynamic attributes are set by code', async () => {
		const svelteLike = (await jsx('<svg></svg>', { route: 'dom-api-when-dynamic' })).querySelector('svg');
		expect(svelteLike?.isSameAttrName('viewbox', 'viewBox')).toBe(true);
		// Control: where every name is set by code, the same pair is two names
		const domApi = (await jsx('<svg></svg>', { route: 'dom-api' })).querySelector('svg');
		expect(domApi?.isSameAttrName('viewbox', 'viewBox')).toBe(false);
	});

	test('[ml-attr-name-route-021] compares a prop of a component as the framework does', async () => {
		const plain = (await jsx('<Foo />')).querySelector('Foo');
		expect(plain?.isSameAttrName('fooBar', 'foobar')).toBe(false);
		expect(plain?.isSameAttrName('fooBar', 'fooBar')).toBe(true);
		const vue = (await jsx('<Foo />', { componentNameVariants: true })).querySelector('Foo');
		expect(vue?.isSameAttrName('my-label', 'myLabel')).toBe(true);
		expect(vue?.isSameAttrName('mylabel', 'myLabel')).toBe(false);
	});
});

describe('the fromAttr of a pretender of a component in JSX', () => {
	const labelOf = async (source: string) => {
		const jsxParser = await import('@markuplint/jsx-parser');
		const document = new MLDocument(
			jsxParser.parser.parse(source),
			convertRuleset(),
			[spec as unknown as MLMLSpec, {}],
			{ ariaVersion: ARIA_RECOMMENDED_VERSION },
			{
				tagNameCaseSensitive: true,
				attrNameCaseSensitive: true,
				attrNameRoute: 'dom-api',
				duplicateAttrPrecedence: jsxParser.parser.duplicateAttrPrecedence,
				pretenders: [
					{
						selector: 'Comp',
						as: {
							element: 'button',
							attrs: [{ name: 'aria-label', value: { fromAttr: 'label', omitIfMissing: true } }],
						},
					},
				],
			},
		);
		const el = document.querySelector('Comp');
		return (el?.pretenderContext as { as: { getAttribute(name: string): string | null } } | null)?.as.getAttribute(
			'aria-label',
		);
	};

	test('[ml-attr-name-route-025] reads the prop by the spelling of the pretender only', async () => {
		expect(await labelOf('<Comp label="a" />')).toBe('a');
		expect(await labelOf('<Comp Label="a" />')).toBeNull();
	});

	test('[ml-attr-name-route-039] reads the last of two props of one name, as the props object keeps it', async () => {
		expect(await labelOf('<Comp label="a" label="b" />')).toBe('b');
	});
});

describe('the named items of the attributes of an element', () => {
	test('[ml-attr-name-route-026] are found by the name that the DOM gives, on an element that the HTML parser reads', () => {
		const svg = html('<svg VIEWBOX="0 0 1 1"></svg>').querySelector('svg');
		expect(svg?.attributes.getNamedItem('VIEWBOX')?.value).toBe('0 0 1 1');
		expect(svg?.attributes.getNamedItem('viewBox')?.value).toBe('0 0 1 1');
		expect(svg?.attributes.getNamedItem('viewbox')?.value).toBe('0 0 1 1');
		expect(svg?.attributes.getNamedItem('role')).toBeNull();
		const div = html('<div ROLE="x"></div>').querySelector('div');
		expect(div?.attributes.getNamedItem('role')?.value).toBe('x');
		expect(div?.attributes.getNamedItem('ROLE')?.value).toBe('x');
	});

	test('[ml-attr-name-route-027] are found by the spelling that code sets, on an SVG element', async () => {
		const svg = (await jsx('<svg VIEWBOX="0 0 1 1" viewBox="0 0 2 2" />')).querySelector('svg');
		expect(svg?.attributes.getNamedItem('VIEWBOX')?.value).toBe('0 0 1 1');
		expect(svg?.attributes.getNamedItem('viewBox')?.value).toBe('0 0 2 2');
		expect(svg?.attributes.getNamedItem('viewbox')).toBeNull();
		const div = (await jsx('<div ROLE="x" />')).querySelector('div');
		expect(div?.attributes.getNamedItem('role')?.value).toBe('x');
	});
});

describe('the value of an attribute of a Vue template', () => {
	const vueDiv = async (source: string) => {
		const vueParser = await import('@markuplint/vue-parser');
		const { createTestDocument } = await import('../../test/index.js');
		const vueSpec = await import('@markuplint/vue-spec');
		// The directives (`:class`) are told by the patterns of the spec of the framework
		const specs = { ...(spec as unknown as MLMLSpec), directivePatterns: vueSpec.default.directivePatterns };
		return createTestDocument(source, { parser: vueParser, specs }).querySelector('div');
	};

	test('[ml-attr-name-route-028] is the first of a duplicatable name and is not the directive that binds it', async () => {
		const el = await vueDiv('<template><div class="a" :class="b"></div></template>');
		expect(el?.getAttributeToken('class')).toHaveLength(2);
		expect(el?.getAttribute('class')).toBe('a');
		const reversed = await vueDiv('<template><div :class="b" class="a"></div></template>');
		expect(reversed?.getAttribute('class')).toBe('a');
	});

	test('[ml-attr-name-route-029] is the last of two plain spellings of a name', async () => {
		const el = await vueDiv('<template><div id="a" ID="b"></div></template>');
		expect(el?.getAttribute('id')).toBe('b');
	});

	test('[ml-attr-name-route-032] of a duplicatable name is the node of the static one, as its value is', async () => {
		const el = await vueDiv('<template><div :class="b" class="a"></div></template>');
		expect(el?.getAttributeNode('class')?.value).toBe('a');
		expect(el?.attributes.getNamedItem('class')?.value).toBe('a');
	});

	test('[ml-attr-name-route-033] of a key written twice is the first, which the compiler keeps', async () => {
		const staticFirst = await vueDiv('<template><div role="button" :role="r"></div></template>');
		expect(staticFirst?.getAttribute('role')).toBe('button');
		expect(staticFirst?.getAttributeNode('role')?.value).toBe('button');
		expect(staticFirst?.attributes.getNamedItem('role')?.value).toBe('button');
		const boundFirst = await vueDiv('<template><div :role="r" role="button"></div></template>');
		expect(boundFirst?.getAttribute('role')).toBe('r');
		expect(boundFirst?.getAttributeNode('role')).toBe(boundFirst?.getAttributeToken('role')[0]);
	});

	test('[ml-attr-name-route-034] of two spellings is the key set last, which keeps the place where it is first written', async () => {
		const el = await vueDiv('<template><div id="a" ID="b" id="c"></div></template>');
		expect(el?.getAttribute('id')).toBe('b');
		expect(el?.getAttributeNode('id')?.nameNode?.raw).toBe('ID');
	});
});

describe('the attribute node of a name that is written twice', () => {
	/** The test document of the JSX parser, which tells what a literal value outputs. */
	const jsxDiv = async (source: string) => {
		const jsxParser = await import('@markuplint/jsx-parser');
		const { createTestDocument } = await import('../../test/index.js');
		return createTestDocument(source, { parser: jsxParser }).querySelector('div');
	};

	test('[ml-attr-name-route-035] is the first in the HTML syntax, as its value is', () => {
		const el = html('<div role="button" role="link"></div>').querySelector('div');
		expect(el?.getAttribute('role')).toBe('button');
		expect(el?.getAttributeNode('role')?.value).toBe('button');
		expect(el?.attributes.getNamedItem('role')?.value).toBe('button');
		expect(el?.getAttributeToken('role').map(attr => attr.value)).toStrictEqual(['button', 'link']);
	});

	test('[ml-attr-name-route-036] is the last that code sets in JSX, as its value is', async () => {
		const el = await jsxDiv('<div role="button" role="link" />');
		const node = el?.getAttributeNode('role');
		expect(node).toBe(el?.getAttributeToken('role')[1]);
		expect(node?.value).toBe('link');
		expect(el?.getAttribute('role')).toBe('link');
		expect(el?.attributes.getNamedItem('role')).toBe(node);
		const dynamic = await jsxDiv('<div role="button" role={props.role} />');
		expect(dynamic?.getAttributeNode('role')).toBe(dynamic?.getAttributeToken('role')[1]);
		expect(dynamic?.getAttributeNode('role')?.isDynamicValue).toBe(true);
	});

	test('[ml-attr-name-route-037] is none when the key that code sets last is one that the framework does not output', async () => {
		const absentLast = await jsxDiv('<div role="button" role={undefined} />');
		expect(absentLast?.getAttribute('role')).toBeNull();
		expect(absentLast?.getAttributeNode('role')).toBeNull();
		expect((await jsxDiv('<div hidden hidden={false} />'))?.getAttribute('hidden')).toBeNull();
		expect((await jsxDiv('<div role={undefined} role="button" />'))?.getAttribute('role')).toBe('button');
	});

	test('[ml-attr-name-route-038] of two spellings in JSX is the key set last, which keeps the place where it is first written', async () => {
		const el = await jsxDiv('<div id="a" ID="b" id="c" />');
		expect(el?.getAttribute('id')).toBe('b');
		expect(el?.getAttributeNode('id')?.nameNode?.raw).toBe('ID');
	});

	test('[ml-attr-name-route-040] is the static one when a key that code sets is not output, in Svelte', async () => {
		const svelteParser = await import('@markuplint/svelte-parser');
		const { createTestDocument } = await import('../../test/index.js');
		const el = createTestDocument('<div id="a" ID={undefined}></div>', { parser: svelteParser }).querySelector(
			'div',
		);
		expect(el?.getAttribute('id')).toBe('a');
		expect(el?.getAttributeNode('id')?.value).toBe('a');
	});
});

describe('the namespace and the local name of an attribute', () => {
	const XLINK = 'http://www.w3.org/1999/xlink';
	const NAMES = [
		'xlink:href',
		'XLINK:TITLE',
		'xlink:foo',
		'xml:lang',
		'XML:SPACE',
		'xml:base',
		'xmlns',
		'xmlns:xlink',
		'svg:href',
		'foo:aria-label',
		'href',
	];

	test.each(['p', 'svg', 'math'])(
		'[ml-attr-name-route-041] are those that jsdom gives the attributes of <%s>',
		async name => {
			const { JSDOM } = await import('jsdom');
			const source = `<${name} ${NAMES.map(attr => `${attr}="x"`).join(' ')}></${name}>`;
			const expected = new JSDOM(source).window.document.querySelector(name)!;
			const actual = html(source).querySelector(name)!;
			const namesOf = (attrs: Iterable<Attr>) =>
				Array.from(attrs, ({ namespaceURI, localName }) => ({ namespaceURI, localName }));
			expect(namesOf(actual.attributes)).toStrictEqual(namesOf(expected.attributes));
			expect(actual.attributes).toHaveLength(NAMES.length);
		},
	);

	test('[ml-attr-name-route-042] follow the element that a pretender puts there', async () => {
		const { createTestDocument } = await import('../../test/index.js');
		const document = createTestDocument('<x-icon xlink:href="#a"></x-icon><x-link xlink:href="#a"></x-link>', {
			pretenders: [
				{ selector: 'x-icon', as: { element: 'svg', inheritAttrs: true } },
				{ selector: 'x-link', as: { element: 'a', inheritAttrs: true } },
			],
		});
		expect(document.querySelector('svg')?.matches('[xlink|href]')).toBe(true);
		expect(document.querySelector('a')?.matches('[xlink|href]')).toBe(false);
	});

	test('[ml-attr-name-route-043] of a prop follow the place of a component that nothing resolves', async () => {
		const document = await jsx('<div><Foo xlink:href="#a" /><svg><Bar xlink:href="#a" /></svg></div>');
		expect(attrOf(document, 'Foo').namespaceURI).toBeNull();
		expect(attrOf(document, 'Foo').localName).toBe('xlink:href');
		expect(attrOf(document, 'Bar').namespaceURI).toBe(XLINK);
		expect(attrOf(document, 'Bar').localName).toBe('href');
	});

	const source =
		'<div><a xlink:href="x" xml:lang="en"></a><svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><use xlink:href="x"/><g xml:lang="en"/><text xml:space="preserve"/><path xlink:title="t"/></svg></div>';

	const table: [string, string[]][] = [
		['[href]', ['use']],
		['[*|href]', ['use']],
		['[xlink|href]', ['use']],
		['[|href]', []],
		[String.raw`[xlink\:href]`, ['a', 'use']],
		['[xml|lang]', ['g']],
		['[*|lang]', ['g']],
		['[lang]', []],
		['[|lang]', []],
		[String.raw`[xml\:lang]`, ['a', 'g']],
		[String.raw`[|xml\:lang]`, ['a']],
		['[xml|space]', ['text']],
		['[xmlns]', ['svg']],
		['[|xmlns]', []],
		['[*|xlink]', ['svg']],
		['[xlink]', []],
		['[title]', []],
		['[*|title]', ['path']],
		[String.raw`[xlink\:title]`, ['path']],
	];

	test.each(table)('[ml-attr-name-route-044] %s matches %j in HTML', (selector, expected) => {
		expect(Array.from(html(source).querySelectorAll(selector), el => el.localName)).toStrictEqual(expected);
	});

	test.each(table)('[ml-attr-name-route-045] %s matches %j in JSX', async (selector, expected) => {
		const document = await jsx(source);
		expect(Array.from(document.querySelectorAll(selector), el => el.localName)).toStrictEqual(expected);
	});
});

describe('the name of a directive as it is written', () => {
	const directivePatterns = [
		{ pattern: '^(?:data-)?hx-on[:-]([a-z]+)$', potentialName: 'on$1', isDirective: true as const },
		{ pattern: '^(?:v-bind:|:)(.+)$', potentialName: '$1', isDynamicValue: true as const },
	];
	const documentOf = (source: string, options?: Options) =>
		new MLDocument(
			htmlParser.parse(source),
			convertRuleset(),
			[spec as unknown as MLMLSpec, { directivePatterns }],
			{ ariaVersion: ARIA_RECOMMENDED_VERSION },
			{ attrNameRoute: options?.route },
		);

	test('[ml-attr-name-route-046] is a name of the attribute, beside the one that it resolves to', () => {
		const attr = attrOf(documentOf('<b data-hx-on:click="a"></b>'), 'b');
		expect(attr.name).toBe('onclick');
		expect(attr.isNamedBy('onclick')).toBe(true);
		expect(attr.isNamedBy('data-hx-on:click')).toBe(true);
		expect(attr.isNamedBy('hx-on:click')).toBe(false);
		expect(attr.isPrefixedBy('data-')).toBe(true);
		expect(attr.isPrefixedBy('on')).toBe(true);
		expect(attr.isPrefixedBy('hx-')).toBe(false);
	});

	test('[ml-attr-name-route-047] is folded where the HTML parser folds a name, and not where code sets it', () => {
		const parsed = attrOf(documentOf('<b DATA-HX-ON:click="a"></b>'), 'b');
		expect(parsed.isNamedBy('data-hx-on:click')).toBe(true);
		expect(parsed.isPrefixedBy('data-hx-')).toBe(true);
		const set = attrOf(documentOf('<b :TITLE="a"></b>', { route: 'dom-api' }), 'b');
		expect(set.isNamedBy(':TITLE')).toBe(true);
		expect(set.isNamedBy(':title')).toBe(false);
	});

	test('[ml-attr-name-route-048] is not a name that a selector finds', () => {
		const b = documentOf('<b data-hx-on:click="a"></b>').querySelector('b');
		expect(b?.matches('[onclick]')).toBe(true);
		expect(b?.matches(String.raw`[data-hx-on\:click]`)).toBe(false);
	});

	test('[ml-attr-name-route-049] of one that the spec calls a spread is its local name', () => {
		const spread = new MLDocument(
			htmlParser.parse('<b v-bind="a"></b>'),
			convertRuleset(),
			[spec as unknown as MLMLSpec, { directivePatterns: [{ pattern: '^v-bind$', isSpread: true }] }],
			{ ariaVersion: ARIA_RECOMMENDED_VERSION },
		);
		expect(attrOf(spread, 'b').isSpread).toBe(true);
		expect(attrOf(spread, 'b').localName).toBe('v-bind');
	});

	test('[ml-attr-name-route-050] is a name of a directive that the parser of the language knows', async () => {
		const astroParser = await import('@markuplint/astro-parser');
		const { createTestDocument } = await import('../../test/index.js');
		const document = createTestDocument('<b class:list={a} set:html={b} title="c"></b>', { parser: astroParser });
		expect(attrOf(document, 'b', 0).isWrittenAs('class:list')).toBe(true);
		expect(attrOf(document, 'b', 0).isNamedBy('class')).toBe(true);
		expect(attrOf(document, 'b', 1).isWrittenAs('set:html')).toBe(true);
		expect(attrOf(document, 'b', 2).isWrittenAs('title')).toBe(false);
	});
});
