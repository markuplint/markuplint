import specs from '@markuplint/html-spec';
import { createJSDOMElement } from '@markuplint/test-tools';
import { describe, expect, test } from 'vitest';

import { getAttrSpecsByNames } from '../../index.js';

import { ariaSpecs } from './aria-specs.js';
import { getNativeStateValue } from './native-state.js';

const ariaChecked = ariaSpecs(specs, '1.3').props.find(spec => spec.name === 'aria-checked')!;

describe('getNativeStateValue', () => {
	test('the condition of the attribute in @markuplint/html-spec is the one of the state', () => {
		const attr = getAttrSpecsByNames('input', null, specs)?.find(spec => spec.name === 'defaultindeterminate');
		expect(attr?.condition).toBe("[type='checkbox' i]");
	});

	test.each([
		['<input type="checkbox" defaultindeterminate>', 'switch', 'false'],
		['<input type="CHECKBOX" defaultindeterminate>', 'checkbox', 'mixed'],
		['<input type="checkbox" defaultindeterminate>', 'menuitemcheckbox', 'mixed'],
		['<input type="checkbox" defaultindeterminate>', 'option', 'false'],
		['<input type="checkbox" switch defaultindeterminate>', 'checkbox', 'false'],
		['<input type="radio" defaultindeterminate>', 'radio', 'false'],
		['<input type="checkbox">', 'checkbox', 'false'],
		['<input type="CHECKBOX" role="switch">', 'switch', 'false'],
		['<input type="checkbox" checked>', 'checkbox', null],
		['<input type="checkbox" indeterminate>', 'checkbox', 'false'],
		['<input type="text">', 'textbox', null],
	])('%s as %s', (html, role, expected) => {
		const el = createJSDOMElement(html);
		expect(getNativeStateValue(el, ariaChecked, role)).toBe(expected);
	});

	test('only aria-checked is given', () => {
		const el = createJSDOMElement('<input type="checkbox" defaultindeterminate>');
		const other = ariaSpecs(specs, '1.3').props.find(spec => spec.name === 'aria-disabled')!;
		expect(getNativeStateValue(el, other, 'checkbox')).toBeNull();
	});
});
