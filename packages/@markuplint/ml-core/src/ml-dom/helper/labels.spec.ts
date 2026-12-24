import type { MLParser } from '@markuplint/ml-ast';
import type { Pretender } from '@markuplint/ml-config';
import type { ExtendedSpec, MLMLSpec } from '@markuplint/ml-spec';

import htmlSpec from '@markuplint/html-spec';
import { schemaToSpec } from '@markuplint/ml-spec';
import { describe, test, expect } from 'vitest';

import { createTestDocument } from '../../test/index.js';

async function options(language: string): Promise<{ parser?: MLParser; specs?: MLMLSpec }> {
	switch (language) {
		case 'jsx': {
			const spec = (await import('@markuplint/react-spec')).default as ExtendedSpec;
			return {
				parser: (await import('@markuplint/jsx-parser')).parser,
				specs: schemaToSpec([htmlSpec as unknown as MLMLSpec, spec]),
			};
		}
		case 'ttl': {
			return { parser: (await import('@markuplint/tagged-template-literal-parser')).parser };
		}
		case 'svelte': {
			return { parser: (await import('@markuplint/svelte-parser')).parser };
		}
		case 'vue': {
			return { parser: (await import('@markuplint/vue-parser')).parser };
		}
		default: {
			return {};
		}
	}
}

/**
 * The labels of the control that has the class `c`: the start tag of each, with `?` for one that is not known to
 * label the control.
 */
async function labelsOf(language: string, code: string, pretenders?: readonly Pretender[]) {
	const doc = createTestDocument(code, { ...(await options(language)), ...(pretenders ? { pretenders } : {}) });
	const control = doc.deepQuerySelectorAll('.c')[0];
	expect(control).toBeDefined();
	return control!.getLabels().map(({ label, isKnown }) => `${isKnown ? '' : '?'}${label.raw}`);
}

describe('a label around the control', () => {
	test.each([
		['the first labelable descendant', '<label>a<input class="c"></label>', ['<label>']],
		['a later one', '<label>a<input><input class="c"></label>', []],
		['after one that is nested', '<label><span><button>b</button></span><input class="c"></label>', []],
		['after a hidden input', '<label><input type="hidden"><input class="c"></label>', ['<label>']],
		['after a hidden input in capitals', '<label><input type="HIDDEN"><input class="c"></label>', ['<label>']],
		[
			'after one in the content of a template',
			'<label><template><input></template><input class="c"></label>',
			['<label>'],
		],
		['`for` of another ID', '<label for="z">a<input class="c"></label>', []],
		['an empty `for`', '<label for="">a<input class="c"></label>', []],
		['`for` of its own ID', '<label for="i">a<input><input class="c" id="i"></label>', ['<label for="i">']],
		[
			'two around it',
			'<label>a<label class="b">b<input class="c"></label></label>',
			['<label>', '<label class="b">'],
		],
		[
			'after a custom element, which may be form-associated',
			'<label><x-a></x-a><input class="c"></label>',
			['?<label>'],
		],
		['after a slot', '<label><slot></slot><input class="c"></label>', ['?<label>']],
		['after an element of SVG', '<label><svg><button></button></svg><input class="c"></label>', ['<label>']],
		['of an element that is not labelable', '<label>a<b class="c"></b></label>', []],
		['of a hidden input', '<label>a<input type="hidden" class="c"></label>', []],
		[
			'a label of another namespace',
			'<svg><label><foreignObject><input class="c"></foreignObject></label></svg>',
			[],
		],
	])('%s: %s', async (_, code, expected) => {
		expect(await labelsOf('html', code)).toStrictEqual(expected);
	});

	test.each([
		['a `for` that is code', '<label htmlFor={i}>a<input className="c" /></label>', ['?<label htmlFor={i}>']],
		['an ID that is code', '<label htmlFor="i">a<input className="c" id={i} /></label>', ['?<label htmlFor="i">']],
		[
			'an ID that a spread may set',
			'<label htmlFor="i">a<input {...p} className="c" /></label>',
			['?<label htmlFor="i">'],
		],
		['a `for` that a spread may set', '<label {...p}>a<input className="c" /></label>', ['?<label {...p}>']],
		['after a component', '<label><A /><input className="c" /></label>', ['?<label>']],
		['in a component', '<label><A><input className="c" /></A></label>', ['?<label>']],
		['after children that are not known', '<label>{children}<input className="c" /></label>', ['?<label>']],
		['after one that may not be rendered', '<label>{a && <input />}<input className="c" /></label>', ['?<label>']],
		['the other value of one expression', '<label>{a ? <input /> : <input className="c" />}</label>', ['<label>']],
		['the second in one value', '<label>{a && <p><input /><input className="c" /></p>}</label>', []],
		['after an input whose type is code', '<label><input type={t} /><input className="c" /></label>', ['?<label>']],
	])('JSX, %s: %s', async (_, code, expected) => {
		expect(await labelsOf('jsx', code)).toStrictEqual(expected);
	});

	test.each([
		['the other branch', '<label>{#if a}<input>{:else}<input class="c">{/if}</label>', ['<label>']],
		['after a branch', '<label>{#if a}<input>{/if}<input class="c"></label>', ['?<label>']],
		['in a branch after one that is always rendered', '<label><input>{#if a}<input class="c">{/if}</label>', []],
	])('Svelte, %s: %s', async (_, code, expected) => {
		expect(await labelsOf('svelte', code)).toStrictEqual(expected);
	});

	test('Vue, the element of the other branch', async () => {
		const code = '<template><label><input v-if="a"><input v-else class="c"></label></template>';
		expect(await labelsOf('vue', code)).toStrictEqual(['<label>']);
	});

	test.each([
		['is a control', { element: 'input' }, []],
		['is not a control', { element: 'b' }, ['<label>']],
		['renders a control', { element: 'b', contents: [{ element: 'input' }] }, []],
		['does not render the control given to it', { element: 'b', slots: null }, ['?<label>']],
	] as const)('a component that %s', async (_, as, expected) => {
		const given = 'slots' in as;
		const code = given
			? '<label><x-a><input class="c"></x-a></label>'
			: '<label><x-a></x-a><input class="c"></label>';
		expect(await labelsOf('html', code, [{ selector: 'x-a', as }])).toStrictEqual(expected);
	});
});

describe('a label that refers to the control', () => {
	test.each([
		['`for`', '<label for="i">a</label><input class="c" id="i">', ['<label for="i">']],
		[
			'the value is the one the DOM has',
			'<label for="&#105;">a</label><input class="c" id="i">',
			['<label for="&#105;">'],
		],
		[
			'each of two, in tree order',
			'<label for="i">a</label><label>b<input class="c" id="i"></label>',
			['<label for="i">', '<label>'],
		],
		[
			'the label around it comes first',
			'<label>b<input class="c" id="i"></label><label for="i">a</label>',
			['<label>', '<label for="i">'],
		],
		[
			'another element of the ID comes first',
			'<p><b id="i"></b><label for="i">a</label><input class="c" id="i"></p>',
			[],
		],
		['in another tree', '<label for="i">a</label><template><input class="c" id="i"></template>', []],
	])('%s: %s', async (_, code, expected) => {
		expect(await labelsOf('html', code)).toStrictEqual(expected);
	});

	test('another element of the ID may not be rendered', async () => {
		const label = '<label for="i">a</label>';
		expect(
			await labelsOf('svelte', `<p>${label}{#if a}<input id="i">{/if}<input class="c" id="i"></p>`),
		).toStrictEqual(['?<label for="i">']);
		expect(
			await labelsOf('svelte', `<p>${label}{#if a}<input id="i">{:else}<input class="c" id="i">{/if}</p>`),
		).toStrictEqual(['<label for="i">']);
	});

	test('another element of the ID may be in another component of the file', async () => {
		const code =
			'const A = () => <input id="i" />; const B = () => <p><label htmlFor="i">a</label><input className="c" id="i" /></p>;';
		expect(await labelsOf('jsx', code)).toStrictEqual(['?<label htmlFor="i">']);
	});
});

/**
 * The labels of each `input` element that is written or that a component renders, as {@link labelsOf} shows them.
 */
async function labelsOfInputs(language: string, code: string, pretenders?: readonly Pretender[]) {
	const doc = createTestDocument(code, { ...(await options(language)), ...(pretenders ? { pretenders } : {}) });
	const shadowTrees = doc.nodeList.map(node => (node.is(node.ELEMENT_NODE) ? node.content : null));
	return [doc, ...shadowTrees]
		.flatMap(tree => tree?.elementsInTreeOrder() ?? [])
		.filter(el => el.localName === 'input')
		.map(control => control.getLabels().map(({ label, isKnown }) => `${isKnown ? '' : '?'}${label.raw}`));
}

describe('the labels of several controls', () => {
	test.each<readonly [string, string, readonly (readonly string[])[]]>([
		['html', '<label for="a">1</label><input id="a"><input id="a">', [['<label for="a">'], []]],
		// Each of the two is in a branch, and labels the control of its branch
		[
			'svelte',
			'{#if a}<label for="a" class="b">1</label><input id="a">{:else}<label for="a">1</label><input id="a">{/if}',
			[['<label for="a" class="b">'], ['<label for="a">']],
		],
		['svelte', '{#if a}<label for="a">1</label>{:else}<input id="a">{/if}', [[]]],
		// Which of them has the ID is not known
		[
			'svelte',
			'<label for="a">1</label>{#if b}<input id="a">{/if}<input id="a">',
			[['<label for="a">'], ['?<label for="a">']],
		],
		// Two components of one file: a label refers to the control of its own. Another one may be before it in the page
		[
			'jsx',
			'const A = () => <p><label htmlFor="a" class="b">1</label><input id="a" /></p>; const B = () => <p><label htmlFor="a">1</label><input id="a" /></p>;',
			[['<label htmlFor="a" class="b">'], ['?<label htmlFor="a">']],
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
	])('%s: %s', async (language, code, expected) => {
		expect(await labelsOfInputs(language, code)).toStrictEqual(expected);
	});
});

describe('a label of a shadow host that forwards the reference to the control', () => {
	test.each<readonly [string, string, readonly (readonly string[])[]]>([
		[
			'html',
			'<label for="h">1</label><x-a id="h"><template shadowrootmode="open" shadowrootreferencetarget="a"><label><input id="a"></label></template></x-a>',
			[['<label for="h">', '<label>']],
		],
		[
			'html',
			'<label for="h">1</label><b id="h"></b><x-a id="h"><template shadowrootmode="open" shadowrootreferencetarget="a"><input id="a"></template></x-a>',
			[[]],
		],
		[
			'ttl',
			'const a = html`<b id="h"></b>`, b = html`<label for="h">1</label><x-a id="h"><template shadowrootmode="open" shadowrootreferencetarget="a"><input id="a"></template></x-a>`;',
			[['?<label for="h">']],
		],
	])('%s: %s', async (language, code, expected) => {
		expect(await labelsOfInputs(language, code)).toStrictEqual(expected);
	});
});

describe('a component that stands for a label or a control', () => {
	const pretenders: readonly Pretender[] = [
		{ selector: 'Label', as: { element: 'label', inheritAttrs: true, slots: true } },
		{ selector: 'Check', as: { element: 'input', inheritAttrs: true } },
		{ selector: 'Hidden', as: { element: 'input', attrs: [{ name: 'type', value: 'hidden' }] } },
		{ selector: 'Field', as: { element: 'span', contents: [{ element: 'input' }] } },
	];

	test.each<readonly [string, readonly (readonly string[])[]]>([
		['<><Label htmlFor="a">1</Label><Check id="a" /></>', [['<Label htmlFor="a">']]],
		['<Label>1<Check /><input /></Label>', [['<Label>'], []]],
		['<Label>1<Hidden /><input /></Label>', [[], ['<Label>']]],
		// The control that `Field` renders is the first one
		['<label>1<Field /><input /></label>', [['<label>'], []]],
		['<label>1{a ? <Field /> : <input />}</label>', [['<label>'], ['<label>']]],
		['<label>1{a && <Field />}<input /></label>', [['<label>'], ['?<label>']]],
	])('%s', async (code, expected) => {
		expect(await labelsOfInputs('jsx', code, pretenders)).toStrictEqual(expected);
	});
});
