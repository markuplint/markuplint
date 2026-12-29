/**
 * Fails unless the native code gives what the module of WebAssembly gives:
 * `node compare.mjs <directory with the native code> <directory with the module>`, for directories that `install.mjs` has
 * made. The sources are those that the records of `scripts/jsx-baseline` are made from.
 *
 * The specs hold what is parsed to those records, but they do not run on every platform. The module is one file for all of
 * them: where the native code gives the same as that, it gives the same as where the specs run.
 */
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const FIXTURES = path.resolve(import.meta.dirname, '../jsx-baseline/fixtures');

const [native, wasm] = process.argv
	.slice(2)
	.map(directory => createRequire(path.resolve(directory, 'package.json'))('@markuplint/js-native'));
assert.notEqual(native, wasm);

const read = file => readFileSync(file, 'utf8');
const filesOf = directory =>
	readdirSync(path.join(FIXTURES, directory), { recursive: true, withFileTypes: true })
		.filter(entry => entry.isFile())
		.map(entry => path.join(entry.parentPath, entry.name));
const sources = [
	...filesOf('snippets').flatMap(file => JSON.parse(read(file))),
	...filesOf('components')
		.filter(file => /\.[jt]sx?$/.test(file))
		.map(read),
	'"\u{1F600}"; a ? html`<p>${b.map(c => html`<i>${{ c }}</i>`)}</p>` : <T>d.svg`${`e`}`;',
];

let errors = 0;
let components = 0;
for (const source of sources) {
	const parse = ({ parseJsx }) => {
		const names = [];
		// Any number will do, but not the same for all
		return { result: parseJsx(source, name => names.push(name) % 3), names };
	};
	const expected = parse(wasm);
	assert.deepEqual(parse(native), expected, source);
	errors += 'message' in expected.result ? 1 : 0;

	const scan = ({ scanComponents }) => scanComponents(source, true, true);
	const scanned = scan(wasm);
	assert.deepEqual(scan(native), scanned, source);
	components += scanned.numbers[0];

	for (const ask of [
		...['js', 'tsx', 'ts'].map(language => it => it.readModule(source, language)),
		...['vue', 'svelte', 'astro'].map(language => it => it.readScript(source, language, true)),
		it => it.readInterpolation(source, 'vue'),
		it => it.readCalled(source),
		it => it.readTaggedTemplates(source),
		// The tags are what the code is in pieces around
		it => it.readExpression(source.split(/<[^>]*>/)),
	]) {
		assert.deepEqual(ask(native), ask(wasm), source);
	}
}

// Every import of the components, from the disk
let resolved = 0;
const files = {
	isCaseSensitive: true,
	isFile: file => statSync(file, { throwIfNoEntry: false })?.isFile() ?? false,
	isDirectory: file => statSync(file, { throwIfNoEntry: false })?.isDirectory() ?? false,
	readFile: file => (existsSync(file) ? read(file) : null),
	realPath: file => (existsSync(file) ? realpathSync.native(file).replaceAll('\\', '/') : null),
	findPackage: () => {},
};
for (const file of filesOf('components').filter(file => /\.[jt]sx?$/.test(file))) {
	const importer = file.replaceAll('\\', '/');
	for (const specifier of [...wasm.readModule(read(file), 'tsx').specifiers, './none', '@/none', 'none']) {
		for (const ask of ['resolveModule', 'isPackageSpecifier']) {
			const expected = wasm[ask](importer, specifier, files);
			assert.deepEqual(native[ask](importer, specifier, files), expected, `${specifier} of ${file}`);
			resolved += expected.file ? 1 : 0;
		}
	}
}
assert.ok(resolved > 10);
assert.ok(errors > 0 && errors < sources.length / 2);
assert.ok(components > 50);

process.stdout.write(
	`${sources.length} sources, ${errors} of them with a syntax error, ${components} components, and ${resolved} imports of a file: the same\n`,
);
