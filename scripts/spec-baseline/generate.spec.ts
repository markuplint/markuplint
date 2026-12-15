import htmlSpec from '@markuplint/html-spec';
import { mlTest } from 'markuplint';
import { describe, expect, test } from 'vitest';

import { VOID_ELEMENTS } from './coverage.ts';
import { generateDocument } from './generate.ts';

const spec = htmlSpec as unknown as Parameters<typeof generateDocument>[0];

const TAG = /<(\/?)([a-z][a-z\d-]*)(?:[\s/][^>]*)?>/g;

function countElements(html: string): number {
	return [...html.matchAll(TAG)].filter(match => match[1] === '').length;
}

/** The deepest nesting of elements in a document that writes every end tag. */
function deepestNesting(html: string): number {
	let deepest = 0;
	let depth = 0;
	for (const match of html.matchAll(TAG)) {
		const [, closing, name] = match;
		if (VOID_ELEMENTS.has(name ?? '')) {
			continue;
		}
		depth += closing === '/' ? -1 : 1;
		deepest = Math.max(deepest, depth);
	}
	return deepest;
}

test("the void elements that the generator and this spec read are the parser's", () => {
	expect([...VOID_ELEMENTS].toSorted()).toStrictEqual([
		'area',
		'base',
		'basefont',
		'bgsound',
		'br',
		'col',
		'embed',
		'frame',
		'hr',
		'img',
		'input',
		'keygen',
		'link',
		'meta',
		'param',
		'source',
		'track',
		'wbr',
	]);
});

describe('generateDocument', () => {
	test('gives the same document for the same seed and another for another seed', () => {
		const a = generateDocument(spec, { seed: 1, elements: 200 });
		expect(generateDocument(spec, { seed: 1, elements: 200 })).toBe(a);
		expect(generateDocument(spec, { seed: 2, elements: 200 })).not.toBe(a);
	});

	test('grows with the budget of elements', () => {
		const small = countElements(generateDocument(spec, { seed: 1, elements: 100 }));
		const large = countElements(generateDocument(spec, { seed: 1, elements: 1000 }));
		expect(large).toBeGreaterThan(small * 4);
	});

	test('stays near the budget, apart from what a content model requires', () => {
		const count = countElements(generateDocument(spec, { seed: 1, elements: 500 }));
		expect(count).toBeGreaterThanOrEqual(500);
		expect(count).toBeLessThan(700);
	});

	test('nests deeper when it is asked for more depth', () => {
		const shallow = deepestNesting(generateDocument(spec, { seed: 1, elements: 400, depth: 4 }));
		const deep = deepestNesting(generateDocument(spec, { seed: 1, elements: 400, depth: 20 }));
		expect(deep).toBeGreaterThan(shallow);
		expect(deep).toBeGreaterThanOrEqual(10);
	});

	test('writes the end tag of an element that has no content but is not void in the parser', () => {
		// An element whose content model is nothing, such as `fencedframe`, is parsed as a normal element: without its
		// end tag the elements written after it would be its children.
		const synthetic = {
			def: { '#contentModels': { '#flow': ['br', 'nothing-box'] } },
			specs: [
				{ name: 'br', contentModel: { contents: false } },
				{ name: 'nothing-box', contentModel: { contents: false } },
			],
		};
		const html = generateDocument(synthetic, { seed: 1, elements: 40 });
		expect(html).toContain('<nothing-box></nothing-box>');
		expect(html).not.toMatch(/<nothing-box>(?!<\/nothing-box>)/);
		expect(html).toContain('<br>');
		expect(html).not.toContain('</br>');
	});

	test.each([1, 2, 3, 4, 5, 6, 7, 8])(
		'has no violation of the content models of its elements (seed %i)',
		async seed => {
			const html = generateDocument(spec, { seed, elements: 400 });
			const { violations } = await mlTest(html, { rules: { 'permitted-contents': true } });
			expect(violations).toStrictEqual([]);
		},
	);
});
