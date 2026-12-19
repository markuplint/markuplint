import { execFileSync } from 'node:child_process';
import { closeSync, openSync, readSync } from 'node:fs';
import path from 'node:path';

import { describe, test, expect } from 'vitest';

/**
 * Guards that a tracked file whose first line is a shebang (`#!`) is checked
 * out with LF line breaks whatever the machine's `core.autocrlf` is, which
 * `.gitattributes` says with `eol=lf`. A Windows checkout with `autocrlf` turns
 * the first line into `#!/usr/bin/env node\r`, and a Linux kernel or `env`
 * then looks for a command named `node\r`: the Docker image's `ENTRYPOINT`
 * (`packages/markuplint/bin/markuplint.mjs`, which a build from a local clone
 * copies from the working directory) ends with exit code 127 and
 * `env: 'node\r': No such file or directory`. The index already holds LF, so
 * the attribute changes no committed content.
 */

const rootDir = path.resolve(import.meta.dirname, '../../../..');

function git(...args: string[]) {
	return execFileSync('git', args, { cwd: rootDir, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
}

/**
 * A Rust source whose first line is an inner attribute (`#![allow(…)]`) starts with `#!` too, but it is not a
 * shebang: rustc reads `#!` followed by `[` as an attribute, and nothing runs the file by its first line.
 *
 * @see https://doc.rust-lang.org/reference/input-format.html#shebang-removal
 */
function startsWithShebang(file: string) {
	const fd = openSync(path.join(rootDir, file), 'r');
	try {
		const buffer = Buffer.alloc(3);
		const length = readSync(fd, buffer, 0, 3, 0);
		const head = buffer.toString('latin1', 0, length);
		return head.startsWith('#!') && head !== '#![';
	} finally {
		closeSync(fd);
	}
}

describe('.gitattributes', () => {
	test('gives eol=lf to every tracked file that starts with a shebang', () => {
		const submodules = new Set(
			git('ls-files', '--stage')
				.split('\n')
				.filter(line => line.startsWith('160000 '))
				.map(line => line.split('\t')[1]),
		);
		const files = git('ls-files', '-z')
			.split('\0')
			.filter(file => file !== '' && !submodules.has(file))
			.filter(file => startsWithShebang(file));

		expect(files.length).toBeGreaterThan(0);

		// The output is `path NUL attribute NUL value NUL` for each file.
		const fields = git('check-attr', 'eol', '-z', '--', ...files).split('\0');
		const withoutLF: string[] = [];
		for (let index = 0; index + 2 < fields.length; index += 3) {
			if (fields[index + 2] !== 'lf') {
				withoutLF.push(fields[index]!);
			}
		}

		expect(withoutLF).toStrictEqual([]);
	});
});
