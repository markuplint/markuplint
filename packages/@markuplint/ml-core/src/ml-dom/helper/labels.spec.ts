import type { MLParser } from '@markuplint/ml-ast';
import type { Pretender } from '@markuplint/ml-config';
import type { MLMLSpec } from '@markuplint/ml-spec';

import htmlSpec from '@markuplint/html-spec';
import { describe, expect, test } from 'vitest';

import { createTestDocument } from '../../test/index.js';

import { getLabels } from './accname.js';

type Language = 'html' | 'jsx' | 'svelte' | 'ttl';

const parsers: Record<Language, () => Promise<{ readonly parser: Readonly<MLParser> }>> = {
	html: () => import('@markuplint/html-parser'),
	jsx: () => import('@markuplint/jsx-parser'),
	svelte: () => import('@markuplint/svelte-parser'),
	ttl: () => import('@markuplint/tagged-template-literal-parser'),
};

/** The names of the attributes as React has them (`htmlFor`) */
const jsxSpec = { ...htmlSpec, acceptedAttrNames: 'idl' } as unknown as MLMLSpec;

/**
 * @returns For each `input` element that is written, and that a component renders, its labels: the start tag of each,
 *   and whether it is known to name the element
 */
async function labelsOf(language: Language, code: string, pretenders?: readonly Pretender[]) {
	const document = createTestDocument(code, {
		parser: await parsers[language](),
		specs: language === 'jsx' ? jsxSpec : undefined,
		pretenders,
	});
	// The content of a `template` element is a tree of its own
	const contents = document.nodeList.map(node => (node.is(node.ELEMENT_NODE) ? node.content : null));
	return [document, ...contents]
		.flatMap(tree => tree?.elementsInTreeOrder() ?? [])
		.filter(el => el.localName === 'input')
		.map(control => getLabels(control).map(({ label, isKnown }) => [label.raw, isKnown]));
}

/** The labels of a DOM: `labeled-control.spec.ts` of `@markuplint/ml-spec` */
describe('the labels that name an element for certain', () => {
	test.each<readonly [Language, string, readonly (readonly string[])[]]>([
		['html', '<label for="a">1</label><label><input id="a"></label>', [['<label for="a">', '<label>']]],
		['html', '<label><input id="a"></label><label for="a">1</label>', [['<label>', '<label for="a">']]],
		['html', '<label for="a">1</label><input id="a"><input id="a">', [['<label for="a">'], []]],
		['html', '<label for="a">1</label><template><input id="a"></template>', [[]]],
		['html', '<label for="&#97;">1</label><input id="a">', [['<label for="&#97;">']]],
		['jsx', '<><label htmlFor="a">1</label><input id={"a"} /></>', [['<label htmlFor="a">']]],
		['svelte', '<label>{#if a}<input>{/if}</label>', [['<label>']]],
		// Each of the two is in a branch, and names the control of its branch
		[
			'svelte',
			'{#if a}<label for="a" class="b">1</label><input id="a">{:else}<label for="a">1</label><input id="a">{/if}',
			[['<label for="a" class="b">'], ['<label for="a">']],
		],
		['svelte', '{#if a}<label for="a">1</label>{:else}<input id="a">{/if}', [[]]],
		// Two components of one file
		[
			'jsx',
			'const A = () => <p><label htmlFor="a" class="b">1</label><input id="a" /></p>; const B = () => <p><label htmlFor="a">1</label><input id="a" /></p>;',
			[['<label htmlFor="a" class="b">'], ['<label htmlFor="a">']],
		],
		[
			'jsx',
			'const A = () => <label htmlFor="a">1</label>; const B = () => <input id="a" />;',
			[['<label htmlFor="a">']],
		],
		[
			'jsx',
			'const A = () => <p><label htmlFor="a">1</label><input id="a" /></p>; const B = () => <input id="a" />;',
			[['<label htmlFor="a">'], []],
		],
		// The label of a shadow host that forwards its references to the element comes after those of its own tree
		[
			'html',
			'<label for="h">1</label><x-a id="h"><template shadowrootmode="open" shadowrootreferencetarget="a"><label><input id="a"></label></template></x-a>',
			[['<label>', '<label for="h">']],
		],
		[
			'html',
			'<label for="h">1</label><b id="h"></b><x-a id="h"><template shadowrootmode="open" shadowrootreferencetarget="a"><input id="a"></template></x-a>',
			[[]],
		],
		[
			'ttl',
			'const a = html`<b id="h"></b>`, b = html`<label for="h">1</label><x-a id="h"><template shadowrootmode="open" shadowrootreferencetarget="a"><input id="a"></template></x-a>`;',
			[['<label for="h">']],
		],
	])('%s: %s', async (language, code, expected) => {
		expect(await labelsOf(language, code)).toStrictEqual(
			expected.map(labels => labels.map(label => [label, true])),
		);
	});
});

describe('a label that may name an element', () => {
	test.each<readonly [Language, string, readonly (readonly (readonly [string, boolean])[])[]]>([
		// Which of them is the first control in the label is not known
		['jsx', '<label>{a ? <input /> : <input />}</label>', [[['<label>', true]], [['<label>', false]]]],
		['svelte', '<label>{#if a}<input>{/if}<input></label>', [[['<label>', true]], [['<label>', false]]]],
		// Which of them has the id is not known
		[
			'svelte',
			'<label for="a">1</label>{#if b}<input id="a">{/if}<input id="a">',
			[[['<label for="a">', true]], [['<label for="a">', false]]],
		],
		['jsx', '<label htmlFor={b}>1<input /></label>', [[['<label htmlFor={b}>', false]]]],
	])('%s: %s', async (language, code, expected) => {
		expect(await labelsOf(language, code)).toStrictEqual(expected);
	});
});

describe('a component that stands for a label or a control', () => {
	const pretenders: readonly Pretender[] = [
		{ selector: 'Label', as: { element: 'label', inheritAttrs: true, slots: true } },
		{ selector: 'Check', as: { element: 'input', inheritAttrs: true } },
		{ selector: 'Hidden', as: { element: 'input', attrs: [{ name: 'type', value: 'hidden' }] } },
		{ selector: 'Field', as: { element: 'span', contents: [{ element: 'input' }] } },
	];

	test.each<readonly [string, readonly (readonly (readonly [string, boolean])[])[]]>([
		['<><Label htmlFor="a">1</Label><Check id="a" /></>', [[['<Label htmlFor="a">', true]]]],
		['<Label>1<Check /><input /></Label>', [[['<Label>', true]], []]],
		['<Label>1<Hidden /><input /></Label>', [[], [['<Label>', true]]]],
		// The control that `Field` renders is the first one
		['<label>1<Field /><input /></label>', [[['<label>', true]], []]],
		['<label>1{a ? <Field /> : <input />}</label>', [[['<label>', true]], [['<label>', false]]]],
		['<label>1{a && <Field />}<input /></label>', [[['<label>', true]], [['<label>', false]]]],
	])('%s', async (code, expected) => {
		expect(await labelsOf('jsx', code, pretenders)).toStrictEqual(expected);
	});
});
