/**
 * What the decoding functions of this package make of the texts below, for the ports of them that the Rust engine has.
 *
 * The values are written to an `expected.ndjson` beside each port, which its tests read as well:
 *
 * - `decodeAttrValue`: `crates/markuplint-core/src/attr_value/expected.ndjson`
 * - `decodeEntities` and `decodeHref`: `crates/markuplint-rules/src/decode/expected.ndjson`
 *
 * When a change of a function, or an update of `html-entities`, changes a value, this spec fails. Write the files again
 * with `npx vitest run packages/@markuplint/shared/src/decode-port.spec.ts -u`, and bring the port to it until its tests
 * pass (`cargo test -p markuplint-core attr_value`, `cargo test -p markuplint-rules decode`). The tests of the ports
 * name the references that the ports read otherwise on purpose.
 *
 * @module
 */
import path from 'node:path';

import { expect, test } from 'vitest';

import { decodeAttrValue, decodeEntities, decodeHref } from './functions.js';

const CRATES = path.resolve(import.meta.dirname, '../../../../crates');

const references = [
	'',
	'a&amp;b',
	'&amp',
	'&ampfoo;',
	'&ampx',
	'&amp=',
	'&amp b',
	'&notit;',
	'&not x',
	'&notin;',
	'&lang;',
	'&rang;',
	'&#38;',
	'&#32',
	'&#x26;',
	'&#X26',
	'&#X41;',
	'&#0;',
	'&#128;',
	'&#129;',
	'&#xD83D;&#xDE00;',
	'&#xD800;',
	'&#xFFFF;',
	'&#65536;',
	'&#1114110;',
	'&#1114111;',
	'&#x110000;',
	'&#99999999999999999999;',
	'&#x1F600;',
	'&foo;',
	'&apos;',
	'&Abreve;',
	'&Abreve',
	'&;',
	'&#;',
	'&#x;',
	'& amp;',
	'&centerdot;',
	'&cent',
	'&ltrie;',
	'&ltri;',
	'&lt;rie',
	'&AMP;x',
	'&#65abc',
	'&#x41g',
	'&&amp;&',
	'x&nbsp;y&nbspz',
	'&NotEqualTilde;',
	'&acE;',
	'\u3042&\u3042;&amp;\u{1F600}b',
];

const hrefs = [
	'foo',
	'a%20b',
	'%E3%81%82',
	'%',
	'%2',
	'%zz',
	'%+F',
	'%C3',
	'%C3%28',
	'%ED%A0%80',
	'%F4%90%80%80',
	'%F0%9F%98%80',
	'apple%3Aorange',
	'%25',
	'a%2Fb',
	'%c3%a9',
	'%C0%AF',
	'%E3%81',
	'\u3042%E3%81%82',
	'%E3\u3042',
];

test('`decodeAttrValue` makes the recorded values', async () => {
	const cases = (['html', 'jsx', 'mdx', 'none'] as const).flatMap(decoding =>
		references.map(raw => {
			const { value, offsets } = decodeAttrValue(raw, decoding);
			// A string of Rust holds no lone surrogate: U+FFFD stands for it
			return { decoding, raw, value: value.toWellFormed(), offsets };
		}),
	);

	await expect(lines(cases)).toMatchFileSnapshot(
		path.resolve(CRATES, 'markuplint-core/src/attr_value/expected.ndjson'),
	);
});

test('`decodeEntities` and `decodeHref` make the recorded values', async () => {
	const cases = [
		...references.map(raw => ({ function: 'decodeEntities', raw, value: decodeEntities(raw) })),
		...hrefs.map(raw => ({ function: 'decodeHref', raw, value: decodeHref(raw) })),
	];

	await expect(lines(cases)).toMatchFileSnapshot(path.resolve(CRATES, 'markuplint-rules/src/decode/expected.ndjson'));
});

function lines(cases: readonly object[]) {
	return cases.map(value => `${JSON.stringify(value)}\n`).join('');
}
