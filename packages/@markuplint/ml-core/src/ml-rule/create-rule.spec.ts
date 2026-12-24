import type { Config } from '@markuplint/ml-config';

import { describe, test, expect } from 'vitest';

import { createRule } from '../ml-rule/create-test-rule.js';
import { createTestDocument } from '../test/index.js';

describe('createRule', () => {
	test('defaultValue', () => {
		const document = createTestDocument('<div></div>');

		const rule = createRule({
			name: 'test-rule',
			defaultValue: [1, 2, 3],
			verify({ document }) {
				expect(document.rule.value).toStrictEqual([1, 2, 3]);

				for (const el of document.getElementsByTagName('div')) {
					expect(el.rule.value).toStrictEqual([1, 2, 3]);
				}

				return;
			},
		});

		void rule.verify(document, { locale: 'en' }, false);
	});

	test('Change value from config', () => {
		const document = createTestDocument('<div></div>', {
			config: {
				rules: {
					'test-rule': {
						value: [4, 5, 6],
					},
				},
			},
		});

		const rule = createRule({
			name: 'test-rule',
			defaultValue: [1, 2, 3],
			verify({ document }) {
				expect(document.rule.value).toStrictEqual([4, 5, 6]);

				for (const el of document.getElementsByTagName('div')) {
					expect(el.rule.value).toStrictEqual([4, 5, 6]);
				}

				return;
			},
		});

		void rule.verify(document, { locale: 'en' }, false);
	});

	describe('a rule that is off', () => {
		/**
		 * The settings that the rule reads for the `div`.
		 */
		async function readSettings(config: Config) {
			const document = createTestDocument('<div></div>', { config });
			const read: unknown[] = [];
			const rule = createRule({
				name: 'test-rule',
				defaultValue: [1, 2, 3],
				verify({ document }) {
					for (const el of document.getElementsByTagName('div')) {
						const { disabled, severity, value } = el.rule;
						read.push({ disabled, severity, value });
					}
				},
			});
			await rule.verify(document, { locale: 'en' }, false);
			return read;
		}

		test('is turned on with the default value by a severity', async () => {
			expect(
				await readSettings({
					rules: { 'test-rule': false },
					nodeRules: [{ selector: 'div', rules: { 'test-rule': { severity: 'info' } } }],
				}),
			).toStrictEqual([{ disabled: false, severity: 'info', value: [1, 2, 3] }]);
		});

		test('is off when `value` is `false`, whatever the severity is', async () => {
			expect(
				await readSettings({
					nodeRules: [{ selector: 'div', rules: { 'test-rule': { value: false, severity: 'info' } } }],
				}),
			).toStrictEqual([{ disabled: true, severity: 'info', value: [1, 2, 3] }]);
		});
	});

	test('Change value to true from config', () => {
		const document = createTestDocument('<div></div>', {
			config: {
				rules: {
					'test-rule': {
						value: true,
					},
				},
			},
		});

		const rule = createRule({
			name: 'test-rule',
			defaultValue: [1, 2, 3],
			verify({ document }) {
				expect(document.rule.value).toStrictEqual([1, 2, 3]);

				for (const el of document.getElementsByTagName('div')) {
					expect(el.rule.value).toStrictEqual([1, 2, 3]);
				}

				return;
			},
		});

		void rule.verify(document, { locale: 'en' }, false);
	});

	test('Change severity', () => {
		const document = createTestDocument('<div></div>', {
			config: {
				rules: {
					'test-rule': {
						severity: 'warning',
					},
				},
			},
		});

		const rule = createRule({
			name: 'test-rule',
			defaultValue: [],
			verify({ document }) {
				expect(document.rule.value).toStrictEqual([]);

				for (const el of document.getElementsByTagName('div')) {
					expect(el.rule.value).toStrictEqual([]);
				}

				return;
			},
		});

		void rule.verify(document, { locale: 'en' }, false);
	});
});
