import { test, expect, vi } from 'vitest';

import { getFile } from './ml-file/index.js';
import { resolveParser } from './resolve-parser.js';
import { Parser } from '@markuplint/parser-utils';

vi.mock('markuplint-angular-parser', () => {
	return {
		default: {
			parser: new (class extends Parser {})(),
		},
	};
});

test('resolveParser reads every flag of a key in the form of a regular expression literal', async () => {
	const { parserModName, matched } = await resolveParser(getFile('angular.html'), {
		'/^ANGULAR\\p{Po}HTML$/iu': 'markuplint-angular-parser',
	});
	expect(parserModName).toBe('markuplint-angular-parser');
	expect(matched).toBe(true);
});

test('resolveParser', async () => {
	// @ts-expect-error
	// eslint-disable-next-line import-x/no-unresolved
	const mod = await import('markuplint-angular-parser');
	const { parser, parserModName, matched } = await resolveParser(getFile('angular.html'), {
		'.html$': 'markuplint-angular-parser',
	});
	expect(parser.parse).toStrictEqual(mod.default.parser.parse);
	expect(parserModName).toBe('markuplint-angular-parser');
	expect(matched).toBe(true);
});
