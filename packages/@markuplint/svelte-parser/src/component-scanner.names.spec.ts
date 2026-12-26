import { expect, test } from 'vitest';

import { componentScanner } from './component-scanner.js';

const scan = (source: string) => componentScanner.scanComponent(source);

test('a root that only SVG has is of SVG', () => {
	expect(scan('<g fill="red"><slot /></g>')).toMatchObject({ rootElement: 'g', namespace: 'svg' });
	expect(scan('<div><slot /></div>')).toMatchObject({ rootElement: 'div', namespace: undefined });
});

test.each([
	`<svelte:element this="p" class="a">x</svelte:element>`,
	`<svelte:element this={"p"} class="a">x</svelte:element>`,
])('the root of %s has the name of the string, which is not an attribute', source => {
	const attrs = [{ name: 'class', value: 'a' }];
	expect(scan(source)).toMatchObject({
		rootElement: 'p',
		attrs,
		roots: [{ element: 'p', attrs, contents: [{ text: 'x' }] }],
	});
});

test('an element in the root has the name of the string', () => {
	expect(scan('<div><svelte:element this="p" id="a" /></div>')?.roots).toStrictEqual([
		{ element: 'div', contents: [{ element: 'p', attrs: [{ name: 'id', value: 'a' }] }] },
	]);
});

test('the white space in a pre that has its name from a string is not kept, as in no pre', () => {
	const inDiv = scan('<div>\n a\n  b</div>')?.roots?.[0];
	const inPre = scan('<svelte:element this="pre">\n a\n  b</svelte:element>')?.roots?.[0];
	expect(inPre).toStrictEqual({ ...inDiv, element: 'pre' });
	expect(scan('<pre>\n a\n  b</pre>')?.roots?.[0]).not.toStrictEqual({ ...inDiv, element: 'pre' });
});

test('an element that has the name `slot` from a string is not the place of what is given', () => {
	const result = scan('<div><svelte:element this="slot" /></div>');
	expect(result?.hasSlots).toBe(false);
	expect(result?.roots).toStrictEqual([{ element: 'div', contents: [{ element: 'slot' }] }]);
});
