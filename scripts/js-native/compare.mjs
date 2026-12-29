/**
 * Fails unless the native code gives what the module of WebAssembly gives:
 * `node compare.mjs <directory with the native code> <directory with the module>`, for directories that `install.mjs` has
 * made. The sources are those that the records of `scripts/jsx-baseline` are made from.
 *
 * The specs hold what is parsed to those records, but they do not run on every platform. The module is one file for all of
 * them: where the native code gives the same as that, it gives the same as where the specs run.
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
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
}
assert.ok(errors > 0 && errors < sources.length / 2);
assert.ok(components > 50);

process.stdout.write(
	`${sources.length} sources, ${errors} of them with a syntax error, and ${components} components: the same\n`,
);
