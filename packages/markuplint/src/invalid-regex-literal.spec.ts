import { describe, expect, test } from 'vitest';

import { setGlobal } from './global-settings.js';
import { mlTest } from './testing-tool/index.js';

setGlobal({
	locale: 'en',
});

/**
 * A regular expression literal (`/pattern/flags`) that `RegExp` rejects is the fault of the
 * configuration that holds it: the file is reported with it, as the one error of the file, and the
 * run goes on (it is not the `SyntaxError` that is a bug of markuplint).
 */
describe('a regular expression literal that RegExp rejects, in a configuration', () => {
	const reported = (
		violations: readonly { readonly message: string; readonly severity: string; readonly ruleId?: string }[],
		ruleId?: string,
	) => {
		expect(violations).toHaveLength(1);
		expect(violations[0]!.severity).toBe('error');
		if (ruleId) {
			expect(violations[0]!.ruleId).toBe(ruleId);
		}
		return violations[0]!.message;
	};

	test('an option of a rule', async () => {
		const { violations } = await mlTest('<div onclick="x"></div>', {
			rules: { 'no-event-handler-attr': ['/[/'] },
		});
		expect(reported(violations)).toContain('Invalid regular expression literal "/[/"');
	});

	test('a key of parser', async () => {
		const { violations } = await mlTest('<div></div>', {
			parser: { '/(/': '@markuplint/vue-parser' },
			rules: { 'no-event-handler-attr': true },
		});
		expect(reported(violations, 'config-error')).toContain('Invalid regular expression literal "/(/"');
	});

	test('authoredElementName of parserOptions', async () => {
		const { violations } = await mlTest('<div></div>', {
			parserOptions: { authoredElementName: ['/(/'] },
			rules: { 'no-event-handler-attr': true },
		});
		// The parser reads it while it parses, so the file is reported as a parse error
		expect(reported(violations, 'parse-error')).toContain('Invalid regular expression literal "/(/"');
	});

	test('a regexSelector of nodeRules', async () => {
		const { violations } = await mlTest('<div onclick="x"></div>', {
			rules: { 'no-event-handler-attr': true },
			nodeRules: [{ regexSelector: { nodeName: '/[/' }, rules: { 'no-event-handler-attr': false } }],
		});
		expect(reported(violations, 'config-error')).toContain('Invalid regular expression literal "/[/"');
	});
});

describe('an ignoreFeatures key that names no feature', () => {
	test('is an error of the file through the deprecated no-unsupported-features, which hands it to the split rules', async () => {
		const { violations } = await mlTest('<dialog></dialog>', {
			rules: {
				'no-unsupported-features': {
					options: { browserslist: 'ie 11', ignoreFeatures: ['.dialog'] },
				},
			},
		});
		const errors = violations.filter(violation => violation.severity === 'error');
		expect(errors.length).toBeGreaterThan(0);
		expect(errors[0]!.message).toContain('".dialog" of "ignoreFeatures" is not a feature');
	});
});
