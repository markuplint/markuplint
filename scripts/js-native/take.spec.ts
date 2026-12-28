import {
	linkSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, expect, test } from 'vitest';

import { take } from './take.ts';
import { builtFiles, NOTICES } from './targets.ts';

/** The files in the packages, by the name that each has in what was built. */
const files = new Map(builtFiles().map(file => [file.split('/').slice(-2).join('/'), file]));

let directory: string;
let from: string;
let root: string;

beforeEach(() => {
	directory = mkdtempSync(path.join(tmpdir(), 'markuplint-take-'));
	from = path.join(directory, 'from');
	root = path.join(directory, 'root');
	for (const [name, file] of files) {
		mkdirSync(path.join(root, path.dirname(file)), { recursive: true });
		write(name);
	}
});

afterEach(() => {
	rmSync(directory, { recursive: true, force: true });
});

/** Its content is its name. */
function write(name: string) {
	const file = path.join(from, name);
	mkdirSync(path.dirname(file), { recursive: true });
	writeFileSync(file, name);
}

function taken() {
	return readdirSync(root, { recursive: true, withFileTypes: true })
		.filter(entry => !entry.isDirectory())
		.map(entry => path.relative(root, path.join(entry.parentPath, entry.name)).replaceAll(path.sep, '/'));
}

test('each package gets its own code and notices', () => {
	take(from, root);
	expect(taken().toSorted()).toStrictEqual([...files.values()].toSorted());
	for (const [name, file] of files) {
		expect(readFileSync(path.join(root, file), 'utf8')).toBe(name);
	}
});

test('a file that is there is replaced and not written over, as a process can have loaded it', () => {
	const file = path.join(root, 'packages/@markuplint/js-native-darwin-arm64/markuplint.node');
	const loaded = path.join(directory, 'loaded');
	writeFileSync(file, 'before');
	linkSync(file, loaded);
	take(from, root);
	expect(readFileSync(loaded, 'utf8')).toBe('before');
	expect(readFileSync(file, 'utf8')).toBe('js-native-darwin-arm64/markuplint.node');
});

test.each([
	['a package of its own', 'js-native-other/package.json'],
	['a manifest', 'js-native-wasm32/package.json'],
	['what hides the others from git', 'js-native-wasm32/.gitignore'],
	['a file beside the packages', 'package.json'],
	['the code of another platform', 'js-native-wasm32/markuplint.node'],
	['a directory in a package', 'js-native-wasm32/node_modules/a/index.js'],
])('nothing is taken when there is %s', (_, name) => {
	write(name);
	expect(() => take(from, root)).toThrow(new Error(`${from} has more than the native code:\n${name}`));
	expect(taken()).toStrictEqual([]);
});

test.each([
	['a package', 'js-native-wasm32', ['markuplint.wasm', NOTICES]],
	['a file', `js-native-wasm32/${NOTICES}`, []],
])('nothing is taken when there is a link in the place of %s', (_, name, there) => {
	rmSync(path.join(from, name), { recursive: true });
	const elsewhere = path.join(directory, 'elsewhere');
	mkdirSync(elsewhere);
	for (const file of there) {
		writeFileSync(path.join(elsewhere, file), '');
	}
	// It leads to a directory in the place of a file too, as Windows does not let everyone make another link
	symlinkSync(elsewhere, path.join(from, name), 'junction');
	expect(() => take(from, root)).toThrow(new Error(`${from} has more than the native code:\n${name}`));
	expect(taken()).toStrictEqual([]);
});

test.each([...files.keys()])('nothing is taken without %s', name => {
	rmSync(path.join(from, name));
	expect(() => take(from, root)).toThrow(new Error(`${from} lacks:\n${name}`));
	expect(taken()).toStrictEqual([]);
});

test('when some may be missing, the packages that are there are taken', () => {
	const name = 'js-native-linux-x64-gnu';
	for (const other of new Set([...files.keys()].map(file => path.dirname(file)))) {
		if (other !== name) {
			rmSync(path.join(from, other), { recursive: true });
		}
	}
	take(from, root, { partial: true });
	expect(taken().toSorted()).toStrictEqual(
		['markuplint.node', NOTICES].map(file => `packages/@markuplint/${name}/${file}`).toSorted(),
	);
});

test.each([...files.keys()])('when some may be missing, nothing is taken for a package that lacks only %s', name => {
	rmSync(path.join(from, name));
	expect(() => take(from, root, { partial: true })).toThrow(new Error(`${from} lacks:\n${name}`));
	expect(taken()).toStrictEqual([]);
});

test('when some may be missing, nothing is taken when there is another file', () => {
	write('js-native-wasm32/package.json');
	expect(() => take(from, root, { partial: true })).toThrow(
		new Error(`${from} has more than the native code:\njs-native-wasm32/package.json`),
	);
	expect(taken()).toStrictEqual([]);
});

test('when some may be missing, all of them may not', () => {
	rmSync(from, { recursive: true });
	mkdirSync(from);
	expect(() => take(from, root, { partial: true })).toThrow(new Error(`${from} has no native code`));
});

test('all that is wrong is named', () => {
	rmSync(path.join(from, 'js-native-wasm32'), { recursive: true });
	expect(() => take(from, root)).toThrow(
		new Error(`${from} lacks:\njs-native-wasm32/markuplint.wasm\njs-native-wasm32/${NOTICES}`),
	);
	write('a.js');
	write('b.js');
	expect(() => take(from, root)).toThrow(/ has more than the native code:\n(?:a\.js\nb\.js|b\.js\na\.js)$/);
});
