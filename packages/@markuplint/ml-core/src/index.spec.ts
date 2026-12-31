// @ts-nocheck

import specs from '@markuplint/html-spec';
import { describe, test, expect } from 'vitest';

import { createRule } from './ml-rule/create-test-rule.js';
import { createTestDocument, createTestElement, createTestNodeList } from './test/index.js';

/**
 * Creates a flat, offset-sorted token list for test assertions (replaces removed createTestTokenList).
 */
function createTestTokenList(sourceCode) {
	const document = createTestDocument(sourceCode);
	const tokens = [];
	for (const node of document.nodeList) {
		tokens.push(node);
		if (node.is(node.ELEMENT_NODE) && node.closeTag) {
			tokens.push(node.closeTag);
		}
	}
	return tokens.toSorted((a, b) => a.startOffset - b.startOffset);
}

describe('AST', () => {
	test('node count', () => {
		const nodeList = createTestNodeList('<div>text</div>');
		expect(nodeList.length).toBe(2);
	});

	test('raw', () => {
		const nodeList = createTestNodeList('<div>text</div>');
		expect(nodeList[0].raw).toBe('<div>');
		expect(nodeList[1].raw).toBe('text');
		expect(nodeList[0].closeTag.raw).toBe('</div>');
	});

	test('the end tag of an element whose start tag is omitted is its close tag', () => {
		const document = createTestDocument('<!doctype html><head></head><body></body></html>');
		const html = document.querySelector('html');
		expect(html.isOmitted).toBe(true);
		expect(html.raw).toBe('');
		expect(html.closeTag.raw).toBe('</html>');
		expect(document.nodeList.filter(node => node.isBogus)).toStrictEqual([]);
	});

	test('raw', () => {
		const tokens = createTestTokenList(`
<div>
	text
</div>`);
		expect(tokens[0].raw).toBe('\n');
		expect(tokens[1].raw).toBe('<div>');
		expect(tokens[2].raw).toBe('\n\ttext\n');
		expect(tokens[3].raw).toBe('</div>');
	});

	test('raw', () => {
		const tokens = createTestTokenList(`
    <div>
        text
    </div>`);
		expect(tokens[0].raw).toBe('\n    ');
		expect(tokens[1].raw).toBe('<div>');
		expect(tokens[2].raw).toBe('\n        text\n    ');
		expect(tokens[3].raw).toBe('</div>');
		expect(tokens[0].prevToken).toBe(null);
		expect(tokens[1].prevToken.raw).toBe('\n    ');
		expect(tokens[2].prevToken.raw).toBe('<div>');
		expect(tokens[1].prevToken.uuid).toBe(tokens[0].uuid);
		expect(tokens[2].prevToken.uuid).toBe(tokens[1].uuid);
	});

	test('raw', () => {
		const tokens = createTestTokenList(`
    <div>
        <span>text</span>
    </div>`);
		expect(tokens[0].raw).toBe('\n    ');
		expect(tokens[1].raw).toBe('<div>');
		expect(tokens[2].raw).toBe('\n        ');
		expect(tokens[3].raw).toBe('<span>');
		expect(tokens[4].raw).toBe('text');
		expect(tokens[5].raw).toBe('</span>');
		expect(tokens[6].raw).toBe('\n    ');
		expect(tokens[7].raw).toBe('</div>');
	});

	test('raw', () => {
		const tokens = createTestTokenList(`
<div>
	<span>text</span>
</div>`);
		expect(tokens[0].raw).toBe('\n');
		expect(tokens[1].raw).toBe('<div>');
		expect(tokens[2].raw).toBe('\n\t');
		expect(tokens[3].raw).toBe('<span>');
		expect(tokens[4].raw).toBe('text');
		expect(tokens[5].raw).toBe('</span>');
		expect(tokens[6].raw).toBe('\n');
		expect(tokens[7].raw).toBe('</div>');
	});

	test('classList', () => {
		const el = createTestElement('<div class="a b c"></div>');
		expect([...el.classList]).toStrictEqual(['a', 'b', 'c']);
	});

	test('classList is split on ASCII white space only', () => {
		const el = createTestElement('<div class=" a\u00A0b\tc\nd "></div>');
		expect([...el.classList]).toStrictEqual(['a\u00A0b', 'c', 'd']);
	});

	test('namespace', () => {
		const tokens = createTestTokenList(`<div>
	<svg>
		<a></a>
		<foreignObject>
			<div></div>
		</foreignObject>
	</svg>
	<a></a>
</div>
`);
		expect(tokens[0].nodeName).toBe('DIV');
		expect(tokens[0].namespaceURI).toBe('http://www.w3.org/1999/xhtml');
		expect(tokens[2].nodeName).toBe('svg');
		expect(tokens[2].namespaceURI).toBe('http://www.w3.org/2000/svg');
		expect(tokens[4].nodeName).toBe('a');
		expect(tokens[4].namespaceURI).toBe('http://www.w3.org/2000/svg');
		expect(tokens[7].nodeName).toBe('foreignObject');
		expect(tokens[7].namespaceURI).toBe('http://www.w3.org/2000/svg');
		expect(tokens[9].nodeName).toBe('DIV');
		expect(tokens[9].namespaceURI).toBe('http://www.w3.org/1999/xhtml');
		expect(tokens[16].nodeName).toBe('A');
		expect(tokens[16].namespaceURI).toBe('http://www.w3.org/1999/xhtml');
	});

	test('toString', () => {
		const raw = `
	<div>
		<span attr attr2 attr3="value" attr4=value>text</span>
	</div>`;
		const doc = createTestDocument(raw);
		expect(doc.toString()).toBe(raw);
	});

	test('IDL attribute in JSX', async () => {
		expect(
			createTestElement('<label></label>', {
				parser: await import('@markuplint/jsx-parser'),
				specs: { ...specs, acceptedAttrNames: 'idl' },
			}).getAttributeNode('for')?.localName,
		).toBeUndefined();
		expect(
			createTestElement('<label htmlFor></label>', {
				parser: await import('@markuplint/jsx-parser'),
				specs: { ...specs, acceptedAttrNames: 'idl' },
			}).getAttributeNode('for')?.localName,
		).toBe('for');
		expect(
			createTestElement('<label htmlFor></label>', {
				parser: await import('@markuplint/jsx-parser'),
				specs: { ...specs, acceptedAttrNames: 'idl' },
			}).getAttributeNode('htmlFor')?.localName,
		).toBeUndefined();
	});

	test('IDL attribute candidate in idl mode vs both mode', async () => {
		// In 'idl' mode, using content name suggests the IDL name
		const idlEl = createTestElement('<div tabindex="0"></div>', {
			parser: await import('@markuplint/jsx-parser'),
			specs: { ...specs, acceptedAttrNames: 'idl' },
		});
		expect(idlEl.getAttributeNode('tabindex')?.candidate).toBe('tabIndex');

		// In 'both' mode, no candidate is set (both names are accepted)
		const bothEl = createTestElement('<div tabindex="0"></div>', {
			parser: await import('@markuplint/jsx-parser'),
			specs: { ...specs, acceptedAttrNames: 'both' },
		});
		expect(bothEl.getAttributeNode('tabindex')?.candidate).toBeUndefined();
	});

	test('getAttributeToken matches attribute names case-insensitively (#4180)', () => {
		const el = createTestElement('<div ARIA-HIDDEN="true" Data-Foo="1"></div>');
		expect(el.getAttributeToken('aria-hidden').map(attr => attr.value)).toStrictEqual(['true']);
		expect(el.getAttributeToken('ARIA-HIDDEN').map(attr => attr.value)).toStrictEqual(['true']);
		expect(el.getAttributeNode('data-foo')?.value).toBe('1');
		expect(el.getAttributeToken('aria-label')).toStrictEqual([]);
	});

	test('rule', () => {
		const document = createTestDocument('<div><span>text</span></div>', {
			config: {
				rules: {
					ruleA: true,
					ruleB: true,
				},
				nodeRules: [
					{
						selector: 'span',
						rules: {
							ruleA: false,
						},
					},
				],
			},
		});
		const ruleA = createRule({
			name: 'ruleA',
			defaultValue: 'foo',
			defaultOptions: null,
			verify() {
				throw new Error();
			},
		});
		document.setRule(ruleA);
		expect(document.nodeList[1].rule.disabled).toBe(true);
		const ruleB = createRule({
			name: 'ruleB',
			defaultValue: 'foo',
			defaultOptions: null,
			verify() {
				throw new Error();
			},
		});
		document.setRule(ruleB);
		expect(document.nodeList[1].rule.disabled).toBe(false);
	});
});

describe('Selector', () => {
	test('nodeName case-sensitive', async () => {
		expect(createTestElement('<DIV></DIV>').matches('div')).toBeTruthy();
		expect(createTestElement('<DIV></DIV>').matches('DIV')).toBeTruthy();
		expect(
			createTestElement('<Div></Div>', {
				parser: await import('@markuplint/jsx-parser'),
			}).matches('DIV'),
		).toBeFalsy();
	});

	test('Pug has PSBlock', async () => {
		const el = createTestElement(
			`
div#hoge.foo.bar
	if foo
		a(href="path/to")`,
			{
				parser: await import('@markuplint/pug-parser'),
			},
		);
		const a = el.childNodes[0].childNodes[0];
		expect(el.matches('*')).toBeTruthy();
		expect(el.matches('div')).toBeTruthy();
		expect(el.matches('div#hoge')).toBeTruthy();
		expect(el.matches('div#fuga')).toBe(false);
		expect(el.matches('#hoge')).toBeTruthy();
		expect(el.matches('div.foo')).toBeTruthy();
		expect(el.matches('div.bar')).toBeTruthy();
		expect(el.matches('.foo')).toBeTruthy();
		expect(el.matches('.foo.bar')).toBeTruthy();
		expect(el.matches('.any')).toBe(false);
		expect(a.matches('*')).toBeTruthy();
		expect(a.matches('a')).toBeTruthy();
		expect(a.matches('div a')).toBeTruthy();
		expect(a.matches('div > a')).toBeTruthy();
	});

	test('Attribute potential name', async () => {
		expect(
			createTestElement('<div tabIndex className><label htmlFor></label></div>', {
				parser: await import('@markuplint/jsx-parser'),
				specs: { ...specs, acceptedAttrNames: 'idl' },
			}).matches('[tabindex][class]:has(>label[for])'),
		).toBeTruthy();

		expect(
			createTestElement('<svg><image clipPath /></svg>', {
				parser: await import('@markuplint/jsx-parser'),
				specs: { ...specs, acceptedAttrNames: 'idl' },
			}).matches('svg:has(>image[clip-path])'),
		).toBeTruthy();
	});

	test('pretenders', async () => {
		expect(createTestElement('<div as="span"></div>').matches('span')).toBeFalsy();
		expect(createTestElement('<x-div as="span"></x-div>').matches('span')).toBeTruthy();

		expect(
			createTestElement('<Custom as="div"></Custom>', {
				parser: await import('@markuplint/jsx-parser'),
				pretenders: [
					{
						selector: 'Custom',
						as: 'div',
					},
				],
			}).matches('div'),
		).toBeTruthy();

		expect(
			createTestElement('<Custom as="div"></Custom>', {
				parser: await import('@markuplint/jsx-parser'),
				pretenders: [
					{
						selector: 'Custom',
						as: 'div',
					},
				],
			}).matches('Custom'),
		).toBeTruthy();
	});

	test('pretenders: slots: null treats component as void-like (no children shared)', async () => {
		const jsxParser = await import('@markuplint/jsx-parser');

		// slots: null — virtual element should have no children
		const voidEl = createTestElement('<VoidComp>child text</VoidComp>', {
			parser: jsxParser,
			pretenders: [
				{
					selector: 'VoidComp',
					as: { element: 'img', slots: null },
				},
			],
		});
		expect(voidEl.pretenderContext?.type).toBe('pretender');
		expect([...(voidEl.pretenderContext as any).as.childNodes]).toHaveLength(0);

		// slots: true — virtual element should share children
		const slotEl = createTestElement('<SlotComp>child text</SlotComp>', {
			parser: jsxParser,
			pretenders: [
				{
					selector: 'SlotComp',
					as: { element: 'div', slots: true },
				},
			],
		});
		expect(slotEl.pretenderContext?.type).toBe('pretender');
		expect([...(slotEl.pretenderContext as any).as.childNodes].length).toBeGreaterThan(0);
	});

	test('pretenders: bare string identity (slots undefined) shares children for backward compat', async () => {
		const jsxParser = await import('@markuplint/jsx-parser');

		const el = createTestElement('<Comp>child text</Comp>', {
			parser: jsxParser,
			pretenders: [
				{
					selector: 'Comp',
					as: 'div',
				},
			],
		});
		expect(el.pretenderContext?.type).toBe('pretender');
		expect([...(el.pretenderContext as any).as.childNodes].length).toBeGreaterThan(0);
	});

	describe('pretenders: fromAttr', () => {
		const createComp = async (code: string, omitIfMissing: boolean) =>
			createTestElement(code, {
				parser: await import('@markuplint/jsx-parser'),
				pretenders: [
					{
						selector: 'Comp',
						as: {
							element: 'button',
							attrs: [
								{
									name: 'type',
									value: omitIfMissing
										? { fromAttr: 'kind', omitIfMissing: true }
										: { fromAttr: 'kind' },
								},
							],
						},
					},
				],
			});

		const getAs = (el: { pretenderContext: unknown }) =>
			(el.pretenderContext as { as: { getAttribute(name: string): string | null } }).as;

		test('the value of the attribute at the usage site is copied', async () => {
			const el = await createComp('<Comp kind="submit" />', true);
			expect(getAs(el).getAttribute('type')).toBe('submit');
		});

		test('an attribute that is missing at the usage site is not created with omitIfMissing', async () => {
			const el = await createComp('<Comp />', true);
			expect(getAs(el).getAttribute('type')).toBeNull();
		});

		test('an attribute that is missing at the usage site is created empty without omitIfMissing', async () => {
			const el = await createComp('<Comp />', false);
			expect(getAs(el).getAttribute('type')).toBe('');
		});

		test.each([true, false])('an expression at the usage site stays dynamic (omitIfMissing: %s)', async flag => {
			const el = await createComp('<Comp kind={kind} />', flag);
			const as = (el.pretenderContext as { as: { getAttributeToken(name: string): { isDynamicValue?: true }[] } })
				.as;
			expect(as.getAttributeToken('type').map(attr => attr.isDynamicValue)).toStrictEqual([true]);
		});
	});

	// Issue #3740: HTML elements must never be pretendered. Allowing `<marquee as="div">`
	// or a config-driven HTML→HTML pretender would silently mask standards-conformance
	// violations (deprecation, ARIA role restrictions) on the original tag.
	test('pretenders: ignored when selector matches an HTML element (issue-3740)', () => {
		const el = createTestElement('<marquee>x</marquee>', {
			specs,
			pretenders: [
				{
					selector: 'marquee',
					as: 'div',
				},
			],
		});
		expect(el.pretenderContext).toBeNull();
		expect(el.localName).toBe('marquee');
	});

	test('pretenders: still applies to web-component selectors (issue-3740)', () => {
		const el = createTestElement('<x-marquee>x</x-marquee>', {
			specs,
			pretenders: [
				{
					selector: 'x-marquee',
					as: 'marquee',
				},
			],
		});
		expect(el.pretenderContext?.type).toBe('pretender');
		expect(el.localName).toBe('marquee');
	});

	test('pretenders: applies to non-spec custom names parsed as HTML (issue-3740)', () => {
		// `<SimpleButton>` lowercased by the HTML parser becomes `simplebutton`. It is
		// not a hyphenated custom element, so the parser tags it `elementType='html'`,
		// but the spec has no entry — pretender should still apply (covers the
		// pretenders.scan workflow).
		const el = createTestElement('<SimpleButton>x</SimpleButton>', {
			specs,
			pretenders: [
				{
					selector: 'SimpleButton',
					as: 'button',
				},
			],
		});
		expect(el.pretenderContext?.type).toBe('pretender');
		expect(el.localName).toBe('button');
	});

	test('pretenders: aria field on HTML selector is ignored (issue-3740)', () => {
		// Even an `aria` payload cannot opt an HTML element back into pretender mode —
		// the entire config entry is a no-op when the selector resolves to a standard
		// HTML element. This guards against accidentally bypassing the standard-HTML
		// reject by adding `aria.name`.
		const el = createTestElement('<button>x</button>', {
			specs,
			pretenders: [
				{
					selector: 'button',
					as: { element: 'a', aria: { name: 'overridden' } },
				},
			],
		});
		expect(el.pretenderContext).toBeNull();
		expect(el.localName).toBe('button');
	});
});

describe('Rule', () => {
	test('regexSelector', () => {
		const document = createTestDocument('<img src="path/to/name.png" />', {
			config: {
				rules: {
					ruleA: true,
				},
				nodeRules: [
					{
						regexSelector: {
							nodeName: 'img',
							attrName: 'src',
							attrValue: '/(?<fileName>[a-z0-9_-]+)\\.png$/',
						},
						rules: {
							ruleA: {
								value: 'fileName is {{ fileName }}',
								options: {
									propA: 'fileName is {{ fileName }}',
									propB: ['fileName is {{ fileName }}'],
									propC: {
										prop: 'fileName is {{ fileName }}',
									},
								},
							},
						},
					},
				],
			},
		});
		const ruleA = createRule({
			name: 'ruleA',
			defaultValue: 'foo',
			defaultOptions: null,
			verify() {
				throw new Error();
			},
		});
		document.setRule(ruleA);
		expect(document.nodeList[0].rule).toStrictEqual({
			disabled: false,
			reason: undefined,
			severity: 'error',
			value: 'fileName is name',
			options: {
				propA: 'fileName is name',
				propB: ['fileName is name'],
				propC: {
					prop: 'fileName is name',
				},
			},
		});
	});

	test('extend rule settings', () => {
		const document = createTestDocument('<span class="a"></span><div class="b"><span></span></div>', {
			config: {
				rules: {
					ruleA: {
						severity: 'error',
						reason: '123',
					},
					ruleB: {
						severity: 'info',
						reason: '456',
					},
					ruleC: false,
					ruleD: true,
					ruleE: {
						value: '789',
					},
				},
				nodeRules: [
					{
						selector: '.a',
						rules: {
							ruleA: {
								severity: 'info',
								reason: '456',
							},
							ruleB: {},
							ruleC: true,
							ruleD: false,
							ruleE: false,
						},
					},
				],
				childNodeRules: [
					{
						selector: '.b',
						rules: {
							ruleA: {
								severity: 'info',
								reason: '456',
							},
							ruleB: {},
							ruleC: true,
							ruleD: false,
							ruleE: false,
						},
					},
				],
			},
		});

		expect(document.nodeList[0].nodeName).toBe('SPAN');
		expect(document.nodeList[1].nodeName).toBe('DIV');
		expect(document.nodeList[2].nodeName).toBe('SPAN');

		const ruleA = createRule({
			name: 'ruleA',
			defaultValue: 'foo',
			defaultOptions: null,
			verify() {
				throw new Error();
			},
		});
		const ruleB = createRule({
			name: 'ruleB',
			defaultValue: 'bar',
			defaultOptions: null,
			verify() {
				throw new Error();
			},
		});
		const ruleC = createRule({
			name: 'ruleC',
			defaultValue: 'buz',
			defaultOptions: null,
			verify() {
				throw new Error();
			},
		});
		const ruleD = createRule({
			name: 'ruleD',
			defaultValue: 'fuz',
			defaultOptions: null,
			verify() {
				throw new Error();
			},
		});
		const ruleE = createRule({
			name: 'ruleE',
			defaultValue: 'piyo',
			defaultOptions: null,
			verify() {
				throw new Error();
			},
		});

		document.setRule(ruleA);
		const resultA = {
			disabled: false,
			reason: '456',
			severity: 'info',
			value: 'foo',
			options: null,
		};
		expect(document.nodeList[0].rule).toStrictEqual(resultA);
		expect(document.nodeList[1].rule).not.toStrictEqual(resultA);
		expect(document.nodeList[2].rule).toStrictEqual(resultA);

		document.setRule(ruleB);
		const resultB = {
			disabled: false,
			reason: '456',
			severity: 'info',
			value: 'bar',
			options: null,
		};
		expect(document.nodeList[0].rule).toStrictEqual(resultB);
		expect(document.nodeList[1].rule).toStrictEqual(resultB);
		expect(document.nodeList[2].rule).toStrictEqual(resultB);

		document.setRule(ruleC);
		const resultC = {
			disabled: false,
			reason: undefined,
			severity: 'error',
			value: 'buz',
			options: null,
		};
		expect(document.nodeList[0].rule).toStrictEqual(resultC);
		expect(document.nodeList[1].rule).not.toStrictEqual(resultC);
		expect(document.nodeList[2].rule).toStrictEqual(resultC);

		document.setRule(ruleD);
		const resultD = {
			disabled: true,
			reason: undefined,
			severity: 'error',
			value: 'fuz',
			options: null,
		};
		expect(document.nodeList[0].rule).toStrictEqual(resultD);
		expect(document.nodeList[1].rule).not.toStrictEqual(resultC);
		expect(document.nodeList[2].rule).toStrictEqual(resultD);

		document.setRule(ruleE);
		const resultE = {
			disabled: true,
			reason: undefined,
			severity: 'error',
			value: 'piyo',
			options: null,
		};
		expect(document.nodeList[0].rule).toStrictEqual(resultE);
		expect(document.nodeList[1].rule).not.toStrictEqual(resultE);
		expect(document.nodeList[2].rule).toStrictEqual(resultE);
	});

	test('reasonOnly setting', () => {
		const document = createTestDocument('<div></div>', {
			config: {
				rules: {
					ruleA: {
						reason: '123',
						reasonOnly: true,
					},
					ruleB: {
						reason: '456',
					},
				},
			},
		});
		const ruleA = createRule({
			name: 'ruleA',
			defaultValue: 'foo',
			defaultOptions: null,
			verify() {
				throw new Error();
			},
		});
		document.setRule(ruleA);
		expect(document.nodeList[0].rule).toStrictEqual({
			disabled: false,
			severity: 'error',
			value: 'foo',
			options: null,
			reason: '123',
			reasonOnly: true,
		});

		const ruleB = createRule({
			name: 'ruleB',
			defaultValue: 'bar',
			defaultOptions: null,
			verify() {
				throw new Error();
			},
		});
		document.setRule(ruleB);
		expect(document.nodeList[0].rule).toStrictEqual({
			disabled: false,
			severity: 'error',
			value: 'bar',
			options: null,
			reason: '456',
		});
	});

	test('regexSelector + pug', async () => {
		const document = createTestDocument(
			`section.Card
	.Card__inner1
		.Card__inner2
			if true
				.Card__inner3`,
			{
				config: {
					rules: {
						ruleA: 'global',
					},
					childNodeRules: [
						{
							regexSelector: {
								attrName: 'class',
								attrValue: '/^(?<BlockName>[A-Z][a-z0-9]+)$/',
							},
							inheritance: true,
							rules: {
								ruleA: '{{ BlockName }}',
							},
						},
					],
				},
				parser: await import('@markuplint/pug-parser'),
			},
		);
		const ruleA = createRule({
			name: 'ruleA',
			defaultValue: 'foo',
			defaultOptions: null,
			verify() {
				throw new Error();
			},
		});
		document.setRule(ruleA);
		expect(document.nodeList[0].rule).toStrictEqual({
			disabled: false,
			reason: undefined,
			severity: 'error',
			value: 'global',
			options: null,
		});
		expect(document.nodeList[1].rule).toStrictEqual({
			disabled: false,
			reason: undefined,
			severity: 'error',
			value: 'Card',
			options: null,
		});
		expect(document.nodeList[2].rule).toStrictEqual({
			disabled: false,
			reason: undefined,
			severity: 'error',
			value: 'Card',
			options: null,
		});
		expect(document.nodeList[4].rule).toStrictEqual({
			disabled: false,
			reason: undefined,
			severity: 'error',
			value: 'Card',
			options: null,
		});
	});

	test('regexSelector + jsx', async () => {
		const document = createTestDocument(
			`<section className="Card">
	<div className="Card__inner1">
		<div className="Card__inner2">
			{() => (<div className="Card__inner3" />)}
		</div>
	</div>
</section>`,
			{
				config: {
					rules: {
						ruleA: 'global',
					},
					childNodeRules: [
						{
							regexSelector: {
								attrName: 'class',
								attrValue: '/^(?<BlockName>[A-Z][a-z0-9]+)$/',
							},
							inheritance: true,
							rules: {
								ruleA: '{{ BlockName }}',
							},
						},
					],
				},
				parser: await import('@markuplint/jsx-parser'),
				specs: { ...specs, acceptedAttrNames: 'idl' },
			},
		);
		const ruleA = createRule({
			name: 'ruleA',
			defaultValue: 'foo',
			defaultOptions: null,
			verify() {
				throw new Error();
			},
		});
		document.setRule(ruleA);
		expect(document.nodeList[0].rule).toStrictEqual({
			disabled: false,
			reason: undefined,
			severity: 'error',
			value: 'global',
			options: null,
		});
		expect(document.nodeList[2].rule).toStrictEqual({
			disabled: false,
			reason: undefined,
			severity: 'error',
			value: 'Card',
			options: null,
		});
		expect(document.nodeList[4].rule).toStrictEqual({
			disabled: false,
			reason: undefined,
			severity: 'error',
			value: 'Card',
			options: null,
		});
		expect(document.nodeList[7].rule).toStrictEqual({
			disabled: false,
			reason: undefined,
			severity: 'error',
			value: 'Card',
			options: null,
		});
	});

	test('Rule Mapping', async () => {
		const config = {
			rules: {
				ruleA: 'global',
			},
			childNodeRules: [
				{
					regexSelector: {
						nodeName: '/^x-(?<name>[a-c])/',
					},
					inheritance: true,
					rules: {
						ruleA: '{{ name }}',
					},
				},
			],
		};

		const html = createTestDocument('<x-a><x-b><x-c></x-c></x-b></x-a>', {
			config,
		});
		const htmlRules = html.nodeList.map(node => node.nodeName.toLowerCase() + ':' + node.rules['ruleA']);
		expect(htmlRules).toStrictEqual(['x-a:global', 'x-b:a', 'x-c:b']);

		const pug = createTestDocument('x-a: x-b: x-c', {
			config,
			parser: await import('@markuplint/pug-parser'),
		});
		const pugRules = pug.nodeList.map(node => node.nodeName.toLowerCase() + ':' + node.rules['ruleA']);
		expect(pugRules).toStrictEqual(['x-a:global', 'x-b:a', 'x-c:b']);
	});
});

describe('Accessibility', () => {
	test('props', () => {
		const doc = createTestDocument('<button>This is button</button>', { specs });
		const el = doc.querySelector('button');
		const a11y = doc.getAccessibilityProp(el);

		expect(a11y.role).toBe('button');
		expect(a11y.name).toBe('This is button');
	});

	test('aria-valuenow of a separator is required, and listed by its default, only when the separator is focusable (ARIA 1.3)', () => {
		const doc = createTestDocument('<div role="separator"></div><div role="separator" tabindex="0"></div>', {
			specs,
		});
		const staticOne = doc.querySelector('div:not([tabindex])');
		const focusableOne = doc.querySelector('div[tabindex]');
		expect(doc.getAccessibilityProp(staticOne, '1.3').props?.valuenow).toBeUndefined();
		expect(doc.getAccessibilityProp(focusableOne, '1.3').props?.valuenow).toStrictEqual({
			value: null,
			required: true,
			from: 'default',
		});
	});

	test('a focusable separator lists neither aria-valuemin nor aria-valuemax, which are not required (ARIA 1.1)', () => {
		const doc = createTestDocument('<div role="separator" tabindex="0"></div>', { specs });
		const props = doc.getAccessibilityProp(doc.querySelector('div'), '1.1').props;
		expect(props?.valuenow).toStrictEqual({ value: '50', required: true, from: 'default' });
		expect(props?.valuemin).toBeUndefined();
		expect(props?.valuemax).toBeUndefined();
	});

	test('a separator that is not focusable lists none of the value properties (ARIA 1.1)', () => {
		const doc = createTestDocument('<div role="separator"></div>', { specs });
		const props = doc.getAccessibilityProp(doc.querySelector('div'), '1.1').props;
		expect(props?.valuenow).toBeUndefined();
		expect(props?.valuemin).toBeUndefined();
		expect(props?.valuemax).toBeUndefined();
	});

	test('a required property that the implicit role of the element satisfies is marked so', () => {
		const doc = createTestDocument('<hr tabindex="0">', { specs });
		expect(doc.getAccessibilityProp(doc.querySelector('hr'), '1.3').props?.valuenow).toStrictEqual({
			value: null,
			required: true,
			from: 'default',
			satisfiedByElement: true,
		});
	});

	test('a checkbox with defaultindeterminate (a proposal, #5008) is mixed', () => {
		const doc = createTestDocument('<input type="checkbox" defaultindeterminate checked>', { specs });
		expect(doc.getAccessibilityProp(doc.querySelector('input'), '1.3').props?.checked).toStrictEqual({
			value: 'mixed',
			required: true,
			from: 'html-attr',
			satisfiedByElement: true,
		});
	});

	test('a checkbox gives a required aria-checked with or without its checked attribute', () => {
		const doc = createTestDocument(
			'<input type="checkbox" role="switch" checked><input type="checkbox" role="switch">',
			{ specs },
		);
		expect(doc.getAccessibilityProp(doc.querySelector('input[checked]'), '1.3').props?.checked).toStrictEqual({
			value: 'true',
			required: true,
			from: 'html-attr',
			satisfiedByElement: true,
		});
		expect(doc.getAccessibilityProp(doc.querySelector('input:not([checked])'), '1.3').props?.checked).toStrictEqual(
			{
				value: 'false',
				required: true,
				from: 'html-attr',
				satisfiedByElement: true,
			},
		);
	});

	test('a required state that a native attribute gives in its place is marked so only when the attribute is there', () => {
		const doc = createTestDocument(
			'<button role="combobox" popovertarget="p">a</button><button role="combobox">b</button>',
			{ specs },
		);
		const expanded = (selector: string) =>
			doc.getAccessibilityProp(doc.querySelector(selector), '1.2').props?.expanded?.satisfiedByElement;
		expect(expanded('button[popovertarget]')).toBe(true);
		expect(expanded('button:not([popovertarget])')).toBeUndefined();
	});

	test('a name of U+00A0 only is a name, and of ASCII white space only is not', () => {
		const named = createTestDocument('<button>\u00A0</button>', { specs });
		expect(named.getAccessibilityProp(named.querySelector('button')).name).toBe('\u00A0');

		const unnamed = createTestDocument('<button> \t\n</button>', { specs });
		expect(unnamed.getAccessibilityProp(unnamed.querySelector('button')).name).toBe('');
	});

	test('has <slot>', () => {
		const doc = createTestDocument('<button><slot></slot></button>', { specs });
		const el = doc.querySelector('button');
		const a11y = doc.getAccessibilityProp(el);

		expect(a11y.role).toBe('button');
		expect(a11y.name.unknown).toBe(true);
	});

	test('a slot of a shadow root whose assignment is known is not unknown: the name is what is assigned', () => {
		const doc = createTestDocument(
			'<div role="button"><template shadowrootmode="open"><slot></slot></template>Save</div>',
			{ specs },
		);
		const a11y = doc.getAccessibilityProp(doc.querySelector('div'));

		expect(a11y.role).toBe('button');
		expect(a11y.name).toBe('Save');
	});

	test('a slot of a shadow root that has nothing assigned is known to have no name', () => {
		const doc = createTestDocument(
			'<div role="button"><template shadowrootmode="open"><slot></slot></template></div>',
			{
				specs,
			},
		);
		const a11y = doc.getAccessibilityProp(doc.querySelector('div'));

		expect(a11y.name).toBe('');
	});

	test('a slot of a shadow root whose assignment is not known has an unknown name', () => {
		const doc = createTestDocument(
			'<div role="button"><template shadowrootmode="open" shadowrootslotassignment="manual"><slot></slot></template></div>',
			{ specs },
		);
		const a11y = doc.getAccessibilityProp(doc.querySelector('div'));

		expect(a11y.name.unknown).toBe(true);
	});
});

describe('the `as` attribute pretending', () => {
	test('Native element', () => {
		const dom = createTestDocument('<span as="div"></span>');
		expect(dom.nodeList[0].nodeName).toBe('SPAN');
	});

	test('Custom element', () => {
		const dom = createTestDocument('<x-div as="div"></x-div>');
		expect(dom.nodeList[0].nodeName).toBe('DIV');
	});

	test('Authored element', async () => {
		const dom = createTestDocument('<XDiv as="div"></XDiv>', { parser: await import('@markuplint/jsx-parser') });
		expect(dom.nodeList[0].nodeName).toBe('DIV');
	});

	test('Authored element (No parser)', () => {
		const dom = createTestDocument('<Custom as="div"></Custom>');
		expect(dom.nodeList[0].nodeName).toBe('CUSTOM');
	});
});

describe('Conditional Child Nodes', () => {
	function debugConditionalChildNodesTree(node) {
		return node?.conditionalChildNodes().map(c =>
			c.map(n => {
				// `MLParentNode`
				const c = n.conditionalChildNodes?.().flatMap(c => [...c].map(n => n.raw));
				// Other
				if (c[0]) {
					return [n.raw, c];
				}
				return n.raw;
			}),
		);
	}

	test('if', async () => {
		const dom = createTestDocument(
			`
<ul>
	{#if cond === valueA}
		<li class="1"></li>
	{/if}
</ul>
`.replaceAll(/\t|\n/g, ''),
			{ parser: await import('@markuplint/svelte-parser') },
		);

		expect(debugConditionalChildNodesTree(dom.nodeList[0])).toEqual([
			[
				// if
				'<li class="1">',
			],
			[
				// default (else)
			],
		]);
	});

	test('if, if:elseif', async () => {
		const dom = createTestDocument(
			`
<ul>
	<li class="1"></li>
	{#if cond === valueA}
		<li class="2"></li>
	{:else if cond === valueB}
		<li class="3"></li>
	{/if}
	<li class="4"></li>
</ul>
`.replaceAll(/\t|\n/g, ''),
			{ parser: await import('@markuplint/svelte-parser') },
		);

		expect(debugConditionalChildNodesTree(dom.nodeList[0])).toEqual([
			[
				// if
				'<li class="1">',
				'<li class="2">',
				'<li class="4">',
			],
			[
				// else if
				'<li class="1">',
				'<li class="3">',
				'<li class="4">',
			],
			[
				// default (else)
				'<li class="1">',
				'<li class="4">',
			],
		]);
	});

	test('Nested: if', async () => {
		const dom = createTestDocument(
			`
<ul>
	<li class="1"></li>
	{#if cond1 === valueA}
		<li class="2">
			{#if cond2 === valueB}
				<span class="3"></span>
			{/if}
		</li>
	{/if}
	<li class="4"></li>
</ul>
`.replaceAll(/\t|\n/g, ''),
			{ parser: await import('@markuplint/svelte-parser') },
		);

		expect(debugConditionalChildNodesTree(dom.nodeList[0])).toEqual([
			[
				// if -> if
				'<li class="1">',
				['<li class="2">', ['<span class="3">']],
				'<li class="4">',
			],
			[
				// default (else)
				'<li class="1">',
				'<li class="4">',
			],
		]);
	});

	test('Nested: if (2)', async () => {
		const dom = createTestDocument(
			`
<ul>
	<li class="1"></li>
	{#if cond1 === valueA}
		{#if cond2 === valueB}
			<li class="2"></li>
		{/if}
	{/if}
	<li class="3"></li>
</ul>
`.replaceAll(/\t|\n/g, ''),
			{ parser: await import('@markuplint/svelte-parser') },
		);

		expect(debugConditionalChildNodesTree(dom.nodeList[0])).toEqual([
			[
				// if -> if
				'<li class="1">',
				'<li class="2">',
				'<li class="3">',
			],
			[
				// default (else)
				'<li class="1">',
				'<li class="3">',
			],
		]);
	});

	test('Nested: if (3)', async () => {
		const dom = createTestDocument(
			`
<ul>
	<li class="1"></li>
	{#if cond1 === valueA}
		{#if cond2 === valueB}
			<li class="2"></li>
		{:else if cond3 === valueB}
			<li class="3"></li>
		{/if}
	{/if}
	<li class="4"></li>
</ul>
`.replaceAll(/\t|\n/g, ''),
			{ parser: await import('@markuplint/svelte-parser') },
		);

		expect(debugConditionalChildNodesTree(dom.nodeList[0])).toEqual([
			[
				// if -> if
				'<li class="1">',
				'<li class="2">',
				'<li class="4">',
			],
			[
				// if -> default (else)
				'<li class="1">',
				'<li class="3">',
				'<li class="4">',
			],
			[
				// default (else)
				'<li class="1">',
				'<li class="4">',
			],
		]);
	});

	test('await', async () => {
		const dom = createTestDocument(
			`
<ul>
	<li class="1"></li>
	{#await promise}
		<li class="2">Wait</li>
	{:then data}
		<li class="3">{data}</li>
	{:catch error}
		<li class="4">{error.message}</li>
	{/await}
	<li class="5"></li>
</ul>
`.replaceAll(/\t|\n/g, ''),
			{ parser: await import('@markuplint/svelte-parser') },
		);

		expect(debugConditionalChildNodesTree(dom.nodeList[0])).toEqual([
			[
				// await
				'<li class="1">',
				['<li class="2">', ['Wait']],
				'<li class="5">',
			],
			[
				// then
				'<li class="1">',
				'<li class="3">',
				'<li class="5">',
			],
			[
				// error
				'<li class="1">',
				'<li class="4">',
				'<li class="5">',
			],
		]);
	});
});

describe('ChildNode with blockBehavior', () => {
	test('each', async () => {
		const dom = createTestDocument(
			`
<dl>
  {#each collection.items as item}
    <dt>{item.name}</dt>
  {/each}
</dl>
`.replaceAll(/\t|\n/g, ''),
			{ parser: await import('@markuplint/svelte-parser') },
		);

		expect(dom.nodeList[0]?.nodeName).toEqual('DL');
		expect(dom.nodeList[0]?.children[0]?.nodeName).toEqual('DT');
	});

	test('a conditional block stays in childNodes', async () => {
		const dom = createTestDocument('<ul><li class="a"></li>{#if x}<li class="b"></li>{/if}</ul>', {
			parser: await import('@markuplint/svelte-parser'),
		});

		const ul = dom.nodeList[0];
		expect(ul?.nodeName).toEqual('UL');
		expect(ul?.childElementCount).toBe(1);
		expect(ul?.children[0]?.raw).toBe('<li class="a">');
		expect([...ul.childNodes].map(node => node.nodeName)).toEqual(['LI', '#ml-block']);
		const block = ul?.childNodes[1];
		expect(block?.is(block.MARKUPLINT_PREPROCESSOR_BLOCK) && block.blockBehavior?.type).toBe('if');
		expect([...block.childNodes].map(node => node.raw)).toEqual(['<li class="b">']);
		expect(block.childNodes[0]?.parentNode?.nodeName).toBe('UL');
	});

	test('an element inside a Pug conditional keeps the element that contains the block as its parent', async () => {
		const dom = createTestDocument(
			`div
  if foo
    span
`,
			{ parser: await import('@markuplint/pug-parser') },
		);
		const span = dom.querySelector('span');
		expect(span?.parentNode?.nodeName).toBe('DIV');
	});

	test('the parents of a JSX fragment, of an element in it, and of an element in an expression', async () => {
		const dom = createTestDocument('<><div>{items.map(item => <span />)}</div></>', {
			parser: await import('@markuplint/jsx-parser'),
		});
		const fragment = dom.nodeList[0];
		const div = dom.querySelector('div');
		const span = dom.querySelector('span');
		expect(fragment?.nodeName).toBe('#JSX-FRAGMENT');
		expect(fragment?.parentNode).toBeNull();
		expect(div?.parentNode).toBe(fragment);
		expect(fragment?.syntacticalParentNode?.nodeName).toBe('#document');
		expect(div?.syntacticalParentNode).toBe(fragment);
		expect(span?.syntacticalParentNode?.nodeName).toBe('#ml-block');
		expect(span?.parentNode?.nodeName).toBe('DIV');
	});
});

describe('Issues', () => {
	test('#607', async () => {
		const dom = createTestDocument('<% %><div></div>', {
			config: {
				nodeRules: [{ selector: '* ~ div', rules: {} }],
			},
			parser: await import('@markuplint/ejs-parser'),
		});
		expect(dom.nodeList[0].nodeName).toBe('#ml-block');
	});

	test('#641', async () => {
		const dom = createTestDocument('<p>{array.map(_ => <>A</>)}</p>', {
			parser: await import('@markuplint/jsx-parser'),
		});
		expect(dom.nodeList[0].raw).toBe('<p>');
		expect(dom.nodeList[1].raw).toBe('{array.map(_ => <>A</>)}');
		expect(dom.nodeList[2].raw).toBe('<>');
		expect(dom.nodeList[3].raw).toBe('A');
		expect(dom.nodeList[4]).toBeUndefined();
		expect(dom.nodeList[0].childNodes[0].raw).toBe('A');
		const elements = dom.querySelectorAll('*');
		expect(elements.length).toBe(1);
	});

	test('#698', async () => {
		const dom = createTestDocument(
			`<ul>
	{#if cond === valueA}
		<li>A</li>
	{:else if cond === valueB}
		<li>B</li>
	{/if}
</ul>`,
			{ parser: await import('@markuplint/svelte-parser') },
		);

		// 💡 This calling is a test that checks it
		// doesn't throw an error when it referrers a DOM object.
		dom.querySelectorAll('*');

		const map = dom.debugMap();
		expect(map).toStrictEqual([
			'[1:1]>[1:5](0,4)UL: <ul>',
			'  namespaceURI: true',
			'  elementType: html',
			'  isInFragmentDocument: true',
			'  isForeignElement: false',
			'[1:5]>[2:2](4,6)#text: ⏎→',
			'[2:2]>[2:23](6,27)#ml-block (if): {#if␣cond␣===␣valueA}',
			'[2:23]>[3:3](27,30)#text: ⏎→→',
			'[3:3]>[3:7](30,34)LI: <li>',
			'  namespaceURI: true',
			'  elementType: html',
			'  isInFragmentDocument: true',
			'  isForeignElement: false',
			'[3:7]>[3:8](34,35)#text: A',
			'[3:13]>[4:2](40,42)#text: ⏎→',
			'[4:2]>[4:28](42,68)#ml-block (if:elseif): {:else␣if␣cond␣===␣valueB}',
			'[4:28]>[5:3](68,71)#text: ⏎→→',
			'[5:3]>[5:7](71,75)LI: <li>',
			'  namespaceURI: true',
			'  elementType: html',
			'  isInFragmentDocument: true',
			'  isForeignElement: false',
			'[5:7]>[5:8](75,76)#text: B',
			'[5:13]>[6:2](81,83)#text: ⏎→',
			'[6:2]>[6:7](83,88)#ml-block (end): {/if}',
			'[6:7]>[7:1](88,89)#text: ⏎',
		]);
	});

	test('#1147', async () => {
		const dom = createTestDocument(
			`
				<body>
					<label for="cheese">Do you like cheese?</label>
					<input type="checkbox" id="cheese">
					<% pp "anything" %>
				</body>
			`,
			{ parser: await import('@markuplint/erb-parser') },
		);

		const map = dom.debugMap();
		expect(map).toStrictEqual([
			'[1:1]>[2:5](0,5)#text: ⏎→→→→',
			'[2:5]>[2:11](5,11)BODY: <body>',
			'  namespaceURI: true',
			'  elementType: html',
			'  isInFragmentDocument: true',
			'  isForeignElement: false',
			'[2:11]>[3:6](11,17)#text: ⏎→→→→→',
			'[3:6]>[3:26](17,37)LABEL: <label␣for="cheese">',
			'  namespaceURI: true',
			'  elementType: html',
			'  isInFragmentDocument: true',
			'  isForeignElement: false',
			'  [3:13]>[3:25](24,36)for: for="cheese"',
			'    [3:12]>[3:13](23,24)bN: ␣',
			'    [3:13]>[3:16](24,27)name: for',
			'    [3:16]>[3:16](27,27)bE: ',
			'    [3:16]>[3:17](27,28)equal: =',
			'    [3:17]>[3:17](28,28)aE: ',
			'    [3:17]>[3:18](28,29)sQ: "',
			'    [3:18]>[3:24](29,35)value: cheese',
			'    [3:24]>[3:25](35,36)eQ: "',
			'    isDirective: false',
			'    isExpressionValue: false',
			'    isDynamicValue: false',
			'    isAbsent: false',
			'[3:26]>[3:45](37,56)#text: Do␣you␣like␣cheese?',
			'[3:53]>[4:6](64,70)#text: ⏎→→→→→',
			'[4:6]>[4:41](70,105)INPUT: <input␣type="checkbox"␣id="cheese">',
			'  namespaceURI: true',
			'  elementType: html',
			'  isInFragmentDocument: true',
			'  isForeignElement: false',
			'  [4:13]>[4:28](77,92)type: type="checkbox"',
			'    [4:12]>[4:13](76,77)bN: ␣',
			'    [4:13]>[4:17](77,81)name: type',
			'    [4:17]>[4:17](81,81)bE: ',
			'    [4:17]>[4:18](81,82)equal: =',
			'    [4:18]>[4:18](82,82)aE: ',
			'    [4:18]>[4:19](82,83)sQ: "',
			'    [4:19]>[4:27](83,91)value: checkbox',
			'    [4:27]>[4:28](91,92)eQ: "',
			'    isDirective: false',
			'    isExpressionValue: false',
			'    isDynamicValue: false',
			'    isAbsent: false',
			'  [4:29]>[4:40](93,104)id: id="cheese"',
			'    [4:28]>[4:29](92,93)bN: ␣',
			'    [4:29]>[4:31](93,95)name: id',
			'    [4:31]>[4:31](95,95)bE: ',
			'    [4:31]>[4:32](95,96)equal: =',
			'    [4:32]>[4:32](96,96)aE: ',
			'    [4:32]>[4:33](96,97)sQ: "',
			'    [4:33]>[4:39](97,103)value: cheese',
			'    [4:39]>[4:40](103,104)eQ: "',
			'    isDirective: false',
			'    isExpressionValue: false',
			'    isDynamicValue: false',
			'    isAbsent: false',
			'[4:41]>[5:6](105,111)#text: ⏎→→→→→',
			'[5:6]>[5:25](111,130)#ml-block: <%␣pp␣"anything"␣%>',
			'[5:25]>[6:5](130,135)#text: ⏎→→→→',
			'[6:12]>[7:4](142,146)#text: ⏎→→→',
		]);
	});

	test('#1286', async () => {
		const dom = createTestDocument(
			`{#each list as item, i (\`\${i}-\${i}\`)}
	<div>{item}</div>
{/each}`,
			{ parser: await import('@markuplint/svelte-parser') },
		);
		const map = dom.debugMap();
		expect(map).toEqual([
			'[1:1]>[1:38](0,37)#ml-block (each): {#each␣list␣as␣item,␣i␣(`${i}-${i}`)}',
			'[1:38]>[2:2](37,39)#text: ⏎→',
			'[2:2]>[2:7](39,44)DIV: <div>',
			'  namespaceURI: true',
			'  elementType: html',
			'  isInFragmentDocument: true',
			'  isForeignElement: false',
			'[2:7]>[2:13](44,50)#ml-block: {item}',
			'[2:19]>[3:1](56,57)#text: ⏎',
			'[3:1]>[3:8](57,64)#ml-block (end): {/each}',
		]);
	});

	test('#1042', () => {
		const contents = [
			`---
key: value
---
<!doctype html>
<html lang="en">
	<head>
		<meta charset="utf-8">
		<title>title</title>
	</head>
	<body>
		<div id="app"></div>
	</body>
</html>`,
			'<div attr attr2=\'value2\' attr3="value3">foo</div>',
			'      <div   attr    attr2=\'value2\' attr3  =   "value3">\r\nfoo\n\n\n\n\n\n\n</div>',
		];
		const ignoreFrontMatter = {
			config: {
				parserOptions: {
					ignoreFrontMatter: true,
				},
			},
		};
		expect(createTestDocument(contents[0]).toString()).toBe(contents[0]);
		expect(createTestDocument(contents[0], ignoreFrontMatter).toString()).toBe(contents[0]);
		expect(createTestDocument(contents[1]).toString()).toBe(contents[1]);
		expect(createTestDocument(contents[2]).toString()).toBe(contents[2]);
	});

	test('#3823 — Astro <script> with non-src attributes is parseable end-to-end', async () => {
		// Reproduces https://github.com/markuplint/markuplint/issues/3823: in
		// previous versions the Astro compiler's `is:inline` Hint reached
		// markuplint as a fatal `parse-error`. The fix lives in
		// `@markuplint/astro-parser`; this test pins the contract at the
		// document-creation boundary so a regression in the parser package is
		// caught at the integration seam, not just in the parser unit tests.
		const parser = await import('@markuplint/astro-parser');
		const cases = [
			'<script define:vars={{ foo: 1 }}>console.log(foo);</script>',
			'<script type="module">console.log("hello");</script>',
			'<script data-widget="example">console.log("hello");</script>',
			'<script defer>console.log("hello");</script>',
		];
		for (const code of cases) {
			const doc = createTestDocument(code, { parser });
			expect(doc.querySelector('script')).not.toBeNull();
		}
	});
});
