import type { RegexSelector, RenderedWith, SelectorElement } from './types.js';

import specs from '@markuplint/html-spec';
import { JSDOM } from 'jsdom';
import { describe, expect, test } from 'vitest';

import { isContentModelFirstChild } from './content-model-first-child.js';
import { matchSelector } from './match-selector.js';

/**
 * The elements of the markup. Two nodes with another `data-if` are in two branches of one conditional.
 */
function parse(html: string): Element[] {
	const elements = [...JSDOM.fragment(html).querySelectorAll('*')];
	const branchOf = (node: Node) => ('dataset' in node ? (node as HTMLElement).dataset.if : undefined);
	for (const el of elements) {
		Object.defineProperty(el, 'isRenderedWith', {
			value(other: Node): RenderedWith {
				const branch = branchOf(el);
				const branchOfOther = branchOf(other);
				if (!branch || branch === branchOfOther) {
					return 'always';
				}
				return branchOfOther ? 'never' : 'maybe';
			},
		});
	}
	return elements;
}

function matched(html: string, selector: string | RegexSelector) {
	return parse(html)
		.filter(el => matchSelector(el, selector, null, specs).matched)
		.map(el => el.id);
}

const code =
	'<div><i id="1" data-if="a"></i><b id="2" data-if="a"></b><i id="3" data-if="b"></i><b id="4" data-if="b"></b><b id="5"></b></div>';

describe('a sibling that is never rendered with the element is passed over', () => {
	test.each([
		['i ~ b', ['2', '4', '5']],
		['b ~ i', []],
		['i + b', ['2', '4']],
		['b + b', ['5']],
		['b + i', []],
		['i ~ i', []],
		['i:has(+ b)', ['1', '3']],
		['b:has(+ i)', []],
		['b:has(~ i)', []],
		['b:has(~ b)', ['2', '4']],
		['i:has(~ b + b)', ['3']],
		['i:first-child', ['1', '3']],
		['b:first-child', []],
	])('%s', (selector, expected) => {
		expect(matched(code, selector)).toStrictEqual(expected);
	});

	test.each<[RegexSelector['combination'] & object, readonly string[]]>([
		[{ combinator: '~', nodeName: 'b' }, ['2', '4', '5']],
		[{ combinator: '+', nodeName: 'b' }, ['2', '4']],
		[{ combinator: '~', nodeName: 'i' }, []],
		[{ combinator: '+', nodeName: 'i' }, []],
		[{ combinator: ':has(+)', nodeName: 'b' }, []],
		[{ combinator: ':has(~)', nodeName: 'i' }, []],
	])('i, and then %j', (combination, expected) => {
		expect(matched(code, { nodeName: 'i', combination })).toStrictEqual(expected);
	});

	test('the first child in the content model', () => {
		const first = (html: string) =>
			parse(html)
				.filter(el => isContentModelFirstChild(el as SelectorElement))
				.map(el => el.id);
		expect(first(code)).toStrictEqual(['', '1', '3']);
	});
});
