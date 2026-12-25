import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import { downloadWasm } from './web-container.js';

vi.mock('node:child_process', () => ({ execFileSync: vi.fn() }));

const NAME = '@markuplint/js-native-wasm32';
const VERSION = `0.0.0-test.${process.pid}`;
const PREFIX = `markuplint-js-native-${VERSION}`;

const install = vi.mocked(execFileSync);

/** What pnpm does in the directory that it is run in. */
function writePackage(directory: string, text: string) {
	mkdirSync(path.join(directory, 'node_modules', NAME), { recursive: true });
	writeFileSync(path.join(directory, 'node_modules', NAME, 'package.json'), text);
}

const cwdOf = (call: (typeof install.mock.calls)[number] | undefined) => String(call?.[2]?.cwd);
const directories = () => readdirSync(tmpdir()).filter(name => name.startsWith(PREFIX));
const read = (directory: string) => readFileSync(path.join(directory, 'package.json'), 'utf8');

beforeEach(() => {
	vi.spyOn(process.stderr, 'write').mockReturnValue(true);
	install.mockImplementation((_, __, options) => {
		writePackage(String(options?.cwd), 'its own');
		return '';
	});
});

afterEach(() => {
	vi.restoreAllMocks();
	install.mockReset();
	for (const name of directories()) {
		rmSync(path.join(tmpdir(), name), { recursive: true, force: true });
	}
});

test('the package is installed out of the project, once', () => {
	const installed = downloadWasm(NAME, VERSION);
	expect(read(installed)).toBe('its own');
	expect(downloadWasm(NAME, VERSION)).toBe(installed);
	const cwd = cwdOf(install.mock.calls[0]);
	expect(install.mock.calls).toStrictEqual([
		['pnpm', ['add', `${NAME}@${VERSION}`], { cwd, stdio: ['ignore', 2, 'inherit'] }],
	]);
	expect(path.dirname(cwd)).toBe(tmpdir());
	expect(installed).toBe(path.join(`${cwd}_installed`, 'node_modules', NAME));
	expect(directories()).toStrictEqual([`${path.basename(cwd)}_installed`]);
});

test('the user is told on the error output, as the standard output is that of the reporter', () => {
	const standard = vi.spyOn(process.stdout, 'write').mockReturnValue(true);
	downloadWasm(NAME, VERSION);
	downloadWasm(NAME, VERSION);
	expect(vi.mocked(process.stderr.write).mock.calls).toStrictEqual([
		[`markuplint: downloading ${NAME}@${VERSION}\n`],
	]);
	expect(standard).not.toHaveBeenCalled();
});

test('an installation that fails throws, and leaves nothing', () => {
	install.mockImplementationOnce((_, __, options) => {
		writePackage(String(options?.cwd), 'half');
		throw new Error('Command failed: pnpm add');
	});
	expect(() => downloadWasm(NAME, VERSION)).toThrow('Command failed: pnpm add');
	expect(directories()).toStrictEqual([]);
	expect(read(downloadWasm(NAME, VERSION))).toBe('its own');
});

test.each([
	['one that another process has not ended', `${PREFIX}_abcdef`],
	['another version of the package', `${PREFIX}-rc.1_abcdef_installed`],
])('%s is not taken', (_, other) => {
	writePackage(path.join(tmpdir(), other), 'that of the other');
	expect(read(downloadWasm(NAME, VERSION))).toBe('its own');
	expect(read(path.join(tmpdir(), other, 'node_modules', NAME))).toBe('that of the other');
});

test('one that has lost its package is not taken, and stays as it is', () => {
	const broken = `${PREFIX}_abcdef_installed`;
	mkdirSync(path.join(tmpdir(), broken, 'node_modules'), { recursive: true });
	expect(read(downloadWasm(NAME, VERSION))).toBe('its own');
	expect(directories()).toHaveLength(2);
	expect(readdirSync(path.join(tmpdir(), broken))).toStrictEqual(['node_modules']);
});

test('what another process installs in the meantime stays, and the next call takes one of the two', () => {
	const other = path.join(tmpdir(), `${PREFIX}_abcdef_installed`);
	install.mockImplementationOnce((_, __, options) => {
		writePackage(other, 'that of the other');
		writePackage(String(options?.cwd), 'its own');
		return '';
	});
	const installed = downloadWasm(NAME, VERSION);
	const its = path.join(other, 'node_modules', NAME);
	expect([read(installed), read(its)]).toStrictEqual(['its own', 'that of the other']);
	expect([installed, its]).toContain(downloadWasm(NAME, VERSION));
	expect(install).toHaveBeenCalledTimes(1);
});
