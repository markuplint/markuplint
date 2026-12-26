import { parser as astroParser } from '@markuplint/astro-parser';
import { parser as jsxParser } from '@markuplint/jsx-parser';
import { parser as svelteParser } from '@markuplint/svelte-parser';
import { parser as vueParser } from '@markuplint/vue-parser';
import { describe, test, expect } from 'vitest';

import { createTestDocument } from '../../test/index.js';

/**
 * > For other node types, textContent returns the concatenation of the textContent of every child node, excluding comments and processing instructions.
 *
 * @see https://dom.spec.whatwg.org/#dom-node-textcontent
 */
describe('Element#textContent', () => {
	test('does not include a comment', () => {
		const div = createTestDocument('<div>a<!-- c -->b</div>').querySelector('div');
		expect(div?.textContent).toBe('ab');
	});

	test('does not include a comment of a descendant', () => {
		const div = createTestDocument('<div>a<b>c<!-- d -->e</b><!-- f -->g</div>').querySelector('div');
		expect(div?.textContent).toBe('aceg');
	});

	test('is empty for an element that has only a comment', () => {
		const button = createTestDocument('<button aria-label="Close"><!-- Close --></button>').querySelector('button');
		expect(button?.textContent).toBe('');
	});
});

// What the code in braces writes is text of the page
describe('Element#textContent with code in braces', () => {
	test.each([
		['jsx', jsxParser, 'const x = <p>a{"b"}{/* c */}{y}<b>{"d"}</b></p>;'],
		['astro', astroParser, '<p>a{"b"}{/* c */}{y}<b>{"d"}</b></p>'],
		['svelte', svelteParser, '<p>a{"b"}{/* c */ null}{y}<b>{"d"}</b></p>'],
		['vue', vueParser, '<template><p>a{{ "b" }}{{ y }}<b>{{ "d" }}</b></p></template>'],
	])('has the text that is told (%s)', (_, parser, code) => {
		const p = createTestDocument(code, { parser }).querySelector('p');
		expect(p?.textContent).toBe('abd');
	});

	test('has that of the content of a template', () => {
		const code = 'const x = <div><template shadowrootmode="open">{"a"}</template></div>;';
		const div = createTestDocument(code, { parser: jsxParser }).querySelector('div');
		expect(div?.declarativeShadowRoot?.textContent).toBe('a');
	});

	test.each([
		['{"a"}', false],
		['{" "}', true],
		['{null}', true],
		['{y}', true],
	])('MLElement#isEmpty: an element that has %s only', (code, expected) => {
		const p = createTestDocument(`const x = <p>${code}</p>;`, { parser: jsxParser }).querySelector('p');
		expect(p?.isEmpty()).toBe(expected);
	});
});

test.each([
	['astro', astroParser, '<ul>{list.map(x => <></>)}</ul>'],
	['svelte', svelteParser, '<ul>{#each xs as x}{/each}</ul>'],
])('MLElement#isEmpty: an element with a loop that has nothing in it (%s)', (_, parser, code) => {
	const ul = createTestDocument(code, { parser }).querySelector('ul');
	expect(ul?.isEmpty()).toBe(true);
});
