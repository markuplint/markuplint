import { describe, test, expect } from 'vitest';

import { asWholeDocument, elementOf } from '../element-of.js';

import {
	hasElementOfUnknownId,
	isUnknownValueAttr,
	isWrittenAttrUnknown,
	labelledbyMayReferToUnknownId,
	mayAttrBeSetByCode,
} from '@markuplint/ml-spec';

async function jsx(html: string, selector?: string) {
	return asWholeDocument(elementOf(html, selector, { parser: (await import('@markuplint/jsx-parser')).parser }));
}

describe('isUnknownValueAttr', () => {
	test('[has-unknown-id-001] is false for no attribute and for an attribute whose value is known', async () => {
		const el = await jsx('<div id="a"></div>');
		expect(isUnknownValueAttr(null)).toBe(false);
		expect(isUnknownValueAttr(el.getAttrNode('id'))).toBe(false);
	});

	test('[has-unknown-id-002] is true for a value that is not known', async () => {
		const el = await jsx('<div id={a}></div>');
		expect(isUnknownValueAttr(el.getAttrNode('id'))).toBe(true);
	});
});

describe('hasElementOfUnknownId', () => {
	test('[has-unknown-id-003] is false in a tree whose ids are all known', async () => {
		const el = await jsx('<div><h2 id="h"></h2><p></p></div>', 'p');
		expect(hasElementOfUnknownId(el)).toBe(false);
	});

	test('[has-unknown-id-004] is true for every element of the tree that has one, the one itself too', async () => {
		const div = await jsx('<div><h2 id={x}></h2><p></p></div>');
		const h2 = div.querySelector('h2')!;
		expect(hasElementOfUnknownId(div.querySelector('p')!)).toBe(true);
		expect(hasElementOfUnknownId(h2)).toBe(true);
		expect(hasElementOfUnknownId(div)).toBe(true);
	});

	test('[has-unknown-id-005] does not cross the boundary of the content of a template element', async () => {
		const div = await jsx('<div><template><h2 id={x}></h2><i></i></template><p></p></div>');

		// The tree of the content has it, and the tree that holds the `template` does not
		const content = div.querySelector('template')!.content!;
		expect(hasElementOfUnknownId(content.querySelector('i')!)).toBe(true);
		expect(hasElementOfUnknownId(div.querySelector('p')!)).toBe(false);
	});

	test('[has-unknown-id-006] is false for an element that is in no tree', async () => {
		// The `template` element that a declarative shadow root is attached to is in no tree
		const div = await jsx('<div><template shadowrootmode="open" id={x}></template></div>');
		const template = div.deepQuerySelectorAll('template')[0]!;
		expect(template.getRootNode()).toBe(template);
		expect(hasElementOfUnknownId(template)).toBe(false);
	});
});

describe('labelledbyMayReferToUnknownId', () => {
	test('[has-unknown-id-010] is false for an element with no aria-labelledby', async () => {
		const el = await jsx('<div><h2 id={h}></h2><img /></div>', 'img');
		expect(labelledbyMayReferToUnknownId(el)).toBe(false);
	});

	test('[has-unknown-id-011] is true for a value that is not known until it is rendered', async () => {
		const el = await jsx('<div><h2 id="h"></h2><img aria-labelledby={t} /></div>', 'img');
		expect(labelledbyMayReferToUnknownId(el)).toBe(true);
	});

	test('[has-unknown-id-012] is true for a token that refers to no element while the tree has an element of unknown id', async () => {
		const el = await jsx('<div><h2 id={h}></h2><img aria-labelledby="t" /></div>', 'img');
		expect(labelledbyMayReferToUnknownId(el)).toBe(true);
	});

	test('[has-unknown-id-013] is false for a token that refers to no element in a tree whose ids are all known', async () => {
		const el = await jsx('<div><h2 id="h"></h2><img aria-labelledby="t" /></div>', 'img');
		expect(labelledbyMayReferToUnknownId(el)).toBe(false);
	});

	test('[has-unknown-id-014] is false when every token refers to an element, even in a tree that has an element of unknown id', async () => {
		const el = await jsx('<div><h2 id={h}></h2><p id="p"></p><img aria-labelledby="p" /></div>', 'img');
		expect(labelledbyMayReferToUnknownId(el)).toBe(false);
	});

	test('[has-unknown-id-015] is false for a value of nothing but white space, which has no token', async () => {
		const el = await jsx('<div><h2 id={h}></h2><img aria-labelledby=" " /></div>', 'img');
		expect(labelledbyMayReferToUnknownId(el)).toBe(false);
	});

	test('[has-unknown-id-016] is true when one of the tokens refers to no element, and false when each refers to one', async () => {
		const html = (value: string) =>
			`<div><h2 id="a"></h2><h3 id="b"></h3><p id={x}></p><img aria-labelledby="${value}" /></div>`;
		expect(labelledbyMayReferToUnknownId(await jsx(html('a missing'), 'img'))).toBe(true);
		expect(labelledbyMayReferToUnknownId(await jsx(html('a b'), 'img'))).toBe(false);
	});

	test('[has-unknown-id-017] resolves a token in the tree of the element: the content of a template element is a tree of its own', async () => {
		// `h` is in the outer tree, so in the tree of the `img` the token refers to no element: the element
		// of unknown id in the same tree may be the one, and one in the outer tree may not
		const inContent = await jsx(
			'<div><h2 id="h"></h2><template><img aria-labelledby="h" /><p id={x}></p></template></div>',
		);
		expect(labelledbyMayReferToUnknownId(inContent.querySelector('template')!.content!.querySelector('img')!)).toBe(
			true,
		);

		const outer = await jsx('<div><h2 id={x}></h2><template><img aria-labelledby="h" /></template></div>');
		expect(labelledbyMayReferToUnknownId(outer.querySelector('template')!.content!.querySelector('img')!)).toBe(
			false,
		);
	});

	test('[has-unknown-id-018] is false for an element that is in no tree', async () => {
		// The `template` element that a declarative shadow root is attached to is in no tree
		const div = await jsx(
			'<div><h2 id={x}></h2><template shadowrootmode="open" aria-labelledby="t"></template></div>',
		);
		const template = div.deepQuerySelectorAll('template')[0]!;
		expect(template.getRootNode()).toBe(template);
		expect(labelledbyMayReferToUnknownId(template)).toBe(false);
	});
});

describe('isWrittenAttrUnknown and mayAttrBeSetByCode', () => {
	test('[has-unknown-id-019] an element of HTML tells every attribute', async () => {
		const el = await jsx('<div id="a"></div>');
		expect([
			isWrittenAttrUnknown(el, 'id'),
			mayAttrBeSetByCode(el, 'id'),
			isWrittenAttrUnknown(el, 'title'),
		]).toStrictEqual([false, false, false]);
	});

	test('[has-unknown-id-020] a value known only when it is rendered is not known', async () => {
		const el = await jsx('<div id={a}></div>');
		expect(isWrittenAttrUnknown(el, 'id')).toBe(true);
	});

	test('[has-unknown-id-021] a prop that the component may take for itself is not known', async () => {
		const el = await jsx('<Text id="a" as="div" />');
		expect(isWrittenAttrUnknown(el, 'id')).toBe(true);
	});

	test('[has-unknown-id-022] an attribute that code may set is not known where it is written, and may be set where it is not', async () => {
		const el = await jsx('<div id="a" {...props}></div>');
		expect([
			isWrittenAttrUnknown(el, 'id'),
			isWrittenAttrUnknown(el, 'title'),
			mayAttrBeSetByCode(el, 'title'),
		]).toStrictEqual([true, false, true]);
	});
});
