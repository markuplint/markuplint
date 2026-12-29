import { writeFile, mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { describe, test, expect, beforeEach, afterEach } from 'vitest';

import { clearSourceFiles, readSourceFile, sourceFileOf } from './source-file.js';

let tmpDir: string;
let filePath: string;

beforeEach(async () => {
	tmpDir = await mkdtemp(path.join(os.tmpdir(), 'source-file-'));
	filePath = path.join(tmpDir, 'Component.tsx');
	await writeFile(filePath, 'export const A = () => <div>x</div>;');
});

afterEach(async () => {
	await rm(tmpDir, { recursive: true, force: true });
	clearSourceFiles();
});

describe('a file on the disk', () => {
	test('is the same one when its content is unchanged', () => {
		expect(readSourceFile(filePath)).toBe(readSourceFile(filePath));
	});

	test('is another one once its content changes', async () => {
		const before = readSourceFile(filePath);

		await writeFile(filePath, 'export const A = () => <span>x</span>;');
		const after = readSourceFile(filePath);

		expect(after).not.toBe(before);
		expect(after?.text).toContain('span');
	});

	test('is another one after the files are forgotten, even when its content is unchanged', () => {
		const before = readSourceFile(filePath);

		clearSourceFiles();
		const after = readSourceFile(filePath);

		expect(after).not.toBe(before);
		expect(after?.text).toBe(before?.text);
	});

	test('has no byte order mark', async () => {
		await writeFile(filePath, '\uFEFFexport const A = 1;');
		expect(readSourceFile(filePath)?.text).toBe('export const A = 1;');
	});

	test('is null when it cannot be read, and says why', () => {
		const errors: unknown[] = [];
		expect(readSourceFile(path.join(tmpDir, 'none.tsx'), error => errors.push(error))).toBeNull();
		expect(errors).toMatchObject([{ code: 'ENOENT' }]);
	});
});

describe('a text that is given', () => {
	test('is the file on the disk when it says the same', () => {
		const file = readSourceFile(filePath);
		expect(sourceFileOf(filePath, 'export const A = () => <div>x</div>;')).toBe(file);
	});

	test('does not take the place of the file on the disk', () => {
		const file = readSourceFile(filePath);
		expect(sourceFileOf(filePath, 'export const B = 1;').exports.byName.has('B')).toBe(true);
		expect(readSourceFile(filePath)).toBe(file);
	});

	test('is the same one while no other text is given', () => {
		const file = sourceFileOf(filePath, 'export const B = 1;');
		expect(sourceFileOf(filePath, 'export const B = 1;')).toBe(file);
		sourceFileOf(filePath, 'export const C = 1;');
		expect(sourceFileOf(filePath, 'export const B = 1;')).not.toBe(file);
	});
});

test('what may be JSX is told by the name of the file', () => {
	const code = "const a = <T>b;\nimport A from './a';";
	expect(sourceFileOf('a.ts', code).module.isBroken).toBe(false);
	expect(sourceFileOf('a.mts', code).module.isBroken).toBe(false);
	expect(sourceFileOf('a.tsx', code).module.isBroken).toBe(true);
	expect(sourceFileOf('a.js', 'const a = <b />;').module.isBroken).toBe(false);
});
