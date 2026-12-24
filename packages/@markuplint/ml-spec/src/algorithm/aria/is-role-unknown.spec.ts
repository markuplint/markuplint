import specs from '@markuplint/html-spec';
import { createJSDOMElement } from '@markuplint/test-tools';
import { describe, expect, test } from 'vitest';

import { isRoleUnknown } from './is-role-unknown.js';

/** The innermost of the elements, each in the one before it */
function innermostOf(...names: readonly string[]) {
	const { ownerDocument } = createJSDOMElement('<p></p>');
	const elements = names.map(name => ownerDocument.createElement(name));
	for (const [i, element] of elements.entries()) {
		elements[i - 1]?.append(element);
	}
	return elements.at(-1)!;
}

describe('a cell', () => {
	test.each([
		[true, ['td']],
		[true, ['tr', 'td']],
		[true, ['tr', 'th']],
		[true, ['tbody', 'tr', 'td']],
		[false, ['table', 'tr', 'td']],
		[false, ['table', 'thead', 'tr', 'th']],
		[false, ['div', 'tr', 'td']],
		[false, ['tr']],
	])('is of a table that is not told: %s (%s)', (isUnknown, names) => {
		expect(isRoleUnknown(specs, innermostOf(...names))).toBe(isUnknown);
	});

	test('has the role that is written', () => {
		const cell = innermostOf('tr', 'td');
		cell.setAttribute('role', 'gridcell');
		expect(isRoleUnknown(specs, cell)).toBe(false);
	});
});
