import { describe, test, expect } from 'vitest';

import { HtmlParser } from '@markuplint/html-parser';
import spec from '@markuplint/html-spec';
import type { MLMLSpec } from '@markuplint/ml-spec';
import type { Token } from '@markuplint/parser-utils';

import { createTestElement } from '../../test/index.js';

function createSpecWithPatterns(directivePatterns: MLMLSpec['directivePatterns']): MLMLSpec {
	return {
		...spec,
		directivePatterns: [...(directivePatterns ?? [])],
	};
}

describe('directivePatterns fallback resolution', () => {
	test('plain HTML attr with no patterns', () => {
		const el = createTestElement('<div class="foo"></div>');
		const attr = el.attributes.find(a => a.nameNode?.raw === 'class');
		expect(attr).toBeDefined();
		expect(attr!.name).toBe('class');
		expect(attr!.isDirective).toBeUndefined();
		expect(attr!.isDynamicValue).toBeUndefined();
	});

	test('directive pattern matches', () => {
		const specs = createSpecWithPatterns([{ pattern: '^x-(?:data|show)$', isDirective: true }]);
		const el = createTestElement('<div x-data="{}"></div>', { specs });
		const attr = el.attributes.find(a => a.nameNode?.raw === 'x-data');
		expect(attr).toBeDefined();
		expect(attr!.name).toBe('x-data');
		expect(attr!.isDirective).toBe(true);
	});

	test('potentialName via capture group', () => {
		const specs = createSpecWithPatterns([
			{
				pattern: '^(?:x-bind:|:)([^.]+)$',
				potentialName: '$1',
				isDynamicValue: true,
				valueType: 'code',
			},
		]);
		const el = createTestElement('<div x-bind:href="url"></div>', { specs });
		const attr = el.attributes.find(a => a.nameNode?.raw === 'x-bind:href');
		expect(attr).toBeDefined();
		expect(attr!.name).toBe('href');
		expect(attr!.isDynamicValue).toBe(true);
		expect(attr!.valueType).toBe('code');
	});

	test('shorthand syntax @event to onevent', () => {
		const specs = createSpecWithPatterns([
			{
				pattern: '^@(.+)$',
				potentialName: 'on$1',
				isDirective: true,
				isDynamicValue: true,
			},
		]);
		const el = createTestElement('<div @click="handler"></div>', { specs });
		const attr = el.attributes.find(a => a.nameNode?.raw === '@click');
		expect(attr).toBeDefined();
		expect(attr!.name).toBe('onclick');
	});

	test('isDuplicatable conditional array - matching name', () => {
		const specs = createSpecWithPatterns([
			{
				pattern: '^:(.+)$',
				potentialName: '$1',
				isDuplicatable: ['class', 'style'],
			},
		]);
		const el = createTestElement('<div :class="cls"></div>', { specs });
		const attr = el.attributes.find(a => a.nameNode?.raw === ':class');
		expect(attr).toBeDefined();
		expect(attr!.name).toBe('class');
		expect(attr!.isDuplicatable).toBe(true);
	});

	test('isDuplicatable conditional array - non-matching name', () => {
		const specs = createSpecWithPatterns([
			{
				pattern: '^:(.+)$',
				potentialName: '$1',
				isDuplicatable: ['class', 'style'],
			},
		]);
		const el = createTestElement('<div :href="url"></div>', { specs });
		const attr = el.attributes.find(a => a.nameNode?.raw === ':href');
		expect(attr).toBeDefined();
		expect(attr!.name).toBe('href');
		expect(attr!.isDuplicatable).toBeFalsy();
	});

	test('no match falls through to defaults', () => {
		const specs = createSpecWithPatterns([{ pattern: '^x-(?:data|show)$', isDirective: true }]);
		const el = createTestElement('<div class="foo"></div>', { specs });
		const attr = el.attributes.find(a => a.nameNode?.raw === 'class');
		expect(attr).toBeDefined();
		expect(attr!.name).toBe('class');
		expect(attr!.isDirective).toBeUndefined();
		expect(attr!.isDynamicValue).toBeUndefined();
	});
});

describe('parser-set potentialName takes precedence', () => {
	test('regular attrs without potentialName from parser use spec fallback', () => {
		const specs = createSpecWithPatterns([
			{
				pattern: '^:(.+)$',
				potentialName: '$1',
				isDynamicValue: true,
			},
		]);
		const el = createTestElement('<div :href="url"></div>', { specs });
		const attr = el.attributes.find(a => a.nameNode?.raw === ':href');
		expect(attr).toBeDefined();
		expect(attr!.name).toBe('href');
		expect(attr!.isDynamicValue).toBe(true);
	});

	test('unmatched attr retains raw name when no parser potentialName', () => {
		const specs = createSpecWithPatterns([{ pattern: '^v-(.+)$', isDirective: true }]);
		const el = createTestElement('<div data-foo="bar"></div>', { specs });
		const attr = el.attributes.find(a => a.nameNode?.raw === 'data-foo');
		expect(attr).toBeDefined();
		expect(attr!.name).toBe('data-foo');
		expect(attr!.isDirective).toBeUndefined();
	});
});

describe('a name that the language only writes in another way', () => {
	/** Reads `'a'` as `a`, as a parser does that sets `isValueOfPotentialName`. */
	class QuotedNameParser extends HtmlParser {
		get booleanish() {
			return true;
		}

		visitAttr(token: Token) {
			const attr = super.visitAttr(token);
			if (attr.type === 'attr' && /^'.+'$/.test(attr.name.raw)) {
				this.updateAttr(attr, { potentialName: attr.name.raw.slice(1, -1), isValueOfPotentialName: true });
			}
			return attr;
		}
	}
	const parser = new QuotedNameParser();
	const attrOf = (code: string) =>
		createTestElement(code, { parser, specs: { ...spec, acceptedAttrNames: 'idl' } }).attributes[0]!;

	test.each([
		['tabindex', 'tabindex', 'tabIndex'],
		['tabIndex', 'tabindex', undefined],
		['xlink:href', 'xlink:href', 'xlinkHref'],
		['className', 'class', undefined],
		['data-a', 'data-a', undefined],
	])('%s is resolved as written', (written, name, candidate) => {
		for (const nameNode of [`'${written}'`, written]) {
			const attr = attrOf(`<div ${nameNode}="0"></div>`);
			expect(attr.nameNode?.raw).toBe(nameNode);
			expect(attr.name).toBe(name);
			expect(attr.candidate).toBe(candidate);
		}
	});

	test.each([
		["div('className'='b')", 'div(className="b")', 'class', undefined],
		["label('htmlFor'='b')", 'label(htmlFor="b")', 'for', undefined],
		["div('tabindex'='0')", 'div(tabindex="0")', 'tabindex', 'tabIndex'],
	])('%s of Pug is resolved as %s', async (quoted, plain, name, candidate) => {
		const options = {
			parser: await import('@markuplint/pug-parser'),
			specs: { ...spec, acceptedAttrNames: 'idl' as const },
		};
		for (const code of [quoted, plain]) {
			const attr = createTestElement(code, options).attributes[0]!;
			expect(attr.name).toBe(name);
			expect(attr.candidate).toBe(candidate);
		}
	});

	test('the character references of the value are decoded', () => {
		expect(attrOf('<div \'title\'="&#97;"></div>').value).toBe('a');
	});

	test.each(["'aria-hidden'", 'aria-hidden'])('%s without a value is true where the language says so', name => {
		const attr = attrOf(`<div ${name}></div>`);
		expect(attr.value).toBe('true');
		expect(attr.isDynamicValue).toBeUndefined();
	});
});

describe('valueType from pattern', () => {
	test('pattern with valueType boolean', () => {
		const specs = createSpecWithPatterns([
			{
				pattern: '^x-show$',
				isDirective: true,
				valueType: 'boolean',
			},
		]);
		const el = createTestElement('<div x-show="true"></div>', { specs });
		const attr = el.attributes.find(a => a.nameNode?.raw === 'x-show');
		expect(attr).toBeDefined();
		expect(attr!.valueType).toBe('boolean');
	});

	test('pattern with valueType code', () => {
		const specs = createSpecWithPatterns([
			{
				pattern: '^:(.+)$',
				potentialName: '$1',
				isDynamicValue: true,
				valueType: 'code',
			},
		]);
		const el = createTestElement('<div :href="url"></div>', { specs });
		const attr = el.attributes.find(a => a.nameNode?.raw === ':href');
		expect(attr).toBeDefined();
		expect(attr!.valueType).toBe('code');
	});

	test('pattern without valueType keeps default', () => {
		const specs = createSpecWithPatterns([
			{
				pattern: '^x-data$',
				isDirective: true,
			},
		]);
		const el = createTestElement('<div x-data="{}"></div>', { specs });
		const attr = el.attributes.find(a => a.nameNode?.raw === 'x-data');
		expect(attr).toBeDefined();
		expect(attr!.valueType).toBe('string');
	});
});

describe('multiple attributes on same element', () => {
	test('each attribute resolves independently', () => {
		const specs = createSpecWithPatterns([
			{ pattern: '^x-data$', isDirective: true },
			{ pattern: '^x-show$', isDirective: true, isDynamicValue: true },
		]);
		const el = createTestElement('<div x-data="{}" x-show="visible" class="foo"></div>', { specs });

		const xData = el.attributes.find(a => a.nameNode?.raw === 'x-data');
		expect(xData).toBeDefined();
		expect(xData!.name).toBe('x-data');
		expect(xData!.isDirective).toBe(true);

		const xShow = el.attributes.find(a => a.nameNode?.raw === 'x-show');
		expect(xShow).toBeDefined();
		expect(xShow!.name).toBe('x-show');
		expect(xShow!.isDirective).toBe(true);
		expect(xShow!.isDynamicValue).toBe(true);

		const cls = el.attributes.find(a => a.nameNode?.raw === 'class');
		expect(cls).toBeDefined();
		expect(cls!.name).toBe('class');
		expect(cls!.isDirective).toBeUndefined();
		expect(cls!.isDynamicValue).toBeUndefined();
	});

	test('mixed directive and binding patterns', () => {
		const specs = createSpecWithPatterns([
			{
				pattern: '^@(.+)$',
				potentialName: 'on$1',
				isDirective: true,
				isDynamicValue: true,
			},
			{
				pattern: '^:(.+)$',
				potentialName: '$1',
				isDynamicValue: true,
				valueType: 'code',
			},
		]);
		const el = createTestElement('<div @click="handler" :href="url" id="test"></div>', { specs });

		const click = el.attributes.find(a => a.nameNode?.raw === '@click');
		expect(click).toBeDefined();
		expect(click!.name).toBe('onclick');
		expect(click!.isDirective).toBe(true);
		expect(click!.isDynamicValue).toBe(true);

		const href = el.attributes.find(a => a.nameNode?.raw === ':href');
		expect(href).toBeDefined();
		expect(href!.name).toBe('href');
		expect(href!.isDynamicValue).toBe(true);
		expect(href!.valueType).toBe('code');

		const id = el.attributes.find(a => a.nameNode?.raw === 'id');
		expect(id).toBeDefined();
		expect(id!.name).toBe('id');
		expect(id!.isDirective).toBeUndefined();
		expect(id!.isDynamicValue).toBeUndefined();
	});
});

describe('namespaceURI', () => {
	test('an attribute without a prefix on an HTML element has no namespace', () => {
		const el = createTestElement('<div id="a"></div>');
		const attr = el.attributes.find(a => a.name === 'id');
		expect(attr).toBeDefined();
		expect(attr!.namespaceURI).toBeNull();
	});

	test('an attribute without a prefix on an SVG element has no namespace', () => {
		const el = createTestElement('<svg viewBox="0 0 1 1"></svg>');
		const attr = el.attributes.find(a => a.name === 'viewBox');
		expect(attr).toBeDefined();
		expect(attr!.namespaceURI).toBeNull();
	});

	test('an attribute without a prefix on a MathML element has no namespace', () => {
		const el = createTestElement('<math display="block"></math>');
		const attr = el.attributes.find(a => a.name === 'display');
		expect(attr).toBeDefined();
		expect(attr!.namespaceURI).toBeNull();
	});

	test('an attribute with the xlink prefix has the XLink namespace', () => {
		const el = createTestElement('<svg xlink:href="#a"></svg>');
		const attr = el.attributes.find(a => a.name === 'xlink:href');
		expect(attr).toBeDefined();
		expect(attr!.namespaceURI).toBe('http://www.w3.org/1999/xlink');
	});

	test('an attribute with an unknown prefix has no namespace', () => {
		const el = createTestElement('<svg foo:bar="a"></svg>');
		const attr = el.attributes.find(a => a.name === 'foo:bar');
		expect(attr).toBeDefined();
		expect(attr!.namespaceURI).toBeNull();
	});

	test('an attribute renamed by a directive pattern has no namespace', () => {
		const specs = createSpecWithPatterns([{ pattern: '^:(.+)$', potentialName: '$1', isDynamicValue: true }]);
		const el = createTestElement('<svg :width="w"></svg>', { specs });
		const attr = el.attributes.find(a => a.nameNode?.raw === ':width');
		expect(attr).toBeDefined();
		expect(attr!.name).toBe('width');
		expect(attr!.namespaceURI).toBeNull();
	});

	test('a spread attribute has no namespace rather than undefined', async () => {
		const el = createTestElement('<div {...props} />', { parser: await import('@markuplint/jsx-parser') });
		const attr = el.attributes.find(a => a.localName === '#spread');
		expect(attr).toBeDefined();
		expect(attr!.namespaceURI).toBeNull();
	});

	test('a namespaced attribute selector does not match an attribute without a prefix by the element namespace', () => {
		const svg = createTestElement('<svg viewBox="0 0 1 1"></svg>');
		expect(svg.matches('[viewBox]')).toBe(true);
		expect(svg.matches('[|viewBox]')).toBe(true);
		expect(svg.matches('[*|viewBox]')).toBe(true);
		expect(svg.matches('[svg|viewBox]')).toBe(false);

		const math = createTestElement('<math display="block"></math>');
		expect(math.matches('[mml|display]')).toBe(false);

		const div = createTestElement('<div id="a"></div>');
		expect(div.matches('[id]')).toBe(true);
		expect(div.matches('[html|id]')).toBe(false);
	});
});

describe('duplicateKey', () => {
	function keysOf(source: string, directivePatterns: MLMLSpec['directivePatterns']) {
		const el = createTestElement(source, { specs: createSpecWithPatterns(directivePatterns) });
		return Array.from(el.attributes, a => a.duplicateKey);
	}

	test('an attribute that no pattern resolves is keyed by nameKey', () => {
		expect(keysOf('<div class="a" ID="b"></div>', [])).toStrictEqual(['class', 'id']);
	});

	test('an attribute that a pattern resolves to a name of the DOM is keyed by nameKey', () => {
		const patterns = [{ pattern: '^:([^.]+)$', potentialName: '$1' }];
		expect(keysOf('<div :ID="a"></div>', patterns)).toStrictEqual(['id']);
	});

	test('a spread attribute has none', async () => {
		const el = createTestElement('<div {...props} />', { parser: await import('@markuplint/jsx-parser') });
		expect(Array.from(el.attributes, a => a.duplicateKey)).toStrictEqual([null]);
	});

	test('a directive is keyed by the name as written, folded by the HTML parser', () => {
		const patterns = [{ pattern: '^@(.+)$', potentialName: 'on$1', isDirective: true as const }];
		expect(keysOf('<div @Click="a" @click.stop="b"></div>', patterns)).toStrictEqual(['@click', '@click.stop']);
	});

	test('a directive that is duplicatable and declares no key has none', () => {
		const patterns = [{ pattern: '^on:.+$', isDirective: true as const, isDuplicatable: true as const }];
		expect(keysOf('<div on:click="a" on:click="b"></div>', patterns)).toStrictEqual([null, null]);
	});

	test('a name that the pattern lets repeat is keyed by the name as written', () => {
		const patterns = [
			{ pattern: '^:([^.]+)$', potentialName: '$1', isDuplicatable: ['class'] as readonly string[] },
		];
		expect(keysOf('<div :class="a" :id="b"></div>', patterns)).toStrictEqual([':class', 'id']);
	});

	test('a key that the pattern declares is not folded', () => {
		const patterns = [
			{
				pattern: '^(?:v-bind:|:)([^.]+)((?:\\.[^.]+)+)$',
				isDirective: true as const,
				duplicateKey: '$1',
				duplicateKeyModifiers: { group: 2, camelize: ['camel'], prefixes: [{ modifier: 'prop', prefix: '.' }] },
			},
		];
		expect(keysOf('<svg :view-box.camel="a" :ID.prop="b"></svg>', patterns)).toStrictEqual(['viewBox', '.ID']);
	});

	test('a key that is the name of an attribute is folded as the attribute is', () => {
		const patterns = [
			{
				pattern: '^:([^.]+)((?:\\.[^.]+)+)$',
				isDirective: true as const,
				duplicateKey: '$1',
				duplicateKeyModifiers: {
					group: 2,
					camelize: ['camel'],
					prefixes: [{ modifier: 'prop', prefix: '.' }],
					foldedWithoutPrefix: true as const,
				},
			},
		];
		expect(keysOf('<div :Id.foo="a" :ID.prop="b"></div>', patterns)).toStrictEqual(['id', '.ID']);
	});
});
