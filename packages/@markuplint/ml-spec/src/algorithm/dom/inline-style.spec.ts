import { createJSDOMElement as c } from '@markuplint/test-tools';
import { expect, test } from 'vitest';

import { isDisplayNoneByMarkup } from './inline-style.js';

test('A semicolon in url() does not hide display: none', () => {
	const el = c(
		'<button><span style="display:none;background:url(data:image/png;base64,AA==)">Name</span></button>',
	).firstElementChild!;
	expect(isDisplayNoneByMarkup(el)).toBe(true);
});

test('A semicolon in a quoted string does not hide display: none', () => {
	const el = c(
		'<button><span style="content:\'a;b\';display:none">Name</span></button>',
	).firstElementChild!;
	expect(isDisplayNoneByMarkup(el)).toBe(true);
});

test('A semicolon outside parentheses and strings still separates declarations', () => {
	const el = c('<span style="background:url(data:image/png;base64,AA==);display:block">Name</span>');
	expect(isDisplayNoneByMarkup(el)).toBe(false);
});
