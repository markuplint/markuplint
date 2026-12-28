// One of the `index*.spec.ts` that hold the CLI specs by topic; `index.spec.ts` says why.
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { execa } from '@markuplint/test-tools';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';

const entryFilePath = path.resolve(import.meta.dirname, '../../bin/markuplint.mjs');

const escape = (path: string) => path.replaceAll('\\', '\\\\'); // For Windows

const config = {
	root: true,
	parser: {
		'.mdx$': '@markuplint/mdx-parser',
		'.pug$': '@markuplint/pug-parser',
		'.svelte$': '@markuplint/svelte-parser',
	},
	rules: { 'attr-value-quotes': true, 'no-duplicate-id': true },
};

let tmpDir: string;

beforeAll(async () => {
	tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'markuplint-source-lines-'));
	await fs.writeFile(path.join(tmpDir, '.markuplintrc.json'), JSON.stringify(config));
});

afterAll(async () => {
	await fs.rm(tmpDir, { recursive: true, force: true });
});

async function run(name: string, code: string, ...flags: readonly string[]) {
	const filePath = path.join(tmpDir, name);
	await fs.writeFile(filePath, code);
	const { stderr } = await execa(entryFilePath, [...flags, '--problem-only', escape(filePath)], {
		reject: false,
		env: { LANG: 'en' },
	});
	return { filePath, lines: stderr.split('\n').map(line => line.trimEnd()) };
}

describe('a syntax error is shown at its place in the source', () => {
	test.each([
		[
			'a.pug',
			'div\n  p a\n  li: .\nfooter\n',
			':3:7',
			['  2: ••p•a', '  3: ••li:•.', '           ^', '  4: footer'],
		],
		['a.mdx', '# a\n\n<b>\n\nlast\n', ':3:1', ['  2:', '  3: <b>', '     ^', '  4:']],
	])('%s', async (name, code, position, expected) => {
		const { filePath, lines } = await run(name, code, '--no-color');
		expect(lines[0]).toContain('(parse-error)');
		expect(lines[0]).toContain(`${filePath}${position}`);
		expect(lines.slice(1, lines.indexOf('', 1))).toStrictEqual(expected);
	});
});

describe('the lines are those of the file as the run leaves it', () => {
	const code = '<p id=a class=x></p><p id=a></p>\n';

	test.each([
		['--fix', ['--fix'], '  1: <p•id="a"•class="x"></p><p•id="a"></p>', ' '.repeat(32) + '^'.repeat(6)],
		[
			'--fix, after all files',
			['--fix', '--no-progressive-output'],
			'  1: <p•id="a"•class="x"></p><p•id="a"></p>',
			' '.repeat(32) + '^'.repeat(6),
		],
		['--fix-dry-run', ['--fix-dry-run'], '  1: <p•id=a•class=x></p><p•id=a></p>', ' '.repeat(28) + '^'.repeat(4)],
	])('%s', async (_, flags, line, marks) => {
		const { lines } = await run('a.html', code, ...flags, '--no-color');
		const index = lines.findIndex(line => line.includes('(no-duplicate-id)'));
		expect(lines.slice(index + 1, index + 3)).toStrictEqual([line, marks]);
	});
});

test('--format GitHub writes a message of more than one line as one command', async () => {
	const { lines } = await run('a.svelte', '<p>a</p>\n{#if a}\n', '--format', 'GitHub');
	expect(lines).toStrictEqual([
		expect.stringMatching(/^::error file=.+,line=2,col=1::Block was left open%0A.+ \(parse-error\)$/),
	]);
});
