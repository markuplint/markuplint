import { createJSDOMElement } from '@markuplint/test-tools';
import { describe, expect, test } from 'vitest';

import { getLabels } from './labeled-control.js';

/**
 * @param html - A `div` that has the labels and an element of the class `x`
 * @returns The `id` of each label that names the element of the class `x`, by `getLabels` and by the `labels` of the DOM
 */
function labelsOf(html: string) {
	const tree = createJSDOMElement(html, 'div');
	const control = tree.querySelector<HTMLInputElement>('.x');
	if (!control) {
		throw new TypeError(`No element of the class x: ${html}`);
	}
	const labels = getLabels(control, {
		getElementById: id => tree.querySelector(`[id="${id}"]`),
		getLabelsForId: id => [...tree.querySelectorAll(`label[for="${id}"]`)],
	});
	expect(labels.every(({ isKnown }) => isKnown)).toBe(true);
	return {
		labels: labels.map(({ label }) => label.id),
		dom: [...(control.labels ?? [])].map(label => label.id),
	};
}

describe('the labels of an element are those that the DOM has', () => {
	test.each<readonly [string, string, readonly string[]]>([
		['no label', '<div><input class="x"></div>', []],

		// The label that the element is in
		['the only control', '<div><label id="l">a<input class="x"></label></div>', ['l']],
		['a control deeper in the label', '<div><label id="l">a<b><i><input class="x"></i></b></label></div>', ['l']],
		['the first of two', '<div><label id="l">a<input class="x"><input></label></div>', ['l']],
		['the second of two', '<div><label id="l">a<input><input class="x"></label></div>', []],
		['after a deeper control', '<div><label id="l"><b><button></button></b><input class="x"></label></div>', []],
		['after a hidden input', '<div><label id="l">a<input type="HIDDEN"><input class="x"></label></div>', ['l']],
		['after a link', '<div><label id="l"><a href="a">a</a><input class="x"></label></div>', ['l']],
		['after a custom element', '<div><label id="l"><x-a></x-a><input class="x"></label></div>', ['l']],
		...['button', 'input', 'meter', 'output', 'progress', 'select', 'textarea'].map(
			name =>
				[`after ${name}`, `<div><label id="l"><${name}></${name}><input class="x"></label></div>`, []] as const,
		),
		[
			'the label refers to another element, and the one around it to none',
			'<div><label id="l"><label for="a">a<input class="x"></label></label></div>',
			['l'],
		],
		['the label refers to another element', '<div><label id="l" for="a">a<input class="x"></label></div>', []],
		['the label refers to nothing', '<div><label id="l" for="">a<input class="x"></label></div>', []],
		['a hidden input', '<div><label id="l">a<input class="x" type="hidden"></label></div>', []],
		['an element that takes no label', '<div><label id="l"><a href="a" class="x">a</a></label></div>', []],

		// The labels that refer to the element
		['a label that refers to it', '<div><label id="l" for="a">a</label><input class="x" id="a"></div>', ['l']],
		[
			'two labels that refer to it',
			'<div><label id="l" for="a"></label><input class="x" id="a"><label id="m" for="a"></label></div>',
			['l', 'm'],
		],
		[
			'the second that has the id',
			'<div><label id="l" for="a"></label><b id="a"></b><input class="x" id="a"></div>',
			[],
		],

		// Both
		[
			'a label before the one that it is in',
			'<div><label id="l" for="a"></label><label id="m"><input class="x" id="a"></label></div>',
			['l', 'm'],
		],
		[
			'a label after the one that it is in',
			'<div><label id="l"><input class="x" id="a"></label><label id="m" for="a"></label></div>',
			['l', 'm'],
		],
		[
			'a label that refers to it and holds it',
			'<div><label id="l" for="a"><input class="x" id="a"></label></div>',
			['l'],
		],
	])('%s', (_, html, expected) => {
		expect(labelsOf(html)).toStrictEqual({ labels: expected, dom: expected });
	});
});
