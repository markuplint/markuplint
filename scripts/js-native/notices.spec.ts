import type { CargoMetadata, ReadTexts } from './notices.ts';

import { describe, expect, test } from 'vitest';

import { chooseLicenses, linkedCrates, writeNotices } from './notices.ts';

const MIT = 'Permission is hereby granted, free of charge, to any person';
const APACHE = 'Apache License\n   Version 2.0, January 2004';

type Crate = CargoMetadata['packages'][number];

const crate = (name: string, given: Partial<Crate> = {}): Crate => ({
	id: name,
	name,
	version: '1.0.0',
	license: 'MIT',
	repository: null,
	manifest_path: `/crates/${name}/Cargo.toml`,
	source: 'registry',
	targets: [{ kind: ['lib'] }],
	...given,
});

describe('linkedCrates', () => {
	const metadata = (
		packages: readonly Crate[],
		deps: Readonly<Record<string, Readonly<Record<string, readonly (string | null)[]>>>>,
	): CargoMetadata => ({
		packages,
		resolve: {
			nodes: packages.map(({ id }) => ({
				id,
				deps: Object.entries(deps[id] ?? {}).map(([pkg, kinds]) => ({
					pkg,
					dep_kinds: kinds.map(kind => ({ kind })),
				})),
			})),
		},
	});
	const names = (crates: readonly Crate[]) => crates.map(({ name }) => name);

	test('follows what is linked, through our own crates, and names each once', () => {
		const packages = [crate('root', { source: null }), crate('own', { source: null }), crate('b'), crate('a')];
		const given = metadata(packages, { root: { own: [null], b: [null] }, own: { a: [null] }, a: { b: [null] } });
		expect(names(linkedCrates(given, 'root'))).toStrictEqual(['a', 'b']);
	});

	test('leaves out what a build script or a test needs, unless the crate needs it as well', () => {
		const packages = [crate('root', { source: null }), crate('build'), crate('dev'), crate('both')];
		const given = metadata(packages, { root: { build: ['build'], dev: ['dev'], both: ['build', null] } });
		expect(names(linkedCrates(given, 'root'))).toStrictEqual(['both']);
	});

	test('leaves out a procedural macro and what it depends on', () => {
		const macro = crate('macro', { targets: [{ kind: ['proc-macro'] }] });
		const packages = [crate('root', { source: null }), macro, crate('syn')];
		const given = metadata(packages, { root: { macro: [null] }, macro: { syn: [null] } });
		expect(names(linkedCrates(given, 'root'))).toStrictEqual([]);
	});

	test('fails for a crate that there is not', () => {
		expect(() => linkedCrates(metadata([crate('a')], {}), 'root')).toThrow('0 crates of the name root');
	});
});

describe('chooseLicenses', () => {
	test.each([
		['MIT', ['MIT']],
		['Apache-2.0', ['Apache-2.0']],
		['Apache-2.0 OR MIT', ['MIT']],
		['MIT/Apache-2.0', ['MIT']],
		['Zlib OR Apache-2.0', ['Apache-2.0']],
		['(MIT OR Apache-2.0) AND Unicode-3.0', ['MIT', 'Unicode-3.0']],
		['MIT AND ISC', ['MIT', 'ISC']],
	])('%s: %j', (expression, licenses) => {
		expect(chooseLicenses(expression)).toStrictEqual(licenses);
	});

	test.each(['GPL-3.0', 'MIT AND GPL-3.0', 'MIT OR Apache-2.0 AND ISC', 'Apache-2.0 WITH LLVM-exception', ''])(
		'%s is refused',
		expression => {
			expect(() => chooseLicenses(expression)).toThrow('The licence is not known');
		},
	);
});

describe('writeNotices', () => {
	const files: Readonly<Record<string, Readonly<Record<string, string>>>> = {
		'/vendor/rust': { 'LICENSE-MIT': `${MIT} (Rust)` },
		'/vendor/oxc': { LICENSE: `${MIT} (Oxc)`, 'THIRD-PARTY-LICENSE': `${MIT} (esbuild)` },
		'/crates/a': { LICENSE: `${MIT} (a)\nTHE SOFTWARE IS PROVIDED "AS IS"` },
		'/crates/b': { 'LICENSE-APACHE': APACHE, 'LICENSE-MIT': `${MIT} (a)\r\nTHE SOFTWARE IS PROVIDED "AS IS"\r\n` },
		'/crates/c': { LICENSE: APACHE, NOTICE: 'c is made by d' },
		'/crates/e': { COPYRIGHT: 'e is made by f', 'LICENSE-APACHE': APACHE, 'LICENSE-MIT': `${MIT} (e)` },
		'/crates/tables': {
			'LICENSE-APACHE': APACHE,
			'LICENSE-MIT': `${MIT} (tables)`,
			'LICENSE-UNICODE': 'UNICODE LICENSE V3',
		},
		'/crates/apache': { LICENSE: APACHE },
	};
	const readTexts: ReadTexts = directory => new Map(Object.entries(files[directory] ?? {}));
	const write = (...crates: readonly Crate[]) => writeNotices(crates, readTexts, '/vendor', [['a crate in it', MIT]]);

	test('has the licence that is chosen, once for those that have the same', () => {
		const text = write(crate('a'), crate('b', { license: 'MIT OR Apache-2.0' }));
		expect(text).toContain(`${'-'.repeat(80)}\na 1.0.0\nb 1.0.0\n${'-'.repeat(80)}\n\n${MIT} (a)\n`);
		expect(text.match(/THE SOFTWARE IS PROVIDED/g)).toHaveLength(1);
		expect(text).not.toContain('\r');
		expect(text).not.toContain('Apache License');
	});

	test('has each of the licences of a crate that is under more than one', () => {
		const text = write(crate('tables', { license: '(MIT OR Apache-2.0) AND Unicode-3.0' }));
		expect(text).toContain(`${'-'.repeat(80)}\ntables 1.0.0\n${'-'.repeat(80)}\n\n${MIT} (tables)\n`);
		expect(text).toContain(`${'-'.repeat(80)}\ntables 1.0.0\n${'-'.repeat(80)}\n\nUNICODE LICENSE V3\n`);
		expect(text).not.toContain('Apache License');
	});

	test('always has that of the standard library', () => {
		expect(write()).toContain(`The standard library of Rust\n${'-'.repeat(80)}\n\n${MIT} (Rust)\n`);
		expect(write()).toContain(`a crate in it\n${'-'.repeat(80)}\n\n${MIT}\n`);
	});

	test('keeps a notice or a list of the authors beside the licence', () => {
		const text = write(crate('c', { license: 'Apache-2.0' }), crate('e', { license: 'MIT OR Apache-2.0' }));
		expect(text).toContain('Apache License');
		expect(text).toContain('c is made by d');
		expect(text).toContain('e is made by f');
	});

	test('takes all the texts of the repository for a crate that has none', () => {
		const text = write(crate('oxc_ast', { repository: 'https://github.com/oxc-project/oxc' }));
		expect(text).toContain(`oxc_ast 1.0.0\n${'-'.repeat(80)}\n\n${MIT} (Oxc)`);
		expect(text).toContain(`oxc_ast 1.0.0\n${'-'.repeat(80)}\n\n${MIT} (esbuild)`);
	});

	test('takes the path of a crate as Windows writes it', () => {
		const paths: string[] = [];
		const crates = [crate('a', { manifest_path: 'C:\\crates\\a\\Cargo.toml' })];
		writeNotices(crates, directory => (paths.push(directory), new Map([['LICENSE', MIT]])), '/vendor', []);
		expect(paths).toContain('C:\\crates\\a');
	});

	test('fails when the text is not found', () => {
		expect(() => write(crate('apache'))).toThrow('apache 1.0.0 is MIT, and none of its files is the text of MIT');
		expect(() => write(crate('none'))).toThrow('none 1.0.0 is MIT, and none of its files is the text of MIT');
		expect(() => write(crate('a', { license: null }))).toThrow('a 1.0.0 does not say its licence');
		expect(() => writeNotices([], readTexts, '/elsewhere', [])).toThrow('/elsewhere/rust has no licence');
	});
});
