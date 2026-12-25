import type { CreateTestOptions } from '../../test/index.js';
import type { MLElement } from './element.js';

import { describe, expect, test } from 'vitest';

import { createTestDocument } from '../../test/index.js';

/** The elements of the name, in the order of the source */
function find(name: string, code: string, options?: CreateTestOptions) {
	return createTestDocument(code, options).nodeList.filter(
		(node): node is MLElement<any, any> => node.is(node.ELEMENT_NODE) && node.rawName === name,
	);
}

describe('MLElement#reconstructedFrom', () => {
	test('is the element that has the start tag, for each one that the HTML parser makes again from it', () => {
		const [first, second, third] = find('a', '<p><a href="/a"><div>x</div><div>y</div></a></p>');
		expect(first?.getAttribute('href')).toBe('/a');
		expect(second?.reconstructedFrom).toBe(first);
		expect(third?.reconstructedFrom).toBe(first);
		expect([second, third].map(el => [el?.isOmitted, el?.attributes.length])).toStrictEqual([
			[true, 0],
			[true, 0],
		]);
	});

	test.each([
		['a', '<p><a href="/a">x</a></p>'],
		['tbody', '<table><td>x</td></table>'],
	])('is `null` for any other element: the `%s` of %s', (name, code) => {
		expect(find(name, code).map(el => el.reconstructedFrom)).toStrictEqual([null]);
	});

	test.each([
		['ejs', '<p><a href="/a"><% if (b) { %><div>x</div><% } %></a></p>'],
		['markdown', '# x\n\n<p><a href="/a"><div>x</div></a></p>\n'],
		['pug', 'div.\n  <p><a href="/a"><div>x</div></a></p>\n'],
	])('is there in a language whose HTML that parser reads: %s', async (lang, code) => {
		const { parser } = await import(`@markuplint/${lang}-parser`);
		const [first, second] = find('a', code, { parser });
		expect(second?.reconstructedFrom).toBe(first);
		expect(second?.reconstructedFrom?.getAttribute('href')).toBe('/a');
	});
});
