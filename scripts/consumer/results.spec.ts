import { describe, expect, test } from 'vitest';

import { compare, componentsIn, violationsIn } from './results.ts';

function violation(ruleId: string, severity: string, filePath = '/t/Page.vue') {
	return { filePath, ruleId, severity, line: 4, message: `the message of ${ruleId}` };
}

describe('the violations', () => {
	test('are the errors, by the name of the file', () => {
		const output = JSON.stringify([
			violation('permitted-contents', 'error'),
			violation('require-owned-elements', 'warning'),
			violation('permitted-contents', 'error', String.raw`C:\t\Page.tsx`),
		]);
		expect(violationsIn(output)).toStrictEqual(['Page.vue permitted-contents 4', 'Page.tsx permitted-contents 4']);
	});

	test.each(['error', 'warning'])('have what was not found, when it is given as %s', severity => {
		expect(violationsIn(JSON.stringify([violation('config-error', severity)]))).toStrictEqual([
			'Page.vue config-error the message of config-error',
		]);
	});
});

test('the components have the elements that they are, written in either form', () => {
	const data = [
		{ selector: 'A', as: 'p' },
		{ selector: 'B', as: { element: 'ul', attrs: [] } },
	];
	expect(componentsIn(JSON.stringify({ version: '1', data }))).toStrictEqual(['A p', 'B ul']);
});

describe('the comparison', () => {
	test('has nothing to say of the same ones in another order', () => {
		expect(compare('it', ['a', 'b'], () => ['b', 'a'])).toStrictEqual([]);
	});

	test.each([
		['more', ['a', 'b', 'c']],
		['fewer', ['a']],
		['one twice', ['a', 'b', 'b']],
	])('says when there are %s', (_, found) => {
		expect(compare('it', ['a', 'b'], () => found)).toStrictEqual([
			`it found:\n${found.join('\n')}\nand not:\na\nb`,
		]);
	});

	test('says when markuplint printed no JSON', () => {
		expect(compare('it', [], () => violationsIn(''))).toStrictEqual([expect.stringMatching(/^it: SyntaxError/)]);
	});
});
