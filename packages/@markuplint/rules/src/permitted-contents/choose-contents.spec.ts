import type { Contents, EvaluationOptions } from './types.js';
import type { Pretender } from '@markuplint/ml-config';

import specs from '@markuplint/html-spec';
import { createTestElement } from '@markuplint/ml-core';
import { parser as jsxParser } from '@markuplint/jsx-parser';
import { parser as vueParser } from '@markuplint/vue-parser';
import { describe, expect, test } from 'vitest';

import { chooseContents } from './choose-contents.js';
import { expandChildren } from './slot-content.js';

const T = (transparent: string): Contents[number] => ({ transparent });

/** The index of the branch of the choice that is chosen */
function choose(
	branches: readonly Contents[],
	html: string,
	documentOptions: Parameters<typeof createTestElement>[1] = {},
	options: Partial<EvaluationOptions> = {},
) {
	const contents = [{ choice: branches }] as unknown as Contents;
	const root = createTestElement(html, { specs, ...documentOptions });
	const el = root.localName === 'x-a' ? root : root.querySelector('x-a')!;
	const [children] = el.alternativeChildNodes();
	const chosen = chooseContents(
		contents,
		el,
		expandChildren(el, [...children!], 'pretended'),
		[],
		specs,
		{ ignoreHasMutableChildren: true, evaluateConditionalChildNodes: false, ...options },
		'pretended',
	);
	return branches.findIndex(branch => JSON.stringify(branch) === JSON.stringify(chosen));
}

describe('chooseContents', () => {
	test('the first without a transparent entry, then the first with one', () => {
		expect(choose([[T('*')], [{ oneOrMore: 'i' }], [{ require: 'i' }]], '<x-a><i></i></x-a>')).toBe(1);
		expect(choose([[T('*')], [{ require: 'i' }]], '<x-a><u></u></x-a>')).toBe(0);
	});

	test('a child that is in one of the renders is not lacking', () => {
		const code = '<template><x-a><template v-if="a"><i></i></template><b></b></x-a></template>';
		const branches = [[{ require: 'i' }, T(':not(b)')], [T(':not(b)')]];
		expect(choose(branches, code, { parser: vueParser })).toBe(0);
		expect(choose(branches, '<x-a><b></b></x-a>')).toBe(1);
	});

	test('the condition is asked of a template of Vue for what it holds', () => {
		const code = '<template><x-a><template v-if="a"><b></b></template></x-a></template>';
		expect(choose([[T(':not(:has(b))')], [T(':not(i)')]], code, { parser: vueParser })).toBe(1);
	});

	test('a component that is left out may be what a branch requires', () => {
		const branches = [[T('*')], [{ require: 'i' }, { require: 'div' }]];
		const code = '<x-a><Item /><div></div></x-a>';
		const parser = { parser: jsxParser };
		expect(choose(branches, code, parser, { ignoresUnresolvedComponents: true })).toBe(1);
		expect(choose(branches, code, parser)).toBe(0);
	});

	test('so may the element that a pretender does not tell', () => {
		const pretenders: Pretender[] = [
			{
				selector: 'Wrap',
				as: {
					element: '#fragment',
					contents: [
						{ element: 'b', contents: [{ slot: true }] },
						{ element: 's', contents: [{ slot: true }] },
					],
				},
			},
		];
		const branches = [[T('*')], [{ optional: 'b' }, { optional: 's' }, { require: 'i' }, { require: 'div' }]];
		const code = '<x-a><Wrap><u></u></Wrap><div></div></x-a>';
		expect(choose(branches, code, { parser: jsxParser, pretenders })).toBe(1);
	});

	test('the content of the templates is left out when they are rendered in too many ways', () => {
		const chain = '<template v-if="a"><i></i></template><template v-else><u></u></template>';
		const code = (count: number) => `<template><x-a>${chain.repeat(count)}</x-a></template>`;
		const branches = [[{ optional: 's' }], [T('*')]];
		expect(choose(branches, code(6), { parser: vueParser })).toBe(1);
		expect(choose(branches, code(7), { parser: vueParser })).toBe(1);
		expect(choose(branches, code(200), { parser: vueParser })).toBe(1);
	});
});
