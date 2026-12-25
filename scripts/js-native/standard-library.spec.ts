import type { Toolchain } from './standard-library.ts';

import { describe, expect, test } from 'vitest';

import { standardLibrary } from './standard-library.ts';

const MIT = 'Permission is hereby granted, free of charge, to any person';

/** A crate as the lists of the compiler have it. */
const entry = (crate: string, license: string, ...texts: readonly string[]) => `
    <h3>📦 ${crate}</h3>
    <p><b>URL:</b> <a href="https://crates.io">https://crates.io</a></p>
    <p><b>License:</b> ${license}</p>
    ${texts.map(text => `<details><summary><code>LICENSE</code></summary><pre>\n${text}\n</pre></details>`).join('\n')}
`;

const LIST = `
<h2 id="in-tree-files">In-tree files</h2>
<div style="border:1px solid black;">
    <p><b>File/Directory:</b> <code>library/backtrace</code></p>

    <p><b>Copyright:</b> 2014 &#34;Alex&#34; &lt;a@example.com&gt; &amp;amp;</p>
</div>
<h2 id="out-of-tree-dependencies">Out-of-tree dependencies</h2>
${entry('cfg-if-1.0.4', 'MIT OR Apache-2.0', 'Apache License\nVersion 2.0', `${MIT} (cfg&#45;if)`)}
${entry('cfg-1.0.0', 'MIT', `${MIT} (cfg)`)}
${entry('libc-0.2.1', 'MIT', `${MIT} (libc)`)}
${entry('libc-0.2.2', 'MIT', `${MIT} (libc)`)}
${entry('gimli-0.1.0', 'MIT', `${MIT} (gimli of a year)`)}
${entry('gimli-0.2.0', 'MIT', `${MIT} (gimli of another)`)}
`;
const COMPILER = `
${entry('cfg-if-0.1.0', 'MIT', `${MIT} (of the compiler)`)}
${entry('object-0.1.0', 'MIT', `${MIT} (object)`)}
${entry('odd-0.1.0', 'MIT', 'All rights reserved')}
`;

const read = (names: readonly string[], given: Partial<Toolchain> = {}) =>
	standardLibrary({
		libraries: ['std', ...names].flatMap(name => [`lib${name}-0a1b.rlib`, `lib${name}-0a1b.rmeta`]),
		lists: [LIST, COMPILER],
		unicode: 'UNICODE LICENSE V3',
		...given,
	});
/** Those of the crates, without the two that are always there. */
const crates = (...names: readonly string[]) => read(names).slice(2);

describe('the texts for the standard library', () => {
	test('are the copyrights in its files, and the licence of Unicode', () => {
		expect(read([])).toStrictEqual([
			[
				'The standard library of Rust, the copyrights in it',
				'File/Directory: library/backtrace\nCopyright: 2014 "Alex" <a@example.com> &amp;',
			],
			['The standard library of Rust, the tables of Unicode', 'UNICODE LICENSE V3'],
		]);
	});

	test('are those of the crates that are linked, whose names have `_` for `-`', () => {
		expect(crates('cfg_if', 'alloc', 'core', 'test', 'getopts')).toStrictEqual([
			['cfg_if, in the standard library of Rust', `${MIT} (cfg-if)`],
		]);
	});

	test('are those of every version, each once', () => {
		expect(crates('libc', 'gimli').map(([, text]) => text)).toStrictEqual([
			`${MIT} (gimli of a year)`,
			`${MIT} (gimli of another)`,
			`${MIT} (libc)`,
		]);
	});

	test('are taken from the list of the compiler when that of the library leaves a crate out', () => {
		expect(crates('object').map(([, text]) => text)).toStrictEqual([`${MIT} (object)`]);
	});

	test('are not complete without a crate, or its text', () => {
		expect(() => crates('unknown')).toThrow('The standard library links unknown');
		expect(() => crates('odd')).toThrow('odd is MIT, and none of its files is the text of MIT');
		expect(() => read([], { lists: ['', COMPILER] })).toThrow('has no list of the files');
		expect(() => read([], { libraries: [] })).toThrow('is not installed for the target');
	});
});
