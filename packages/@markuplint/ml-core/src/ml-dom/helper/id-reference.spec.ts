import type { MLParser } from '@markuplint/ml-ast';
import type { Pretender } from '@markuplint/ml-config';

import { expect, test, describe } from 'vitest';

import { createTestDocument } from '../../test/index.js';

const parsers = {
	html: () => import('@markuplint/html-parser'),
	jsx: () => import('@markuplint/jsx-parser'),
	svelte: () => import('@markuplint/svelte-parser'),
	ttl: () => import('@markuplint/tagged-template-literal-parser'),
	vue: () => import('@markuplint/vue-parser'),
} satisfies Record<string, () => Promise<{ readonly parser: Readonly<MLParser> }>>;

/**
 * @returns For each `b` element, the `class` of the element that the id `x` refers to when it is written on the `b`, or
 * `null` when it refers to none
 */
async function referencesOf(language: keyof typeof parsers, code: string, pretenders?: readonly Pretender[]) {
	const document = createTestDocument(code, { parser: await parsers[language](), pretenders });
	return document.nodeList
		.filter(node => node.is(node.ELEMENT_NODE))
		.filter(el => el.localName === 'b')
		.map(b => b.getReferencedElement('x')?.getAttribute('class') ?? null);
}

describe('MLElement#getReferencedElement', () => {
	test.each<readonly [keyof typeof parsers, string, readonly (string | null)[]]>([
		['html', '<i id="y" class="0"></i><i id="x" class="1"></i><b></b><i id="x" class="2"></i>', ['1']],
		['html', '<i id="&#120;" class="1"></i><b></b>', ['1']],
		['html', '<i id="y" class="1"></i><b></b>', [null]],
		['html', '<b id="x" class="1"></b><b id="x" class="2"></b>', ['1', '1']],
		// The content of a template element is a tree of its own
		['html', '<template><i id="x" class="1"></i><b></b></template><b></b><i id="x" class="2"></i>', ['1', '2']],
		['html', '<template><i id="x" class="1"></i></template><b></b>', [null]],
	])('is the first element of the tree that has the id: %s: %s', async (language, code, expected) => {
		expect(await referencesOf(language, code)).toStrictEqual(expected);
	});

	test.each<readonly [keyof typeof parsers, string, readonly (string | null)[]]>([
		[
			'svelte',
			'{#if a}<i id="x" class="1"></i><b></b>{:else}<i id="x" class="2"></i><b></b>{/if}<b></b>',
			['1', '2', '1'],
		],
		['vue', '<template><p v-if="a"><b></b></p><i v-else id="x" class="1"></i></template>', [null]],
		['jsx', '<>{a ? <i id="x" class="1" /> : <b />}</>', [null]],
		// Whether a render has both is not known
		['jsx', '<>{a && <i id="x" class="1" />}{b && <b />}</>', ['1']],
	])('is not in a branch that is never rendered with the element: %s: %s', async (language, code, expected) => {
		expect(await referencesOf(language, code)).toStrictEqual(expected);
	});

	test.each<readonly [keyof typeof parsers, string, readonly (string | null)[]]>([
		[
			'jsx',
			'const A = () => <p><i id="x" class="1" /><b /></p>; const B = () => <p><b /><i id="x" class="2" /></p>;',
			['1', '2'],
		],
		['jsx', 'const a = <X icon={<i id="x" class="1" />}><b /><i id="x" class="2" /></X>;', ['2']],
		[
			'ttl',
			'const a = html`<i id="x" class="1"></i><b></b>`, b = html`<b></b><i id="x" class="2"></i>`;',
			['1', '2'],
		],
		// The code may put both in one page
		['jsx', 'const A = () => <i id="x" class="1" />; const B = () => <b />;', ['1']],
	])(
		'is in the piece of markup of the element, or in another one when the piece has none: %s: %s',
		async (language, code, expected) => {
			expect(await referencesOf(language, code)).toStrictEqual(expected);
		},
	);

	test('is an element that a component renders', async () => {
		const pretenders: readonly Pretender[] = [
			{
				selector: 'Icon',
				as: {
					element: 'span',
					attrs: [{ name: 'class', value: '1' }],
					contents: [
						{
							element: 'i',
							attrs: [
								{ name: 'id', value: 'x' },
								{ name: 'class', value: '2' },
							],
						},
					],
				},
			},
		];
		expect(await referencesOf('jsx', '<><b /><Icon /><i id="x" class="3" /></>', pretenders)).toStrictEqual(['2']);
	});

	test('is none for an element that is in no tree', () => {
		const document = createTestDocument(
			'<x-a><template shadowrootmode="open" id="x"><i id="x"></i></template></x-a>',
		);
		const template = document.nodeList.find(node => node.is(node.ELEMENT_NODE) && node.localName === 'template');
		expect(template?.is(template.ELEMENT_NODE) && template.getReferencedElement('x')).toBeNull();
	});
});
