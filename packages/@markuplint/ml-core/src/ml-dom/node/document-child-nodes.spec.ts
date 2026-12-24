import type { MLDocument } from './document.js';
import type { MLElement } from './element.js';
import type { MLParser } from '@markuplint/ml-ast';

import { describe, test, expect } from 'vitest';

import { createTestDocument } from '../../test/index.js';

const parsers = {
	alpine: () => import('@markuplint/alpine-parser'),
	astro: () => import('@markuplint/astro-parser'),
	erb: () => import('@markuplint/erb-parser'),
	jsx: () => import('@markuplint/jsx-parser'),
	pug: () => import('@markuplint/pug-parser'),
	svelte: () => import('@markuplint/svelte-parser'),
} satisfies Record<string, () => Promise<{ readonly parser: Readonly<MLParser> }>>;

function read(parent: MLDocument<any, any> | MLElement<any, any>) {
	const names = (nodes: Iterable<{ readonly nodeName: string }>) => [...nodes].map(node => node.nodeName);
	return {
		childNodes: names(parent.childNodes),
		children: names(parent.children),
		descendants: names(parent.querySelectorAll('*')),
	};
}

/**
 * A block is a child of the document as it is one of an element, and what is in the block is no child of either, unless
 * `childNodes` puts it in the place of the block.
 */
describe('a document has the child nodes that an element around the same code has', () => {
	test.each<readonly [keyof typeof parsers, string, readonly string[]]>([
		['svelte', '{#if a}<p>b</p>{/if}<i></i>', ['P', 'I']],
		['svelte', '{#if a}{#if b}<p>c</p>{/if}{:else}<u></u>{/if}<i></i>', ['P', 'U', 'I']],
		['svelte', '{#each a as b}<p>{#if b}<b></b>{/if}</p>{/each}', ['P', 'B']],
		['svelte', '{#await a}<p></p>{:then b}<i></i>{/await}', ['P', 'I']],
		['svelte', '{#key a}<p></p>{/key}', ['P']],
		['astro', '{a && <p></p>}<i></i>', ['P', 'I']],
		['astro', '{a.map(b => (b ? <p>{b && <b></b>}</p> : <u></u>))}', ['P', 'B', 'U']],
		['alpine', '<template x-if="a"><p></p></template><i></i>', ['P', 'I']],
		['erb', '<% if a %><p></p><% end %><i></i>', ['P', 'I']],
		['jsx', '<>{a && <p />}<i /></>', ['P', 'I']],
		['jsx', '<>{a.map(b => <p>{b && <b />}</p>)}</>', ['P', 'B']],
	])('%s: %s', async (language, code, descendants) => {
		const { parser } = await parsers[language]();
		const inDocument = read(createTestDocument(code, { parser }));
		expect(inDocument.descendants).toStrictEqual(descendants);
		const div = createTestDocument(`<div>${code}</div>`, { parser }).querySelector('div');
		expect(inDocument).toStrictEqual(read(div!));
	});

	test('pug', async () => {
		const { parser } = await parsers.pug();
		const lines = ['if a', '  p', '  each b in a', '    b', 'else', '  u', 'i'];
		const inDocument = read(createTestDocument(lines.join('\n'), { parser }));
		expect(inDocument.descendants).toStrictEqual(['P', 'B', 'U', 'I']);
		const code = ['div', ...lines.map(line => `  ${line}`)].join('\n');
		expect(inDocument).toStrictEqual(read(createTestDocument(code, { parser }).querySelector('div')!));
	});
});

test('a lookup in a document finds an element in nested blocks once', async () => {
	const { parser } = await parsers.svelte();
	const code = '{#if a}{#if b}<label for="c">n</label><input id="c">{/if}{/if}';
	const document = createTestDocument(code, { parser });
	expect(document.querySelectorAll('label[for]')).toHaveLength(1);
	expect(document.querySelector('input')?.getAccessibleName('1.3')).toBe('n');
});

test('an element in a block at the top level is a child of the document for a selector, as it is one of an element', async () => {
	const { parser } = await parsers.svelte();
	const code = '{#if a}{#if b}<p><i></i></p>{/if}{/if}<i></i>';
	const document = createTestDocument(code, { parser });
	const div = createTestDocument(`<div>${code}</div>`, { parser }).querySelector('div');
	for (const parent of [document, div!]) {
		expect([...parent.querySelectorAll(':scope > p')].map(el => el.raw)).toStrictEqual(['<p>']);
		expect(parent.querySelectorAll(':scope > i')).toHaveLength(1);
		expect(parent.querySelectorAll(':scope i')).toHaveLength(2);
	}
});
