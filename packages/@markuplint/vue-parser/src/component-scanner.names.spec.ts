import { expect, test } from 'vitest';

import { componentScanner } from './component-scanner.js';

const scan = (source: string) => componentScanner.scanComponent(`<template>${source}</template>`);

test('a root that only SVG has is of SVG', () => {
	expect(scan('<g fill="red"><slot /></g>')).toMatchObject({ rootElement: 'g', namespace: 'svg' });
	expect(scan('<div><slot /></div>')).toMatchObject({ rootElement: 'div', namespace: undefined });
});

test.each([`<component is="p" class="a">x</component>`, `<component :is="'p'" class="a">x</component>`])(
	'the root of %s has the name of the string, which is not an attribute',
	source => {
		const attrs = [{ name: 'class', value: 'a' }];
		expect(scan(source)).toMatchObject({
			rootElement: 'p',
			attrs,
			roots: [{ element: 'p', attrs, contents: [{ text: 'x' }] }],
		});
	},
);

test('an element in the root has the name of the string', () => {
	expect(scan('<div><component is="p" id="a" /></div>')?.roots).toStrictEqual([
		{ element: 'div', contents: [{ element: 'p', attrs: [{ name: 'id', value: 'a' }] }] },
	]);
});

test('the white space in a pre that has its name from a string is not kept, as in no pre', () => {
	const inDiv = scan('<div>\n a\n  b</div>')?.roots?.[0];
	const inPre = scan('<component is="pre">\n a\n  b</component>')?.roots?.[0];
	expect(inPre).toStrictEqual({ ...inDiv, element: 'pre' });
	expect(scan('<pre>\n a\n  b</pre>')?.roots?.[0]).not.toStrictEqual({ ...inDiv, element: 'pre' });
});

test('an element that has the name `slot` from a string is not the place of what is given', () => {
	const result = scan('<div><component is="slot" /></div>');
	expect(result?.hasSlots).toBe(false);
	expect(result?.roots).toStrictEqual([{ element: 'div', contents: [{ element: 'slot' }] }]);
});
