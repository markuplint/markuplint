import type { Violation } from '@markuplint/ml-config';

import fs from 'node:fs';
import { mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { createPretenderStore } from '@markuplint/file-resolver';
import { waitForNextTimeStamp } from '@markuplint/test-tools/disk-clock';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import { MLEngine, lint } from './api/index.js';
import { cli } from './cli/bootstrap.js';
import { command } from './cli/command.js';

let project = '';

const at = (name: string) => path.join(project, name);

const component = (name: string, element: string) =>
	`export const ${name} = ({ children }) => <${element}>{children}</${element}>;`;

const page = 'import { Item } from "./Item";\nexport const Page = () => <ul><Item>x</Item></ul>;\n';

const RULES = { 'permitted-contents': true };

const configOf = (rules: Readonly<Record<string, boolean>> = RULES) => ({
	parser: { '\\.tsx$': '@markuplint/jsx-parser' },
	pretenders: { scan: [{ files: [at('Item.tsx')] }] },
	rules,
});

/** How often the component was read since the spy was set. */
const readsOfItem = (spy: { readonly mock: { readonly calls: readonly (readonly unknown[])[] } }) =>
	spy.mock.calls.filter(([file]) => path.basename(String(file)) === 'Item.tsx').length;

const messagesOf = (violations: readonly Violation[] = []) => violations.map(({ message }) => message);

beforeEach(async () => {
	project = await realpath(await mkdtemp(path.join(os.tmpdir(), 'shared-pretenders-')));
	await writeFile(at('Item.tsx'), component('Item', 'button'));
	for (const name of ['1.tsx', '2.tsx', '3.tsx']) {
		await writeFile(at(name), page);
	}
	// What has just been written is read again, as it can change without another time stamp
	await waitForNextTimeStamp();
	vi.useFakeTimers({ toFake: ['Date'] });
	vi.setSystemTime(Date.now() + 10_000);
});

afterEach(async () => {
	vi.useRealTimers();
	vi.restoreAllMocks();
	await rm(project, { recursive: true, force: true });
});

test('lint() reads a component once for all the files', async () => {
	const read = vi.spyOn(fs, 'readFileSync');
	const results = await lint([at('1.tsx'), at('2.tsx'), at('3.tsx')], { config: configOf(), noSearchConfig: true });
	expect(results.map(({ violations }) => messagesOf(violations).length)).toStrictEqual([1, 1, 1]);
	expect(readsOfItem(read)).toBe(1);
});

describe('the command', () => {
	beforeEach(() => {
		vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
		vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
	});

	const run = async (names: readonly string[], rules: Readonly<Record<string, boolean>>, flags = {}) => {
		await writeFile(at('config.json'), JSON.stringify(configOf(rules)));
		return command(
			names.map(name => at(name)),
			{ ...cli.flags, config: at('config.json'), format: 'json', ...flags } as Parameters<typeof command>[1],
		);
	};

	test('reads a component once for all the files', async () => {
		const read = vi.spyOn(fs, 'readFileSync');
		expect(await run(['1.tsx', '2.tsx', '3.tsx'], { 'permitted-contents': true })).toBe(true);
		expect(readsOfItem(read)).toBe(1);
	});

	test('reads it once with --fix as well, when nothing is there to fix', async () => {
		const read = vi.spyOn(fs, 'readFileSync');
		await run(['Item.tsx', '1.tsx', '2.tsx'], { 'permitted-contents': true }, { fix: true });
		expect(readsOfItem(read)).toBe(1);
	});

	test('lints with the components as --fix has written them', async () => {
		const names = ['Item', 'Other'];
		for (const name of names) {
			await writeFile(at(`${name}.tsx`), `export const ${name} = () => <button id='a'>x</button>;`);
		}
		const read = vi.spyOn(fs, 'readFileSync');
		await run(['Item.tsx', '1.tsx', 'Other.tsx', '2.tsx'], { 'attr-value-quotes': true }, { fix: true });
		expect(await readFile(at('Item.tsx'), 'utf8')).toContain('<button id="a">');
		// Before the fix of it, and after. The other one is no component of the configuration
		expect(readsOfItem(read)).toBe(2);
	});

	test('writes what --fix has changed', async () => {
		await writeFile(at('1.tsx'), "export const Page = () => <p id='a'>x</p>;\n");
		await run(['1.tsx'], { 'attr-value-quotes': true }, { fix: true });
		expect(await readFile(at('1.tsx'), 'utf8')).toBe('export const Page = () => <p id="a">x</p>;\n');
	});
});

test('an engine with a store lints with a component as it is after a change of it', async () => {
	const pretenderStore = createPretenderStore();
	const lintPage = async () => {
		const file = await MLEngine.toMLFile(at('1.tsx'));
		const engine = new MLEngine(file!, { config: configOf(), noSearchConfig: true, pretenderStore });
		const result = await engine.exec();
		return messagesOf(result?.violations);
	};
	expect(await lintPage()).toHaveLength(1);
	await writeFile(at('Item.tsx'), component('Item', 'li'));
	expect(await lintPage()).toStrictEqual([]);
});

test('setCode() of an engine with a store resolves the components for the new code', async () => {
	const file = await MLEngine.toMLFile({ sourceCode: page, name: 'page.tsx', workspace: project });
	const engine = new MLEngine(file!, {
		config: { ...configOf(), pretenders: { auto: true } },
		noSearchConfig: true,
		pretenderStore: createPretenderStore(),
	});
	expect((await engine.exec())?.violations).toHaveLength(1);
	await writeFile(at('Li.tsx'), component('Item', 'li'));
	await engine.setCode(page.replace('./Item', './Li'));
	expect((await engine.exec())?.violations).toStrictEqual([]);
});
