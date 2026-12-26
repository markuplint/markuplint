import { expect, test } from 'vitest';

import { parser } from './parser.js';

function read(code: string) {
	const { nodeList } = parser.parse(code);
	const start = nodeList.find(node => node.type === 'starttag');
	const end = nodeList.find(node => node.type === 'endtag');
	return {
		nodeName: start?.nodeName,
		writtenName: start?.writtenName,
		elementType: start?.elementType,
		namespace: start?.namespace,
		namedBy: start?.attributes.flatMap(attr => (attr.type === 'attr' && attr.namesElement ? [attr.name.raw] : [])),
		end: end && [end.nodeName, end.type === 'endtag' && end.writtenName],
	};
}

const HTML = 'http://www.w3.org/1999/xhtml';

test.each(['this="p"', "this='p'", 'this={"p"}', "this={'p'}"])('a string of %s is the name of the element', attr => {
	expect(read(`<svelte:element ${attr} class="a">a</svelte:element>`)).toStrictEqual({
		nodeName: 'p',
		writtenName: 'svelte:element',
		elementType: 'html',
		namespace: HTML,
		namedBy: ['this'],
		end: ['p', 'svelte:element'],
	});
});

test('a custom element', () => {
	expect(read('<svelte:element this="my-el" />')).toMatchObject({ nodeName: 'my-el', elementType: 'web-component' });
});

test('the compiler of Svelte takes the first part of a string with code in it', () => {
	expect(read('<svelte:element this="a{b}">a</svelte:element>')).toMatchObject({ nodeName: 'a' });
});

test.each(['this={tag}', 'this="{tag}"', 'this={`a${b}`}'])('the name is not known from %s', attr => {
	expect(read(`<svelte:element ${attr}>a</svelte:element>`)).toMatchObject({
		nodeName: 'svelte:element',
		writtenName: undefined,
		elementType: 'authored',
	});
});

test('another element does not have its name from `this`', () => {
	expect(read('<div this="p">a</div>')).toMatchObject({ nodeName: 'div', writtenName: undefined, namedBy: [] });
});
