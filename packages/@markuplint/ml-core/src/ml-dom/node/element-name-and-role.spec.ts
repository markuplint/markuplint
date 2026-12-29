import type { MLParser } from '@markuplint/ml-ast';
import type { Pretender } from '@markuplint/ml-config';
import type { MLMLSpec } from '@markuplint/ml-spec';

import htmlSpec from '@markuplint/html-spec';
import { getAriaOwner, getComputedRole, getUnknownARIAConditions } from '@markuplint/ml-spec';
import { describe, expect, test, vi } from 'vitest';

import { createTestDocument } from '../../test/index.js';

import { MLElement } from './element.js';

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

describe('many elements that are named by an element that holds them all', () => {
	/** How many times the children of an element are read to tell the names and the roles of all */
	async function countReads(code: string) {
		const elements = await select('html', code, '*');
		const read = vi.spyOn(MLElement.prototype, 'getAssignedNodes');
		try {
			for (const el of elements) {
				getUnknownARIAConditions(el.ownerMLDocument.specs, el);
				roleOf(el);
				el.getAccessibleName('1.3');
			}
			return read.mock.calls.length;
		} finally {
			read.mockRestore();
		}
	}

	const fill = (n: number, one: string) => `<main id="x">${one.repeat(n)}a</main>`;

	test.each<readonly [string, (n: number) => string]>([
		['section', n => fill(n, '<section aria-labelledby="x"><h2>a</h2></section>')],
		['form', n => fill(n, '<form aria-labelledby="x">a</form>')],
		['img with an empty alt', n => fill(n, '<img alt="" aria-labelledby="x">')],
		['img without an alt', n => fill(n, '<img src="a" aria-labelledby="x">')],
		['aside', n => `<article>${fill(n, '<aside aria-labelledby="x">a</aside>')}</article>`],
		['section with a role', n => fill(n, '<section role="group" aria-labelledby="x">a</section>')],
		['section with the role none', n => fill(n, '<section role="none" aria-labelledby="x">a</section>')],
		[
			'section with the role of a control',
			n => fill(n, '<section role="combobox" aria-labelledby="x">a</section>'),
		],
		['img with the role of a control', n => fill(n, '<img role="combobox" src="a" aria-labelledby="x">')],
		[
			'section that holds the role none',
			n => fill(n, '<section aria-labelledby="x"><p role="none">a</p></section>'),
		],
		['section that holds a li', n => fill(n, '<section aria-labelledby="x"><li role="none">a</li></section>')],
		['section that holds a control', n => fill(n, '<section aria-labelledby="x"><input value="a"></section>')],
		[
			'aside that holds the role none',
			n => `<article>${fill(n, '<aside aria-labelledby="x"><p role="none">a</p></aside>')}</article>`,
		],
		['nested section', n => `${'<section id="x" aria-labelledby="x">'.repeat(n)}a${'</section>'.repeat(n)}`],
		[
			'nested section with the role none',
			n => `${'<section id="x" role="none" aria-labelledby="x">'.repeat(n)}a${'</section>'.repeat(n)}`,
		],
		[
			'nested section with a role that has to be in another one',
			n => `${'<section id="x" role="row" aria-labelledby="x">'.repeat(n)}a${'</section>'.repeat(n)}`,
		],
		[
			'li in an aside in a list',
			n =>
				`<article><ul id="x">${'<aside aria-labelledby="x"><li role="none">a</li></aside>'.repeat(n)}</ul></article>`,
		],
		[
			'aside that holds an option',
			n =>
				`<article><div role="listbox" id="x">${'<aside aria-labelledby="x"><div role="option">a</div></aside>'.repeat(n)}</div></article>`,
		],
		[
			'nested aside that holds a li',
			n =>
				`<article><ul id="x">${'<aside aria-labelledby="x"><li role="none">a</li>'.repeat(n)}${'</aside>'.repeat(n)}</ul></article>`,
		],
		[
			'nested aside that holds a listitem',
			n =>
				`<article><ul id="x">${'<aside aria-labelledby="x"><p role="listitem">a</p>'.repeat(n)}${'</aside>'.repeat(n)}</ul></article>`,
		],
		[
			'aside in an element whose role depends on what it holds',
			n =>
				`<article><div role="listbox" id="x"><fieldset role="none">${'<aside aria-labelledby="x">a</aside>'.repeat(n)}</fieldset></div></article>`,
		],
		[
			'aside that holds an option, in an element that has the role none',
			n =>
				`<article><div role="listbox" id="x">${'<fieldset role="none"><aside aria-labelledby="x"><i role="option">a</i></aside></fieldset>'.repeat(n)}</div></article>`,
		],
		[
			'section that holds an aria-owns, and the aside that it owns',
			n => {
				const ids = Array.from({ length: n }, (_, i) => `o${i}`);
				const owners = ids.map(id => `<section aria-labelledby="x"><ul aria-owns="${id}"></ul></section>`);
				const owned = ids.map(id => `<aside aria-labelledby="x" id="${id}"><li role="none">a</li></aside>`);
				return `<article><main id="x">${[...owners, ...owned].join('')}</main></article>`;
			},
		],
	])('%s: the time does not double with each', async (_, codeOf) => {
		const least = await countReads(codeOf(6));
		expect(least).toBeGreaterThan(0);
		// Each name is the text of all, so it grows with the square, or with the cube where the elements are nested
		expect(await countReads(codeOf(12))).toBeLessThanOrEqual(least * 8);
		expect(await countReads(codeOf(24))).toBeLessThanOrEqual(least * 64);
	});

	test('the names and the roles', async () => {
		const code = fill(3, '<section aria-labelledby="x"><h2>b</h2></section><section></section>');
		const sections = await select('html', code, 'section');
		expect(sections.map(el => [roleOf(el), el.getAccessibleName('1.3')])).toStrictEqual(
			Array.from({ length: 3 }, () => [
				['region', 'b b b a'],
				[null, ''],
			]).flat(),
		);
	});
});

describe('a name is computed without the names that do not change it', () => {
	test.each([
		// Whether its role allows a name from the content
		['<button><section>a</section></button>', 'a'],
		['<button><form>a</form></button>', 'a'],
		// Whether it is a control, or presentational
		['<button><img src="a" alt="a"></button>', 'a'],
		['<button aria-labelledby="x">b</button><div id="x"><section>a</section><img src="a" alt="c"></div>', 'a c'],
	])('%s', async (code, name) => {
		const [button] = await select('html', code, 'button');
		const read = vi.spyOn(MLElement.prototype, 'getAccessibleName');
		try {
			expect(button!.getAccessibleName('1.3')).toBe(name);
			expect(read).toHaveBeenCalledOnce();
		} finally {
			read.mockRestore();
		}
	});

	test('whether the markup decides the conditions of the role', async () => {
		const [section] = await select(
			'html',
			'<main id="x"><section aria-labelledby="x">a</section></main>',
			'section',
		);
		const read = vi.spyOn(MLElement.prototype, 'getAccessibleName');
		try {
			expect(getUnknownARIAConditions(section!.ownerMLDocument.specs, section!)).toStrictEqual([]);
			expect(read).not.toHaveBeenCalled();
		} finally {
			read.mockRestore();
		}
	});
});

describe('an aria-owns whose owner is in an element with a role that is read from the ancestors', () => {
	const owns = '<ul aria-owns="o"></ul>';

	test.each([
		// The children of a `menuitem` are not those of the table: a `td` in it asks for the role of the table
		[`<table id="o" role="menuitem"><tr><td>${owns}</td></tr></table>`, false],
		[`<table id="o" role="menuitem"><fieldset><td>${owns}</td></fieldset></table>`, false],
		[`<table role="menuitem"><tr><td>${owns}</td></tr></table><li id="o"></li>`, true],
		[`<table role="button"><tr><td>${owns}</td></tr></table><li id="o"></li>`, false],
	])('%s', async (code, isOwned) => {
		for (const first of ['owner', 'role'] as const) {
			const elements = await select('html', code, '*');
			const owned = elements.find(el => el.id === 'o')!;
			const roles = first === 'role' ? elements.map(roleOf) : null;
			const owner = getAriaOwner(owned, owned.ownerMLDocument.specs, '1.3');
			expect(owner?.localName ?? null).toBe(isOwned ? 'ul' : null);
			expect(roles ?? elements.map(roleOf)).toStrictEqual(elements.map(roleOf));
		}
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
