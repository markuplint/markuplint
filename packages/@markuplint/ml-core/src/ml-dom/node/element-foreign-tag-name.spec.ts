import type { MLElement } from './element.js';
import type { MLMLSpec } from '@markuplint/ml-spec';

import { parser } from '@markuplint/html-parser';
import spec from '@markuplint/html-spec';
import { ARIA_RECOMMENDED_VERSION } from '@markuplint/ml-spec';
import { describe, test, expect } from 'vitest';

import { convertRuleset } from '../../convert-ruleset.js';

import { MLDocument } from './document.js';

function createDocument(
	sourceCode: string,
	options?: { readonly tagNameCaseSensitive?: boolean; readonly attrNameRoute?: 'html-parser' | 'dom-api' },
) {
	return new MLDocument(
		parser.parse(sourceCode),
		convertRuleset(),
		[spec as unknown as MLMLSpec, {}],
		{ ariaVersion: ARIA_RECOMMENDED_VERSION },
		options,
	);
}

function localNamesUnder(document: MLDocument<any, any>, selector: string) {
	return [...document.querySelectorAll(selector)].map(el => el.localName);
}

describe('MLElement#localName of an element in a foreign namespace', () => {
	test('the HTML parser restores the case of an SVG element that it lower-cased', () => {
		const document = createDocument(
			'<svg><textpath></textpath><FOREIGNOBJECT></FOREIGNOBJECT><clipPath></clipPath><CIRCLE></CIRCLE></svg>',
		);

		expect(localNamesUnder(document, 'svg > *')).toStrictEqual(['textPath', 'foreignObject', 'clipPath', 'circle']);
	});

	test('the HTML parser lower-cases the name of an SVG element that it does not restore', () => {
		const document = createDocument('<svg><MyThing></MyThing></svg>');

		expect(localNamesUnder(document, 'svg > *')).toStrictEqual(['mything']);
	});

	test('the HTML parser lower-cases the name of a MathML element', () => {
		const document = createDocument('<math><MFENCED></MFENCED><mi></mi></math>');

		expect(localNamesUnder(document, 'math > *')).toStrictEqual(['mfenced', 'mi']);
	});

	test('an element of the HTML namespace is lower-cased as before', () => {
		const document = createDocument('<DIV></DIV>');

		expect(localNamesUnder(document, 'div')).toStrictEqual(['div']);
	});

	test('a language that keeps the case of a tag name keeps the name as written', () => {
		const document = createDocument('<svg><textpath></textpath><textPath></textPath></svg>', {
			tagNameCaseSensitive: true,
		});

		expect(localNamesUnder(document, 'svg > *')).toStrictEqual(['textpath', 'textPath']);
	});

	test('a language that sets the element through the DOM API keeps the name as written', () => {
		const document = createDocument('<svg><textpath></textpath></svg>', { attrNameRoute: 'dom-api' });

		expect(localNamesUnder(document, 'svg > *')).toStrictEqual(['textpath']);
	});
});

describe('MLElement#localName of a name with a prefix', () => {
	const DOM_API = { tagNameCaseSensitive: true, attrNameRoute: 'dom-api' } as const;

	test.each([
		// To the HTML parser, a prefix is a part of the name
		['<foo:div></foo:div>', undefined, 'foo:div'],
		['<FOO:Div></FOO:Div>', undefined, 'foo:div'],
		['<svg:rect></svg:rect>', undefined, 'svg:rect'],
		['<svg><svg:Rect /></svg>', undefined, 'svg:rect'],
		// So it is to `createElement()`
		['<foo:div></foo:div>', DOM_API, 'foo:div'],
		['<svg:rect></svg:rect>', DOM_API, 'svg:rect'],
		// `createElementNS()` takes it off
		['<svg><svg:rect /></svg>', DOM_API, 'rect'],
		['<svg><foo:Rect /></svg>', DOM_API, 'Rect'],
		['<math><m:mi /></math>', DOM_API, 'mi'],
		// The code of a language that hands its markup to the HTML parser
		['<svg><svg:Rect /></svg>', { tagNameCaseSensitive: true }, 'svg:Rect'],
	])('%s %j', (code, options, expected) => {
		const el = createDocument(code, options).nodeList.find(
			(node): node is MLElement<any, any> => node.is(node.ELEMENT_NODE) && node.rawName.includes(':'),
		);
		expect(el?.localName).toBe(expected);
	});

	test('a type selector has the whole name', () => {
		const document = createDocument('<foo:div></foo:div><div></div>');
		expect(localNamesUnder(document, 'div')).toStrictEqual(['div']);
		expect(localNamesUnder(document, String.raw`foo\:div`)).toStrictEqual(['foo:div']);
	});
});
