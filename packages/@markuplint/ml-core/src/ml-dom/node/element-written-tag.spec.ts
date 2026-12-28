import type { Pretender } from '@markuplint/ml-config';

import { describe, expect, test } from 'vitest';

import { createTestDocument } from '../../test/index.js';

const HTML = 'http://www.w3.org/1999/xhtml';
const SVG = 'http://www.w3.org/2000/svg';
const MATHML = 'http://www.w3.org/1998/Math/MathML';

/** The written tag of every element, in the order of the source */
async function writtenTags(code: string, language: string, as?: Pretender['as']) {
	const parser = await import(`@markuplint/${language}-parser`);
	const pretenders = as === undefined ? [] : [{ selector: 'x-a, foobar, Foo', as }];
	const { nodeList } = createTestDocument(code, { parser, pretenders });
	return nodeList.flatMap(node => (node.is(node.ELEMENT_NODE) ? [node.writtenTag] : []));
}

/** The tag of an element whose content is in its own namespace */
const tag = (localName: string, namespaceURI = HTML) => ({
	localName,
	namespaceURI,
	contentNamespaceURI: namespaceURI,
});

describe('MLElement#writtenTag', () => {
	test.each(['textarea', 'svg', { element: 'g', namespace: 'svg' }] as const)(
		'is of the tag of a component, whatever it stands for: %j',
		async as => {
			expect(await writtenTags('<x-a>a</x-a>', 'html', as)).toStrictEqual([tag('x-a')]);
			expect(await writtenTags('<Foo>a</Foo>', 'jsx', as)).toStrictEqual([tag('Foo')]);
		},
	);

	test('an element in a component that stands for an `svg` has the name and the namespace that the parser gives it', async () => {
		expect(await writtenTags('<foobar><LinearGradient></LinearGradient></foobar>', 'html', 'svg')).toStrictEqual([
			tag('foobar'),
			tag('lineargradient'),
		]);
	});

	test('the case of a name is folded as that of `localName` is', async () => {
		expect(await writtenTags('<DIV><svg><FOREIGNOBJECT></FOREIGNOBJECT></svg></DIV>', 'html')).toStrictEqual([
			tag('div'),
			tag('svg', SVG),
			tag('foreignObject', SVG),
		]);
	});

	test('the name that a string gives is none to a compiler, and is one to the HTML parser', async () => {
		expect(await writtenTags('<svelte:element this="p">a</svelte:element>', 'svelte')).toStrictEqual([
			tag('svelte:element'),
		]);
		expect(await writtenTags('#{"p"} a', 'pug')).toStrictEqual([tag('p')]);
	});

	test.each([
		['svg', SVG],
		['math', MATHML],
	])('the content of a `template` that patches into `%s` is in that namespace', async (name, namespace) => {
		expect(
			await writtenTags(`<${name}><?marker name="x"?></${name}><template for="x">a</template>`, 'html'),
		).toStrictEqual([
			{ localName: name, namespaceURI: namespace, contentNamespaceURI: namespace },
			{ localName: 'template', namespaceURI: HTML, contentNamespaceURI: namespace },
		]);
	});
});
