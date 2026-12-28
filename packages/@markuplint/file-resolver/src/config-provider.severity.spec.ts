import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { ConfigParserError } from '@markuplint/parser-utils';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';

import { ConfigProvider } from './config-provider.js';
import { getFile } from './ml-file/index.js';

let dir = '';

beforeEach(async () => {
	dir = await mkdtemp(path.join(os.tmpdir(), 'markuplint-severity-'));
});

afterEach(async () => {
	await rm(dir, { recursive: true, force: true });
});

async function write(files: Readonly<Record<string, unknown>>) {
	for (const [name, config] of Object.entries(files)) {
		await writeFile(path.join(dir, name), JSON.stringify(config));
	}
	return path.join(dir, 'main.json');
}

const target = () => getFile(path.join(dir, 'target.html'));
const messagesOf = ({ errs }: { readonly errs: readonly Error[] }) => errs.map(({ message }) => message);
const invalid = (place: string) => `Invalid severity: "warn" at ${place} (expected "error", "warning" or "info")`;

describe('a severity that is not one', () => {
	test('the error names the file that holds it, and the severity it is written over stays', async () => {
		const main = await write({
			'base.json': { rules: { x: { severity: 'info', value: 1 }, y: { severity: 'warn' } } },
			'main.json': { extends: './base.json', rules: { x: { severity: 'warn' } } },
		});
		const configSet = await new ConfigProvider().resolve(target(), [main]);
		expect(messagesOf(configSet)).toStrictEqual([
			`${invalid('rules["y"].severity')} in ${path.join(dir, 'base.json')}`,
			`${invalid('rules["x"].severity')} in ${main}`,
		]);
		expect(configSet.errs.every(error => error instanceof ConfigParserError)).toBe(true);
		expect(configSet.config.rules).toStrictEqual({ x: { severity: 'info', value: 1 }, y: {} });
	});

	test.each(['warn', null])('%j does not take that of a named rule group away', async severity => {
		const main = await write({
			'base.json': { rules: { 'a/b': { severity: 'info', rules: { x: true } } } },
			'main.json': { extends: './base.json', rules: { 'a/b': { severity } } },
		});
		const { config } = await new ConfigProvider().resolve(target(), [main]);
		expect(config.rules).toStrictEqual({ 'a/b': { severity: 'info', rules: { x: true } } });
	});

	test.each(['warn', null])('%j does not take that of parseError away', async parseError => {
		const main = await write({
			'base.json': { severity: { parseError: 'error' } },
			'main.json': { extends: './base.json', severity: { parseError } },
		});
		const { config } = await new ConfigProvider().resolve(target(), [main]);
		expect(config.severity).toStrictEqual({ parseError: 'error' });
	});

	test('a code of parseError keeps the severity that it has in the configuration below', async () => {
		const main = await write({
			'base.json': { severity: { parseError: 'error' } },
			'main.json': {
				extends: './base.json',
				severity: { parseError: { 'duplicate-attribute': 'warn', 'nested-comment': 'off' } },
			},
		});
		const { config } = await new ConfigProvider().resolve(target(), [main]);
		expect(config.severity).toStrictEqual({
			parseError: { 'duplicate-attribute': 'error', 'nested-comment': 'off' },
		});
	});

	test('a text in the place of the options does not take them away', async () => {
		const main = await write({
			'base.json': { severity: { parseError: 'error' } },
			'main.json': { extends: './base.json', severity: 'warn' },
		});
		const configSet = await new ConfigProvider().resolve(target(), [main]);
		expect(configSet.config.severity).toStrictEqual({ parseError: 'error' });
		expect(messagesOf(configSet)).toStrictEqual([
			`Invalid severity: "warn" at severity (expected an object) in ${main}`,
		]);
	});

	test.each(['reset', 'merge'])(
		'in overrides is reported for every file, whether the glob matches or not (%s)',
		async overrideMode => {
			const main = await write({
				'main.json': { overrideMode, overrides: { '**/*.vue': { rules: { x: { severity: 'warn' } } } } },
			});
			const provider = new ConfigProvider();
			const html = await provider.resolve(target(), [main]);
			const vue = await provider.resolve(getFile(path.join(dir, 'target.vue')), [main]);
			expect(messagesOf(html)).toStrictEqual([
				`${invalid('overrides["**/*.vue"].rules["x"].severity')} in ${main}`,
			]);
			expect(messagesOf(vue)).toStrictEqual(messagesOf(html));
			expect(vue.config.rules).toStrictEqual({ x: {} });
		},
	);

	test('in overrides, a code of parseError keeps the severity of the configuration that has overrideMode', async () => {
		const main = await write({
			'base.json': { overrideMode: 'merge', severity: { parseError: 'error' } },
			'main.json': {
				extends: './base.json',
				severity: { parseError: 'warn' },
				overrides: { '**/*.html': { severity: { parseError: { 'nested-comment': 'warn' } } } },
			},
		});
		const { config } = await new ConfigProvider().resolve(target(), [main]);
		expect(config.severity).toStrictEqual({ parseError: { 'nested-comment': 'error' } });
	});

	test('is reported once by each resolution', async () => {
		const main = await write({ 'main.json': { rules: { x: { severity: 'warn' } } } });
		const provider = new ConfigProvider();
		expect((await provider.resolve(target(), [main])).errs).toHaveLength(1);
		expect((await provider.resolve(target(), [main])).errs).toHaveLength(1);
		expect((await provider.resolve(target(), [main], false)).errs).toHaveLength(1);
	});

	test('in the configuration of a plugin', async () => {
		await writeFile(
			path.join(dir, 'plugin.mjs'),
			'export default { name: "p", create: () => ({ name: "p", configs: { c: { rules: { x: { severity: "warn" } } } } }) };',
		);
		const main = await write({ 'main.json': { plugins: ['./plugin.mjs'], extends: ['plugin:p/c'] } });
		expect(messagesOf(await new ConfigProvider().resolve(target(), [main]))).toStrictEqual([
			`${invalid('rules["x"].severity')} in plugin:p/c`,
		]);
	});
});

describe('a configuration without a file is named in words', () => {
	test.each<[config: unknown, message: string]>([
		[{ rules: { x: { severity: 'warn' } } }, invalid('rules["x"].severity')],
		[{ nodeRules: [{ selector: 'div[', rules: {} }] }, 'Invalid selector: "div["'],
	])('%j', async (config, message) => {
		const provider = new ConfigProvider();
		const configSet = await provider.resolve(target(), [provider.set(config as never)]);
		expect(messagesOf(configSet)).toStrictEqual([expect.stringContaining(message)]);
		expect(messagesOf(configSet)[0]).toMatch(/ in a configuration without a file$/);
	});

	test('in the error of a file that it extends', async () => {
		const provider = new ConfigProvider();
		const key = provider.set({ extends: [path.join(dir, 'nothing.json')] });
		const configSet = await provider.resolve(target(), [key]);
		expect(messagesOf(configSet)).toStrictEqual([expect.stringMatching(/ in a configuration without a file$/)]);
		// The key stays that of the store
		expect([...configSet.files]).toContain(key);
	});

	test('by the name that is given', async () => {
		const provider = new ConfigProvider();
		const config = { rules: { x: { severity: 'warn' } } } as never;
		const key = provider.set(config, undefined, config, 'the option "config"');
		expect(messagesOf(await provider.resolve(target(), [key]))).toStrictEqual([
			`${invalid('rules["x"].severity')} in the option "config"`,
		]);
	});

	test('a preset that does not exist', async () => {
		const provider = new ConfigProvider();
		const key = provider.set({ extends: ['markuplint:nope'] });
		await expect(provider.resolve(target(), [key])).rejects.toThrow(
			'Preset markuplint:nope is not found in a configuration without a file',
		);
	});
});
