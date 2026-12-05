import { describe, test, expect } from 'vitest';

import { createTestDocument, createTestElement } from './test/index.js';

// `querySelector` does not look into the content of a `template` element, so the heading is found in the node list
const headingIn = (document: ReturnType<typeof createTestDocument>) => {
	const h1 = document.nodeList.find(node => node.nodeName === 'H1');
	if (!h1?.is(h1.ELEMENT_NODE)) {
		throw new Error('The document has no h1 element');
	}
	return h1;
};

const jsx = async () => ({ parser: await import('@markuplint/jsx-parser') });

describe(':heading() on the elements of markuplint', () => {
	test('matches the level that headingoffset gives', () => {
		const document = createTestDocument('<section headingoffset="1"><h1>a</h1></section>');
		const h1 = headingIn(document);
		expect(h1.matches(':heading(2)')).toBe(true);
		expect(h1.matches(':heading(1)')).toBe(false);
	});

	test('does not count the offset of an element outside the content of a template', () => {
		const document = createTestDocument('<div headingoffset="3"><template><h1>a</h1></template></div>');
		const h1 = headingIn(document);
		expect(h1.matches(':heading(1)')).toBe(true);
	});

	test('counts the offset of the host of a declarative shadow root', () => {
		const document = createTestDocument(
			'<section headingoffset="1"><template shadowrootmode="open"><h1>a</h1></template></section>',
		);
		const h1 = headingIn(document);
		expect(h1.matches(':heading(2)')).toBe(true);
	});

	test('matches a component that pretends to be a heading', async () => {
		const el = createTestElement('<Title />', {
			...(await jsx()),
			pretenders: [{ selector: 'Title', as: 'h2' }],
		});
		expect(el.matches(':heading(2)')).toBe(true);
	});

	test('counts the offset of the parent of a component that pretends to be a heading', async () => {
		const document = createTestDocument('<section headingoffset="1"><Title /></section>', {
			...(await jsx()),
			pretenders: [{ selector: 'Title', as: 'h2' }],
		});
		expect(document.querySelector('Title')?.matches(':heading(3)')).toBe(true);
	});

	test('does not match a component whose name is a heading in another case', async () => {
		const el = createTestElement('<H1 />', await jsx());
		expect(el.matches(':heading')).toBe(false);
	});
});
