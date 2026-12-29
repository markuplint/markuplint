import type { CLIOptions } from '../cli/bootstrap.js';
import type * as CLIUtils from '@markuplint/cli-utils';
import type { Severity } from '@markuplint/ml-config';

import { describe, test, expect, vi } from 'vitest';

import { simpleReporter, standardReporter } from './index.js';

// The real functions write no color without a terminal, so `info` and `warning` would look the same here whatever the
// reporters do. These name the color instead.
vi.mock('@markuplint/cli-utils', async importOriginal => {
	const original = await importOriginal<typeof CLIUtils>();
	const named = (name: string | number) => (text: string | number | null | undefined) => `[${name}]${text}`;
	return {
		...original,
		font: { ...original.font, red: named('red'), blue: named('blue') },
		xterm: named,
	};
});

const options = { color: true } as CLIOptions;

function resultsOf(severity: string) {
	return {
		filePath: 'file.html',
		sourceCode: '<a>',
		fixedCode: '<a>',
		status: 'processed' as const,
		violations: [
			{ severity: severity as Severity, message: 'the message', line: 1, col: 1, raw: '<a>', ruleId: 'the-rule' },
		],
	};
}

describe('Standard', () => {
	test.each([
		['error', '[red]'],
		['warning', '[208]'],
		['info', '[blue]'],
		// A name that is no severity, which a rule of a plugin may have, looks like a warning
		['warn', '[208]'],
	])('%s has a color of its own', (severity, color) => {
		expect(standardReporter(resultsOf(severity), options)[0]).toContain(`${color}${severity}: the message`);
	});
});

describe('Simple', () => {
	test.each([
		['error', '[red]✖ '],
		['warning', '[208]⚠️ '],
		['info', '[blue]ℹ️ '],
		['warn', '[208]⚠️ '],
	])('%s has a mark and a color of its own', (severity, mark) => {
		expect(simpleReporter(resultsOf(severity), options)[1]).toContain(mark);
	});
});
