import type { Translator } from '@markuplint/i18n';

import { translator } from '@markuplint/i18n';
import { i18n } from 'markuplint';
import { describe, test, expect, beforeAll } from 'vitest';

import { __createMessageValueExpected, createMessageValueExpected } from './create-message.js';

let t: Translator;
let tJa: Translator;

beforeAll(() => {
	t = translator(i18n('en'));
	tJa = translator(i18n('ja'));
});

describe('locale ja', () => {
	const position = { matched: false, length: 1, offset: 0, line: 1, column: 1 } as const;

	test('an extra token that is also a keyword is shown as written', () => {
		expect(__createMessageValueExpected(tJa, 'A', '', { ref: 'REF', raw: 'list', reason: 'extra-token' })).toBe(
			'余計なトークンが発見されました 「list」 (REF)',
		);
	});

	test('the values of an enumeration are shown as written', () => {
		expect(
			createMessageValueExpected(
				tJa,
				'属性「x」',
				{ enum: ['list', 'time'] },
				{ ...position, reason: 'doesnt-exist-in-enum', raw: 'x', ref: 'REF' },
			),
		).toBe('属性「x」は「list」「time」のいずれかである必要があります (REF)');
	});

	test('a CSS syntax is shown as written', () => {
		expect(
			createMessageValueExpected(tJa, '属性「x」', '<length>', {
				...position,
				reason: 'syntax-error',
				raw: 'x',
				ref: 'REF',
				expects: [{ type: 'syntax', value: '<length>' }],
			}),
		).toBe('属性「x」はCSS構文として「<length>」である必要があります (REF)');
	});

	test('a constant that is also a keyword is shown as written', () => {
		expect(
			createMessageValueExpected(
				tJa,
				'属性「x」',
				{ enum: ['list'] },
				{
					...position,
					reason: 'unexpected-token',
					raw: 'x',
					ref: 'REF',
					expects: [
						{ type: 'const', value: 'list' },
						{ type: 'const', value: 'time' },
					],
				},
			),
		).toBe('期待されない文字を含んでいます。属性「x」は「list」「time」のいずれかである必要があります (REF)');
	});
});

describe('doesnt-exist-in-enum', () => {
	test('expects: without, partName: without', () => {
		expect(
			__createMessageValueExpected(t, 'A', '', {
				ref: 'REF',
				raw: 'RAW',
				reason: 'doesnt-exist-in-enum',
			}),
		).toBe(' (REF)');
	});

	test('expects: without, partName: with', () => {
		expect(
			__createMessageValueExpected(t, 'A', '', {
				ref: 'REF',
				raw: 'RAW',
				reason: 'doesnt-exist-in-enum',
				partName: 'C',
			}),
		).toBe(' (REF)');
	});

	test('expects: with, partName: without', () => {
		expect(
			__createMessageValueExpected(t, 'A', 'B', {
				ref: 'REF',
				raw: 'RAW',
				reason: 'doesnt-exist-in-enum',
			}),
		).toBe('A expects B (REF)');
	});

	test('expects: with, partName: with', () => {
		expect(
			__createMessageValueExpected(t, 'A', 'B', {
				ref: 'REF',
				raw: 'RAW',
				reason: 'doesnt-exist-in-enum',
				partName: 'C',
			}),
		).toBe('the C part of A expects B (REF)');
	});
});

describe('duplicated', () => {
	test('expects: without, partName: without', () => {
		expect(
			__createMessageValueExpected(t, 'A', '', {
				ref: 'REF',
				raw: 'RAW',
				reason: 'duplicated',
			}),
		).toBe('A is duplicated (REF)');
	});

	test('expects: without, partName: with', () => {
		expect(
			__createMessageValueExpected(t, 'A', '', {
				ref: 'REF',
				raw: 'RAW',
				reason: 'duplicated',
				partName: 'C',
			}),
		).toBe('the C part of A is duplicated (REF)');
	});

	test('expects: with, partName: without', () => {
		expect(
			__createMessageValueExpected(t, 'A', 'B', {
				ref: 'REF',
				raw: 'RAW',
				reason: 'duplicated',
			}),
		).toBe('A is duplicated. It expects B (REF)');
	});

	test('expects: with, partName: with', () => {
		expect(
			__createMessageValueExpected(t, 'A', 'B', {
				ref: 'REF',
				raw: 'RAW',
				reason: 'duplicated',
				partName: 'C',
			}),
		).toBe('the C part of A is duplicated. It expects B (REF)');
	});
});

describe('empty-token', () => {
	test('expects: without, partName: without', () => {
		expect(
			__createMessageValueExpected(t, 'A', '', {
				ref: 'REF',
				raw: 'RAW',
				reason: 'empty-token',
			}),
		).toBe('A must not be empty (REF)');
	});

	test('expects: without, partName: with', () => {
		expect(
			__createMessageValueExpected(t, 'A', '', {
				ref: 'REF',
				raw: 'RAW',
				reason: 'empty-token',
				partName: 'C',
			}),
		).toBe('the C part of A must not be empty (REF)');
	});

	test('expects: with, partName: without', () => {
		expect(
			__createMessageValueExpected(t, 'A', 'B', {
				ref: 'REF',
				raw: 'RAW',
				reason: 'empty-token',
			}),
		).toBe('A must not be empty. It expects B (REF)');
	});

	test('expects: with, partName: with', () => {
		expect(
			__createMessageValueExpected(t, 'A', 'B', {
				ref: 'REF',
				raw: 'RAW',
				reason: 'empty-token',
				partName: 'C',
			}),
		).toBe('the C part of A must not be empty. It expects B (REF)');
	});
});

describe('extra-token', () => {
	test('expects: without, partName: without', () => {
		expect(
			__createMessageValueExpected(t, 'A', '', {
				ref: 'REF',
				raw: 'RAW',
				reason: 'extra-token',
			}),
		).toBe('Found extra token "RAW" (REF)');
	});

	test('expects: without, partName: with', () => {
		expect(
			__createMessageValueExpected(t, 'A', '', {
				ref: 'REF',
				raw: 'RAW',
				reason: 'extra-token',
				partName: 'C',
			}),
		).toBe('Found extra C "RAW" (REF)');
	});

	test('expects: with, partName: without', () => {
		expect(
			__createMessageValueExpected(t, 'A', 'B', {
				ref: 'REF',
				raw: 'RAW',
				reason: 'extra-token',
			}),
		).toBe('Found extra token "RAW". A expects B (REF)');
	});

	test('expects: with, partName: with', () => {
		expect(
			__createMessageValueExpected(t, 'A', 'B', {
				ref: 'REF',
				raw: 'RAW',
				reason: 'extra-token',
				partName: 'C',
			}),
		).toBe('Found extra C "RAW". The C part of A expects B (REF)');
	});
});

describe('illegal-combination', () => {
	test('expects: without, partName: without', () => {
		expect(
			__createMessageValueExpected(t, 'A', '', {
				ref: 'REF',
				raw: 'RAW',
				reason: 'illegal-combination',
			}),
		).toBe('Found an illegal combination (REF)');
	});

	test('expects: without, partName: with', () => {
		expect(
			__createMessageValueExpected(t, 'A', '', {
				ref: 'REF',
				raw: 'RAW',
				reason: 'illegal-combination',
				partName: 'C',
			}),
		).toBe('Found an illegal combination (REF)');
	});

	test('expects: with, partName: without', () => {
		expect(
			__createMessageValueExpected(t, 'A', 'B', {
				ref: 'REF',
				raw: 'RAW',
				reason: 'illegal-combination',
			}),
		).toBe('Found an illegal combination. A expects B (REF)');
	});

	test('expects: with, partName: with', () => {
		expect(
			__createMessageValueExpected(t, 'A', 'B', {
				ref: 'REF',
				raw: 'RAW',
				reason: 'illegal-combination',
				partName: 'C',
			}),
		).toBe('Found an illegal combination. The C part of A expects B (REF)');
	});
});

describe('missing-comma', () => {
	test('expects: without, partName: without', () => {
		expect(
			__createMessageValueExpected(t, 'A', '', {
				ref: 'REF',
				raw: 'RAW',
				reason: 'missing-comma',
			}),
		).toBe('Missing a comma (REF)');
	});

	test('expects: without, partName: with', () => {
		expect(
			__createMessageValueExpected(t, 'A', '', {
				ref: 'REF',
				raw: 'RAW',
				reason: 'missing-comma',
				partName: 'C',
			}),
		).toBe('Missing a comma in the C part (REF)');
	});

	test('expects: with, partName: without', () => {
		expect(
			__createMessageValueExpected(t, 'A', 'B', {
				ref: 'REF',
				raw: 'RAW',
				reason: 'missing-comma',
			}),
		).toBe('Missing a comma. A expects B (REF)');
	});

	test('expects: with, partName: with', () => {
		expect(
			__createMessageValueExpected(t, 'A', 'B', {
				ref: 'REF',
				raw: 'RAW',
				reason: 'missing-comma',
				partName: 'C',
			}),
		).toBe('Missing a comma in the C part. It expects B (REF)');
	});
});

describe('missing-token', () => {
	test('expects: without, partName: without', () => {
		expect(
			__createMessageValueExpected(t, 'A', '', {
				ref: 'REF',
				raw: 'RAW',
				reason: 'missing-token',
			}),
		).toBe('Missing a token (REF)');
	});

	test('expects: without, partName: with', () => {
		expect(
			__createMessageValueExpected(t, 'A', '', {
				ref: 'REF',
				raw: 'RAW',
				reason: 'missing-token',
				partName: 'C',
			}),
		).toBe('Missing the C part. A needs the C part (REF)');
	});

	test('expects: with, partName: without', () => {
		expect(
			__createMessageValueExpected(t, 'A', 'B', {
				ref: 'REF',
				raw: 'RAW',
				reason: 'missing-token',
			}),
		).toBe('Missing a token. A needs B (REF)');
	});

	test('expects: with, partName: with', () => {
		expect(
			__createMessageValueExpected(t, 'A', 'B', {
				ref: 'REF',
				raw: 'RAW',
				reason: 'missing-token',
				partName: 'C',
			}),
		).toBe('Missing the C part. The C part of A needs B (REF)');
	});
});

describe('unexpected-comma', () => {
	test('expects: without, partName: without', () => {
		expect(
			__createMessageValueExpected(t, 'A', '', {
				ref: 'REF',
				raw: 'RAW',
				reason: 'unexpected-comma',
			}),
		).toBe('Found unexpected comma (REF)');
	});

	test('expects: without, partName: with', () => {
		expect(
			__createMessageValueExpected(t, 'A', '', {
				ref: 'REF',
				raw: 'RAW',
				reason: 'unexpected-comma',
				partName: 'C',
			}),
		).toBe('Found unexpected comma (REF)');
	});

	test('expects: with, partName: without', () => {
		expect(
			__createMessageValueExpected(t, 'A', 'B', {
				ref: 'REF',
				raw: 'RAW',
				reason: 'unexpected-comma',
			}),
		).toBe('Found unexpected comma. A expects B (REF)');
	});

	test('expects: with, partName: with', () => {
		expect(
			__createMessageValueExpected(t, 'A', 'B', {
				ref: 'REF',
				raw: 'RAW',
				reason: 'unexpected-comma',
				partName: 'C',
			}),
		).toBe('Found unexpected comma. The C part of A expects B (REF)');
	});
});

describe('unexpected-newline', () => {
	test('expects: without, partName: without', () => {
		expect(
			__createMessageValueExpected(t, 'A', '', {
				ref: 'REF',
				raw: 'RAW',
				reason: 'unexpected-newline',
			}),
		).toBe('Found unexpected newline (REF)');
	});

	test('expects: without, partName: with', () => {
		expect(
			__createMessageValueExpected(t, 'A', '', {
				ref: 'REF',
				raw: 'RAW',
				reason: 'unexpected-newline',
				partName: 'C',
			}),
		).toBe('Found unexpected newline (REF)');
	});

	test('expects: with, partName: without', () => {
		expect(
			__createMessageValueExpected(t, 'A', 'B', {
				ref: 'REF',
				raw: 'RAW',
				reason: 'unexpected-newline',
			}),
		).toBe('Found unexpected newline. A expects B (REF)');
	});

	test('expects: with, partName: with', () => {
		expect(
			__createMessageValueExpected(t, 'A', 'B', {
				ref: 'REF',
				raw: 'RAW',
				reason: 'unexpected-newline',
				partName: 'C',
			}),
		).toBe('Found unexpected newline. The C part of A expects B (REF)');
	});
});

describe('unexpected-space', () => {
	test('expects: without, partName: without', () => {
		expect(
			__createMessageValueExpected(t, 'A', '', {
				ref: 'REF',
				raw: 'RAW',
				reason: 'unexpected-space',
			}),
		).toBe('Found unexpected whitespace (REF)');
	});

	test('expects: without, partName: with', () => {
		expect(
			__createMessageValueExpected(t, 'A', '', {
				ref: 'REF',
				raw: 'RAW',
				reason: 'unexpected-space',
				partName: 'C',
			}),
		).toBe('Found unexpected whitespace (REF)');
	});

	test('expects: with, partName: without', () => {
		expect(
			__createMessageValueExpected(t, 'A', 'B', {
				ref: 'REF',
				raw: 'RAW',
				reason: 'unexpected-space',
			}),
		).toBe('Found unexpected whitespace. A expects B (REF)');
	});

	test('expects: with, partName: with', () => {
		expect(
			__createMessageValueExpected(t, 'A', 'B', {
				ref: 'REF',
				raw: 'RAW',
				reason: 'unexpected-space',
				partName: 'C',
			}),
		).toBe('Found unexpected whitespace. The C part of A expects B (REF)');
	});
});

describe('unexpected-token', () => {
	test('expects: without, partName: without', () => {
		expect(
			__createMessageValueExpected(t, 'A', '', {
				ref: 'REF',
				raw: 'RAW',
				reason: 'unexpected-token',
			}),
		).toBe('It includes unexpected characters (REF)');
	});

	test('expects: without, partName: with', () => {
		expect(
			__createMessageValueExpected(t, 'A', '', {
				ref: 'REF',
				raw: 'RAW',
				reason: 'unexpected-token',
				partName: 'C',
			}),
		).toBe('the C part includes unexpected characters (REF)');
	});

	test('expects: with, partName: without', () => {
		expect(
			__createMessageValueExpected(t, 'A', 'B', {
				ref: 'REF',
				raw: 'RAW',
				reason: 'unexpected-token',
			}),
		).toBe('It includes unexpected characters. A expects B (REF)');
	});

	test('expects: with, partName: with', () => {
		expect(
			__createMessageValueExpected(t, 'A', 'B', {
				ref: 'REF',
				raw: 'RAW',
				reason: 'unexpected-token',
				partName: 'C',
			}),
		).toBe('the C part includes unexpected characters. It expects B (REF)');
	});
});

describe('out-of-range-length-digit', () => {
	test('expects: without, partName: without', () => {
		expect(
			__createMessageValueExpected(t, 'A', '', {
				ref: 'REF',
				raw: 'RAW',
				reason: { type: 'out-of-range-length-digit', gte: 4 },
			}),
		).toBe('A expects four or more digits (REF)');
	});

	test('expects: without, partName: with', () => {
		expect(
			__createMessageValueExpected(t, 'A', '', {
				ref: 'REF',
				raw: 'RAW',
				reason: { type: 'out-of-range-length-digit', gte: 4 },
				partName: 'C',
			}),
		).toBe('the C part of A expects four or more digits (REF)');
	});

	test('expects: with, partName: without', () => {
		expect(
			__createMessageValueExpected(t, 'A', 'B', {
				ref: 'REF',
				raw: 'RAW',
				reason: { type: 'out-of-range-length-digit', gte: 4 },
			}),
		).toBe('A expects four or more digits and B (REF)');
	});

	test('expects: with, partName: with', () => {
		expect(
			__createMessageValueExpected(t, 'A', 'B', {
				ref: 'REF',
				raw: 'RAW',
				reason: { type: 'out-of-range-length-digit', gte: 4 },
				partName: 'C',
			}),
		).toBe('the C part of A expects four or more digits and B (REF)');
	});
});

describe('out-of-range-length-list', () => {
	test.each([
		[2, 3, 'the content of the list expects two to three items (REF)'],
		[2, 2, 'the content of the list expects two items (REF)'],
		[1, 1, 'the content of the list expects one item (REF)'],
		[0, 1, 'the content of the list expects at most one item (REF)'],
		[0, 3, 'the content of the list expects at most three items (REF)'],
	])('%i to %i', (gte, lte, message) => {
		expect(
			__createMessageValueExpected(t, 'A', '', {
				ref: 'REF',
				raw: 'RAW',
				reason: { type: 'out-of-range-length-list', gte, lte },
				partName: 'the content of the list',
			}),
		).toBe(message);
	});
});

describe('the content of a list', () => {
	const list = 'the content of the list';

	// The first sentence of a message is left as it is: the rule's context capitalizes it when it is reported.
	test.each([
		['extra-token', 'Found extra token "RAW". The content of the list expects B (REF)'],
		['missing-comma', 'Missing a comma in the content of the list. It expects B (REF)'],
		['missing-token', 'Missing a token. The content of the list needs B (REF)'],
		['unexpected-token', 'the content of the list includes unexpected characters. It expects B (REF)'],
	] as const)('is named once, not as a part of itself: %s', (reason, message) => {
		expect(__createMessageValueExpected(t, 'A', 'B', { ref: 'REF', raw: 'RAW', reason, partName: list })).toBe(
			message,
		);
	});
});

describe('a token missing from a list', () => {
	test('with no expected value, is not what the list needs', () => {
		expect(
			__createMessageValueExpected(t, 'the content of the list', null, {
				ref: 'REF',
				raw: 'RAW',
				reason: 'missing-token',
				partName: 'the content of the list',
			}),
		).toBe('Missing a token (REF)');
	});
});

describe('a missing comma', () => {
	test('names a part that is not the content of a list as a part', () => {
		expect(
			__createMessageValueExpected(t, 'A', 'B', {
				ref: 'REF',
				raw: 'RAW',
				reason: 'missing-comma',
				partName: 'C',
			}),
		).toBe('Missing a comma in the C part. It expects B (REF)');
	});
});

describe('the sentences of a message', () => {
	test('each sentence after the first starts with a capital letter', () => {
		expect(
			__createMessageValueExpected(t, 'the "x" attribute', 'B', {
				ref: 'REF',
				raw: 'RAW',
				reason: 'unexpected-comma',
				candidate: 'C',
			}),
		).toBe('Found unexpected comma. The "x" attribute expects B. Did you mean "C"? (REF)');
	});

	test('the first sentence is left to the caller', () => {
		expect(
			__createMessageValueExpected(t, 'the "x" attribute', 'B', { ref: 'REF', raw: 'RAW', reason: 'typo' }),
		).toBe('the "x" attribute expects B (REF)');
	});

	test('a following sentence of a locale whose script has no case is left as it is', () => {
		expect(
			__createMessageValueExpected(tJa, '属性「x」', 'B', { ref: 'REF', raw: 'RAW', reason: 'unexpected-comma' }),
		).toBe('期待されないカンマが発見されました。属性「x」はBである必要があります (REF)');
	});

	test('a following sentence that starts with an untranslated lowercase word starts with a capital in any locale', () => {
		expect(
			__createMessageValueExpected(tJa, 'iframe', 'B', { ref: 'REF', raw: 'RAW', reason: 'unexpected-comma' }),
		).toBe('期待されないカンマが発見されました。IframeはBである必要があります (REF)');
	});
});

describe('a lone keyword is quoted as an item of a list is', () => {
	const position = { matched: false, length: 1, offset: 0, line: 1, column: 1 } as const;
	const enumOfOne = { ...position, reason: 'doesnt-exist-in-enum', raw: 'x', ref: 'REF' } as const;
	const constOfOne = {
		...position,
		reason: 'syntax-error',
		raw: 'x',
		ref: 'REF',
		expects: [{ type: 'const', value: 'media' }],
	} as const;
	const commonOfOne = {
		...position,
		reason: 'syntax-error',
		raw: 'x',
		ref: 'REF',
		expects: [{ type: 'common', value: 'integer' }],
	} as const;

	test('the only value of an enumeration', () => {
		expect(createMessageValueExpected(t, 'the "x" attribute', { enum: ['auto'] }, enumOfOne)).toBe(
			'the "x" attribute expects "auto" (REF)',
		);
		expect(createMessageValueExpected(tJa, '属性「x」', { enum: ['auto'] }, enumOfOne)).toBe(
			'属性「x」は「auto」である必要があります (REF)',
		);
	});

	test('the only expectation that is a constant', () => {
		expect(createMessageValueExpected(t, 'the "x" attribute', '<clock-value>', constOfOne)).toBe(
			'the "x" attribute expects "media" (REF)',
		);
		expect(createMessageValueExpected(tJa, '属性「x」', '<clock-value>', constOfOne)).toBe(
			'属性「x」は「media」である必要があります (REF)',
		);
	});

	test('a description is not quoted', () => {
		expect(createMessageValueExpected(t, 'the "x" attribute', '<clock-value>', commonOfOne)).toBe(
			'the "x" attribute expects integer (REF)',
		);
	});
});
