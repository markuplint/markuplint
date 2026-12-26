import { expect, test } from 'vitest';

import { parser } from './parser.js';

function read(code: string) {
	const { nodeList } = parser.parse(`<template>${code}</template>`);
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

test.each([
	['is="p"', 'is'],
	[`:is="'p'"`, ':is'],
	['v-bind:is="`p`"', 'v-bind:is'],
	[`:is.camel="'p'"`, ':is.camel'],
	[`.is="'p'"`, '.is'],
	[':is="&quot;p&quot;"', ':is'],
])('a string of %s is the name of the element', (attr, attrName) => {
	expect(read(`<component ${attr} class="a">a</component>`)).toStrictEqual({
		nodeName: 'p',
		writtenName: 'component',
		elementType: 'html',
		namespace: HTML,
		namedBy: [attrName],
		end: ['p', 'component'],
	});
});

test('the first of two gives the name', () => {
	expect(read('<component is="p" :is="tag" />')).toMatchObject({ nodeName: 'p' });
	expect(read('<component :is="tag" is="p" />')).toMatchObject({ nodeName: 'component' });
});

test('the element can be written with a capital', () => {
	expect(read('<Component is="p" />')).toMatchObject({ nodeName: 'p', writtenName: 'Component' });
});

test.each([
	['Foo', 'authored'],
	['foo-bar', 'web-component'],
])('%s is of the same type as an element that is written so', (name, elementType) => {
	expect(read(`<component is="${name}" />`)).toMatchObject({ nodeName: name, elementType });
	expect(read(`<${name} />`)).toMatchObject({ nodeName: name, elementType });
});

test.each([':is="tag"', ':is="`a${b}`"', ''])('the name is not known from `%s`', attr => {
	expect(read(`<component ${attr}>a</component>`)).toMatchObject({
		nodeName: 'component',
		writtenName: undefined,
		elementType: 'authored',
	});
});

test('another element does not have its name from `is`', () => {
	expect(read('<button is="p">a</button>')).toMatchObject({
		nodeName: 'button',
		writtenName: undefined,
		namedBy: [],
	});
});
