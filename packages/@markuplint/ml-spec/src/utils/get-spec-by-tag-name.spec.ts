import { specs } from '@markuplint/html-spec';
import { test, expect } from 'vitest';

import { getSpecByTagName } from './get-spec-by-tag-name.js';

const divSpec = {
	conditional: [
		{
			condition: 'dl > div',
			contents: [
				{
					zeroOrMore: ':model(script-supporting)',
				},
				{
					oneOrMore: 'dt',
				},
				{
					zeroOrMore: ['dt', ':model(script-supporting)'],
				},
				{
					oneOrMore: 'dd',
				},
				{
					zeroOrMore: ['dd', ':model(script-supporting)'],
				},
			],
		},
		{
			condition: ':is(select, optgroup, option) div',
			contents: [
				{
					transparent: '*',
				},
			],
		},
		{
			condition: ':is(menubar, menulist, menuitem, menuitemcheckbox, menuitemradio) div',
			contents: [
				{
					transparent: '*',
				},
			],
		},
	],
	contents: [
		{
			oneOrMore: ':model(flow)',
		},
	],
};

test('html:div', () => {
	expect(getSpecByTagName(specs, 'div', null)?.contentModel).toStrictEqual(divSpec);
	expect(getSpecByTagName(specs, 'div', 'unknown-namespace')?.contentModel).toStrictEqual(divSpec);
	expect(getSpecByTagName(specs, 'div', 'http://www.w3.org/1999/xhtml')?.contentModel).toStrictEqual(divSpec);
});

test('svg:svg', () => {
	expect(getSpecByTagName(specs, 'svg', 'http://www.w3.org/2000/svg')?.contentModel).toStrictEqual({
		contents: [
			{
				zeroOrMore: [
					':model(SVGAnimation)',
					':model(SVGDescriptive)',
					':model(SVGPaintServer)',
					':model(SVGShape)',
					':model(SVGStructural)',
					'svg|a',
					'svg|clipPath',
					'svg|filter',
					'svg|foreignObject',
					'svg|image',
					'svg|marker',
					'svg|mask',
					'svg|script',
					'svg|style',
					'svg|switch',
					'svg|text',
					'svg|view',
				],
			},
		],
	});
	expect(getSpecByTagName(specs, 'svg', null)).toBe(null);
});

test('a prefix tells no namespace: it is a part of the name', () => {
	const svg = 'http://www.w3.org/2000/svg';
	const html = 'http://www.w3.org/1999/xhtml';
	expect(getSpecByTagName(specs, 'foo:div', html)).toBe(null);
	expect(getSpecByTagName(specs, 'html:div', html)).toBe(null);
	expect(getSpecByTagName(specs, 'svg:rect', html)).toBe(null);
	expect(getSpecByTagName(specs, 'svg:rect', null)).toBe(null);
	expect(getSpecByTagName(specs, 'mml:mi', html)).toBe(null);
	expect(getSpecByTagName(specs, 'svg:rect', svg)).toBe(null);
	// Neither does what was asked before change the answer
	expect(getSpecByTagName(specs, 'rect', svg)?.name).toBe('svg:rect');
	expect(getSpecByTagName(specs, 'svg:rect', html)).toBe(null);
	expect(getSpecByTagName(specs, 'link', svg)).toBe(null);
});
