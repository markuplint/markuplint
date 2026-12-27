import type { CLIOptions } from './bootstrap.js';
import type * as CLIUtils from '@markuplint/cli-utils';

import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import { outputSummary } from './output.js';

// The real functions write no color without a terminal, so this could not fail. These name the color instead.
vi.mock('@markuplint/cli-utils', async importOriginal => {
	const original = await importOriginal<typeof CLIUtils>();
	const named = (name: string | number) => (text: string | number | null | undefined) => `[${name}]${text}`;
	return {
		...original,
		font: { ...original.font, red: named('red'), blue: named('blue') },
		xterm: named,
	};
});

const FILES = { checkedFileCount: 1, failedFileCount: 1, skippedFileCount: 0 };

describe('outputSummary', () => {
	beforeEach(() => {
		vi.spyOn(process.stderr, 'write').mockReturnValue(true);
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	const written = () =>
		vi
			.mocked(process.stderr.write)
			.mock.calls.map(([text]) => String(text))
			.join('');

	test.each([
		{ errorCount: 1, warningCount: 1, noticeCount: 1, color: '[red]' },
		{ errorCount: 0, warningCount: 1, noticeCount: 1, color: '[208]' },
		{ errorCount: 0, warningCount: 0, noticeCount: 1, color: '[blue]' },
	])('it has the color of the most severe: %j', ({ color, ...counts }) => {
		outputSummary({ ...FILES, ...counts }, { color: true } as CLIOptions);
		expect(written()).toContain(`${color}✖`);
	});

	test.each(['JSON', ' json ', 'GitHub', ' github '])('--format %j has none', format => {
		outputSummary({ ...FILES, errorCount: 1, warningCount: 0, noticeCount: 0 }, { format } as CLIOptions);
		expect(written()).toBe('');
	});
});
