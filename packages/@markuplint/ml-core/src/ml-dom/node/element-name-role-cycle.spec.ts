import { getComputedRole } from '@markuplint/ml-spec';
import { describe, expect, test } from 'vitest';

import { createTestDocument } from '../../test/index.js';

/**
 * An `aside` in an `article` is `complementary` with a name and `generic` without one. An `input` in it is an `option` of
 * the `listbox` around it only when it is `generic`, and only what is not an `option` gives its value to a name.
 *
 * @see https://w3c.github.io/html-aam/#el-aside
 * @see https://w3c.github.io/accname/#comp_embedded_control
 */
describe('names and roles that depend on each other', () => {
	const code =
		'<article><div role="listbox" id="l">' +
		'<aside aria-labelledby="l"><input role="option" value="v"></aside>' +
		'<form><textarea role="option">t</textarea></form>' +
		'</div></article>';

	const read = (reversed: boolean) => {
		const doc = createTestDocument(code);
		const elements = [...doc.querySelectorAll('aside, input')];
		const answers = (reversed ? elements.toReversed() : elements).map(
			el =>
				`${el.localName} ${getComputedRole(doc.specs, el, '1.3').role?.name} "${el.getAccessibleName('1.3')}"`,
		);
		return reversed ? answers.toReversed() : answers;
	};

	test.each([false, true])('agree, whichever is asked first (reversed: %j)', reversed => {
		expect(read(reversed)).toStrictEqual(['aside complementary "v t"', 'input undefined ""']);
	});

	test('agree in a long chain, whichever is asked first', () => {
		// Each `aside` is named by the content of the ones beside it, and only the first one by a text
		const length = 12;
		const items = Array.from(
			{ length },
			(_, i) =>
				`<aside aria-labelledby="${i === 0 ? 't ' : ''}w${i + 1} w${i - 1}">` +
				`<div id="w${i}"><input role="option" value="v${i}"></div></aside>`,
		).join('');
		const readNames = (reversed: boolean) => {
			const doc = createTestDocument(`<article><div role="listbox"><p id="t">T</p>${items}</div></article>`);
			const elements = [...doc.querySelectorAll('aside')];
			const names = (reversed ? elements.toReversed() : elements).map(el => el.getAccessibleName('1.3'));
			return reversed ? names.toReversed() : names;
		};
		const expected = Array.from({ length }, (_, i) =>
			[i === 0 && 'T', i + 1 < length && `v${i + 1}`, i > 0 && `v${i - 1}`].filter(Boolean).join(' '),
		);
		expect(readNames(false)).toStrictEqual(expected);
		expect(readNames(true)).toStrictEqual(expected);
	});
});
