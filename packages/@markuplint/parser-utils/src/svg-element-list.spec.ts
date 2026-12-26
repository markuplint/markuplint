import { readFileSync } from 'node:fs';
import path from 'node:path';

import { expect, test } from 'vitest';

import { svgElementList } from './const.js';
import { NAMES_IN_ANY_FRAGMENT } from './get-namespace.js';

const RUST = readFileSync(
	path.resolve(import.meta.dirname, '../../../../crates/markuplint-jsx-parser/src/svg.rs'),
	'utf8',
);

/** The strings of a constant of the parser of JSX, which is native code */
function readRust(name: string) {
	const list = new RegExp(`pub const ${name}: &\\[&str\\] = &\\[([^\\]]*)\\]`).exec(RUST)?.[1] ?? '';
	return [...list.matchAll(/"([^"]+)"/g)].map(([, value]) => value).toSorted();
}

test('the parser of JSX has the same elements of SVG', () => {
	expect(readRust('SVG_ELEMENTS')).toStrictEqual([...svgElementList].toSorted());
});

test('the parser of JSX has the same names that do not tell a namespace, but for the `a` that it looks into', () => {
	expect([...readRust('NAMES_IN_ANY_FRAGMENT'), 'a'].toSorted()).toStrictEqual([...NAMES_IN_ANY_FRAGMENT].toSorted());
});
