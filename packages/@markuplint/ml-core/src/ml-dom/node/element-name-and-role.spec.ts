import type { MLElement } from './element.js';
import type { MLParser } from '@markuplint/ml-ast';
import type { Pretender } from '@markuplint/ml-config';
import type { MLMLSpec } from '@markuplint/ml-spec';

import htmlSpec from '@markuplint/html-spec';
import { getComputedRole } from '@markuplint/ml-spec';
import { describe, expect, test, vi } from 'vitest';

import { createTestDocument } from '../../test/index.js';

type Language = 'erb' | 'html' | 'jsx' | 'svelte' | 'vue';

const parsers: Record<Language, () => Promise<{ readonly parser: Readonly<MLParser> }>> = {
	erb: () => import('@markuplint/erb-parser'),
	html: () => import('@markuplint/html-parser'),
	jsx: () => import('@markuplint/jsx-parser'),
	svelte: () => import('@markuplint/svelte-parser'),
	vue: () => import('@markuplint/vue-parser'),
};

/** The names of the attributes as React has them (`htmlFor`) */
const jsxSpec = { ...htmlSpec, acceptedAttrNames: 'idl' } as unknown as MLMLSpec;

async function select(language: Language, code: string, selector: string, pretenders?: readonly Pretender[]) {
	const document = createTestDocument(code, {
		parser: await parsers[language](),
		specs: language === 'jsx' ? jsxSpec : undefined,
		pretenders,
	});
	const elements: MLElement<any, any>[] = [...document.querySelectorAll(selector)];
	expect(elements).not.toStrictEqual([]);
	return elements;
}

function roleOf(el: MLElement<any, any>) {
	return getComputedRole(el.ownerMLDocument.specs, el, '1.3').role?.name ?? null;
}

const ELEMENTS_NAMED_OR_NOT = [
	['<img src="a">', 'img', '', 'img'],
	['<img src="a" alt="n">', 'img', 'n', 'img'],
	['<img src="a" title="n">', 'img', 'n', 'img'],
	['<section>a</section>', 'section', '', null],
	['<section aria-label="n">a</section>', 'section', 'n', 'region'],
	['<section aria-labelledby="h"><h2 id="h">n</h2></section>', 'section', 'n', 'region'],
	['<form>a</form>', 'form', '', null],
	['<form title="n">a</form>', 'form', 'n', 'form'],
	['<article><aside>a</aside></article>', 'aside', '', 'generic'],
	['<article><aside aria-label="n">a</aside></article>', 'aside', 'n', 'complementary'],
] as const;

describe('an element whose role depends on whether it has a name', () => {
	test.each(ELEMENTS_NAMED_OR_NOT)('%s: the name first', async (code, selector, name, role) => {
		const [el] = await select('html', code, selector);
		expect([el!.getAccessibleName('1.3'), roleOf(el!)]).toStrictEqual([name, role]);
	});

	test.each(ELEMENTS_NAMED_OR_NOT)('%s: the role first', async (code, selector, name, role) => {
		const [el] = await select('html', code, selector);
		expect([roleOf(el!), el!.getAccessibleName('1.3')]).toStrictEqual([role, name]);
	});

	test.each(ELEMENTS_NAMED_OR_NOT)('%s: the name does not ask for a name again', async (code, selector) => {
		const [el] = await select('html', code, selector);
		const getAccessibleName = vi.spyOn(el!, 'getAccessibleName');
		el!.getAccessibleName('1.3');
		expect(getAccessibleName).toHaveBeenCalledTimes(1);
	});

	test('two that are named by each other', async () => {
		const [a, b] = await select(
			'html',
			'<section id="a" aria-labelledby="b">one</section><section id="b" aria-labelledby="a">two</section>',
			'section',
		);
		expect([a!.getAccessibleName('1.3'), roleOf(a!)]).toStrictEqual(['two', 'region']);
		expect([roleOf(b!), b!.getAccessibleName('1.3')]).toStrictEqual(['region', 'one']);
	});

	test('many that are each named by all of them: the time does not grow with the ways through them', async () => {
		const ids = Array.from({ length: 12 }, (_, i) => `s${i}`);
		const sections = await select(
			'html',
			ids.map(id => `<section id="${id}" aria-labelledby="${ids.join(' ')}">${id}</section>`).join(''),
			'section',
		);
		expect(sections.map(el => roleOf(el))).toStrictEqual(ids.map(() => 'region'));
		expect(sections.map(el => el.getAccessibleName('1.3'))).toStrictEqual(ids.map(() => ids.join(' ')));
	});
});

describe('the name and the role of a component are those of the element that it stands for', () => {
	const image: Pretender = { selector: 'Image', as: { element: 'img', attrs: [{ name: 'alt', value: 'n' }] } };
	const button: Pretender = { selector: 'Button', as: { element: 'button', slots: true } };
	const list: Pretender = { selector: 'List', as: { element: 'ul', slots: true } };
	const item: Pretender = { selector: 'Item', as: { element: 'li', slots: true } };

	test.each([
		[':aria(has name)', true],
		['Image:aria(has name)', true],
		[':aria(has no name)', false],
		['Image:aria(has no name)', false],
		[':role(img)', true],
		['Image:role(img)', true],
	])('%s', async (selector, expected) => {
		const [el] = await select('jsx', '<Image />', 'Image', [image]);
		expect(el!.matches(selector)).toBe(expected);
		expect([roleOf(el!), el!.getAccessibleName('1.3')]).toStrictEqual(['img', 'n']);
	});

	test('a selector that is matched with the component as it is written leaves the name and the role as they are', async () => {
		const [el] = await select('jsx', '<Button role="link">n</Button>', 'Button', [button]);
		expect(el!.matches('Button:role(link)')).toBe(false);
		expect(el!.matches(':role(link)')).toBe(false);
		expect(el!.matches('Button:role(button):aria(has name)')).toBe(true);
		expect([roleOf(el!), el!.getAccessibleName('1.3')]).toStrictEqual(['button', 'n']);
	});

	test.each<readonly [string, Pretender['as'], string, boolean]>([
		['<X />', 'button', 'X:not(:role(button))', false],
		['<X />', 'button', 'X:model(interactive)', true],
		['<X />', 'tr', 'X:model(flow)', false],
		['<X />', { element: 'img', attrs: [{ name: 'usemap', value: '#a' }] }, 'X:model(interactive)', true],
		['<X />', 'h2', 'X:heading', true],
		['<X />', 'h2', 'X:heading(1)', false],
		['<X />', { element: 'select', attrs: [{ name: 'size', value: '2' }] }, 'X:display-size(> 1)', true],
		['<X />', 'select', 'X:display-size(> 1)', false],
	])('%s as %j: %s', async (code, as, selector, expected) => {
		const [el] = await select('jsx', code, 'X', [{ selector: 'X', as }]);
		expect(el!.matches(selector)).toBe(expected);
	});

	test('the role of an element in the component is the one it has in the element that the component stands for', async () => {
		const [el] = await select('jsx', '<List><Item>a</Item></List>', 'List', [list, item]);
		expect(el!.matches('List:has(:role(listitem))')).toBe(true);
		expect(roleOf(el!.querySelector('li')!)).toBe('listitem');
	});
});

/**
 * The pretenders are matched while the elements do not all stand for what they are rendered as. Each case has one that
 * is for no element, and reads what an element is at that time.
 */
describe('a selector of a pretender leaves the elements as they are without it', () => {
	const pretenders: readonly Pretender[] = [
		{ selector: 'Button', as: { element: 'button', slots: true } },
		{ selector: 'Image', as: { element: 'img', attrs: [{ name: 'alt', value: 'n' }] } },
		{ selector: 'List', as: { element: 'ul', inheritAttrs: true, slots: true } },
		{ selector: 'Item', as: { element: 'li', inheritAttrs: true, slots: true } },
		{ selector: 'Label', as: { element: 'label', inheritAttrs: true, slots: true } },
		{
			selector: 'Field',
			as: { element: 'p', contents: [{ element: 'input', attrs: [{ name: 'id', value: 'a' }] }] },
		},
	];

	test.each([
		['its own name', 'Button:aria(has name)', '<Button><Image /></Button>', 'button', 'button', 'n'],
		['its own role', 'Item:role(button)', '<List><Item>a</Item></List>', 'li', 'listitem', ''],
		[
			'the role of an element in it',
			'List:has(:role(button))',
			'<List><Item>a</Item></List>',
			'li',
			'listitem',
			'',
		],
		['the owner', ':role(button)', '<><List aria-owns="a" /><Item id="a">a</Item></>', 'li', 'listitem', ''],
		['its label', ':aria(has name)', '<><Label htmlFor="a">n</Label><Field /></>', 'label', null, ''],
		['its label', ':aria(has name)', '<><Label htmlFor="b">n</Label><input id="b" /></>', 'input', 'textbox', 'n'],
	])('%s: %s', async (_, selector, code, target, role, name) => {
		const read = async (list: readonly Pretender[]) => {
			const [el] = await select('jsx', code, target, list);
			const elements = el!.ownerMLDocument.elementsInTreeOrder().map(({ localName }) => localName);
			return { role: roleOf(el!), name: el!.getAccessibleName('1.3'), elements };
		};
		const without = await read(pretenders);
		expect(without).toMatchObject({ role, name });
		expect(await read([{ selector, as: 'x-a' }, ...pretenders])).toStrictEqual(without);
	});
});

describe('the names of the controls in a label', () => {
	test.each<readonly [Language, string, readonly string[]]>([
		// A label names the first control in it
		['html', '<label>a<input type="checkbox"><input type="checkbox"></label>', ['a', '']],
		['html', '<label>a<input type="hidden"><input type="checkbox"></label>', ['', 'a']],
		['html', '<label for="y">a<input type="checkbox"></label>', ['']],
		['html', '<label>a<template><input type="checkbox"></template><input type="checkbox"></label>', ['a']],
		['svelte', '<label>a<input type="checkbox">{#if b}<input type="checkbox">{/if}</label>', ['a', '']],
		// Which control is the first is not known
		['svelte', '<label>a{#if b}<input type="checkbox">{:else}<input type="radio">{/if}</label>', ['a', 'a']],
		['svelte', '<label>a{#if b}<input type="checkbox">{/if}<input type="radio"></label>', ['a', 'a']],
		['svelte', '<label>a{#each b as c}<input type="checkbox">{/each}<input type="radio"></label>', ['a', 'a']],
		[
			'vue',
			'<template><label>a<input type="checkbox" v-if="b"><input v-else type="radio"></label></template>',
			['a', 'a'],
		],
		['jsx', '<label>a{b ? <input type="checkbox" /> : <input type="radio" />}</label>', ['a', 'a']],
		['erb', '<label>a<% if b %><input type="checkbox"><% else %><input type="radio"><% end %></label>', ['a', 'a']],
		['jsx', '<label>a<input type={b} /><input type="checkbox" /></label>', ['a', 'a']],
		// Whether the label names another element is not known
		['jsx', '<label htmlFor={b}>a<input type="checkbox" /></label>', ['a']],
		['jsx', '<label {...b}>a<input type="checkbox" /></label>', ['a']],
		['jsx', '<label htmlFor="y">a<input type="checkbox" id={b} /></label>', ['a']],
		['jsx', '<label htmlFor="y">a<input type="checkbox" {...b} /></label>', ['a']],
		['jsx', '<label htmlFor="y">a<input type="checkbox" id="x" /></label>', ['']],
	])('%s: %s', async (language, code, names) => {
		const controls = await select(language, code, 'input');
		expect(controls.map(el => el.getAccessibleName('1.3'))).toStrictEqual(names);
	});

	test('a component that stands for a control is one', async () => {
		const [, input] = await select('jsx', '<label>a<Check /><input type="checkbox" /></label>', 'input', [
			{ selector: 'Check', as: { element: 'input', attrs: [{ name: 'type', value: 'checkbox' }] } },
		]);
		expect(input!.getAccessibleName('1.3')).toBe('');
	});
});

describe('the child that names an element is one that the element has as it is rendered', () => {
	const slot = { slot: true } as const;
	const text = { text: 'n' } as const;
	const pretenders: readonly Pretender[] = [
		{ selector: 'Pass', as: { element: '#fragment', contents: [slot] } },
		{ selector: 'PassAlone', as: '#fragment' },
		{ selector: 'Drop', as: { element: '#fragment', slots: null } },
		{ selector: 'Legend', as: { element: 'legend', contents: [text] } },
		{
			selector: 'Heads',
			as: { element: '#fragment', contents: [{ element: 'legend', contents: [slot] }, { element: 'hr' }] },
		},
		{ selector: 'Group', as: { element: 'fieldset', slots: true } },
		{
			selector: 'Icon',
			as: { element: 'svg', namespace: 'svg', contents: [{ element: 'title', contents: [text] }] },
		},
		{ selector: 'Shape', as: { element: 'svg', namespace: 'svg', contents: [{ element: 'path', contents: [] }] } },
	];

	test.each<readonly [Language, string, string, string, string | null]>([
		['jsx', '<fieldset><><legend>n</legend></></fieldset>', 'fieldset', 'n', 'group'],
		['jsx', '<fieldset><Pass><legend>n</legend></Pass></fieldset>', 'fieldset', 'n', 'group'],
		[
			'jsx',
			'<fieldset><PassAlone><Pass><legend>n</legend></Pass></PassAlone></fieldset>',
			'fieldset',
			'n',
			'group',
		],
		['jsx', '<fieldset><Legend /></fieldset>', 'fieldset', 'n', 'group'],
		['jsx', '<fieldset><Heads>n</Heads></fieldset>', 'fieldset', 'n', 'group'],
		['jsx', '<fieldset><Drop><legend>n</legend></Drop></fieldset>', 'fieldset', '', 'group'],
		['jsx', '<fieldset><div><legend>n</legend></div></fieldset>', 'fieldset', '', 'group'],
		['jsx', '<table><Pass><caption>n</caption></Pass></table>', 'table', 'n', 'table'],
		['jsx', '<svg><Pass><title>n</title></Pass></svg>', 'svg', 'n', 'graphics-document'],
		['jsx', '<svg><g><Pass><title>n</title></Pass></g></svg>', 'g', 'n', 'group'],
		['jsx', '<Icon />', 'Icon', 'n', 'graphics-document'],
		['jsx', '<Shape />', 'Shape', '', null],
		[
			'vue',
			'<template><Group><template #default><legend>n</legend></template></Group></template>',
			'Group',
			'n',
			'group',
		],
	])('%s: %s', async (language, code, selector, name, role) => {
		const [el] = await select(language, code, selector, pretenders);
		expect([el!.getAccessibleName('1.3'), roleOf(el!)]).toStrictEqual([name, role]);
	});

	test('the options of a select in a label are those too', async () => {
		const code = '<label>a<input type="checkbox" /><select><Pass><option>b</option></Pass></select></label>';
		const [input] = await select('jsx', code, 'input', pretenders);
		expect(input!.getAccessibleName('1.3')).toBe('a b');
	});
});
