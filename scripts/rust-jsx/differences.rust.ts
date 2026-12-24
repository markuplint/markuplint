/**
 * Every difference between the JSX parser on the Rust parser and the one that `@markuplint/jsx-parser` exports, in the
 * files `differences.*.txt`: what a user would see change if the first replaced the second. The owner has agreed to each.
 * Either the exported parser misreads the source, or one of the two refuses a source that the other reads, or both refuse
 * it with another message or at another place.
 *
 * When this fails, run `yarn vitest run --config vitest.rust-jsx.config.ts scripts/rust-jsx -u` and read the diff of the
 * files. A line that is gone is a difference less. A line where only what is quoted changed follows a change of a rule, of
 * TypeScript or of Oxc. A line that is new is a difference that nobody has agreed to: correct the Rust parser, or ask the
 * owner and give the reason in the commit.
 *
 * The parser of `WORKSPACE` is the one on the Rust parser here, because the configuration puts it in place of the exported
 * one (`replace-parser.ts`).
 */
import type { ExpectedRecord } from '../jsx-baseline/records.ts';

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, test } from 'vitest';

import { NativeJSXParser } from '../../packages/@markuplint/jsx-parser/src/native-parser.ts';
import { parser as exported } from '../../packages/@markuplint/jsx-parser/lib/parser.js';
import { compareRecordings, renderDifferences } from '../jsx-baseline/compare.ts';
import { EXPECTED, PLAIN, snippetFile } from '../jsx-baseline/inputs.ts';
import { recordLint, recordParse } from '../jsx-baseline/record.ts';
import { fromText, recordDocument, recordError } from '../jsx-baseline/recording.ts';
import { RECORDS } from '../jsx-baseline/records.ts';
import { WORKSPACE } from '../jsx-baseline/workspace.ts';

/** Sources for the differences that the inputs of `scripts/jsx-baseline` do not show, or show in one form only. */
const KINDS: Readonly<Record<string, readonly string[]>> = {
	'A start tag ends where it ends, and not at the first `>`': [
		'<A<string> b="c"/>',
		'<A<B>>c</A>',
		'<A<{ b: string }> c/>',
		'<a b=<c/> d/>',
	],
	'A tag is read by the tokens of JSX, whatever is between them': [
		'< a/>',
		'<a . b/>',
		'<a : b/>',
		'<a b : c="d"/>',
		'<a/*c*/.b/>',
		'<a b/*c*/:d="e"/>',
		'<a\u{A0}b/>',
		'<a / >',
		'<a></ a>',
		'<a{...b}/>',
		'<a b{...c}/>',
	],
	'An attribute after a spread is one of the element': ['<a {...b}\n\tc={d}/>', '<a {...b}\n\tc="d"\n\te={f}/>'],
	'A call of `map` with `?.` is a loop': ['<a>{b?.map(c => <d/>)}</a>', '<a>{b.map?.(c => <d/>)}</a>'],
	'An element in an expression is in the namespace that the element around it gives': [
		'<svg>{a && <path/>}</svg>',
		'<svg>{a ? <><g/></> : <b/>}</svg>',
		'<math>{a || <mi/>}</math>',
		'<svg><foreignObject>{a && <b/>}</foreignObject></svg>',
	],
	'One refuses what the other reads': ['<a><//*b*/a>', 'await <a/>', '"use strict"; 010; <a/>'],
	'White space that ECMAScript does not have is refused': ['a\u{200B};<b/>', '<a\u{85}b/>'],
	'A line comment in a tag ends at each line terminator of ECMAScript': ['<a // b\u{2028}c/>', '<a // b\u{2029}c/>'],
	'A name that every JavaScript object has is no character reference': ['<a>&constructor;</a>', '<a>&valueOf;</a>'],
};

const differencesOf = async ({ file, run }: ExpectedRecord) =>
	compareRecordings(fromText(readFileSync(join(EXPECTED, file), 'utf8')), await run(WORKSPACE));

/** The records of the sources that are written to test the syntax. The components of `RECORDS` have no difference. */
const isOfSyntax = ({ file }: ExpectedRecord) => file.startsWith('syntax.');

test.each(RECORDS.filter(record => isOfSyntax(record)))('$file', { timeout: 60_000 }, async record => {
	const text = `${renderDifferences(await differencesOf(record))}\n`;
	await expect(text).toMatchFileSnapshot(`differences.${record.file.replace('.ndjson', '.txt')}`);
});

test.each(RECORDS.filter(record => !isOfSyntax(record)))('$file', { timeout: 60_000 }, async record => {
	expect(await differencesOf(record)).toStrictEqual([]);
});

test('the kinds of differences', async () => {
	const old = { ...WORKSPACE, parser: exported, parse: (source: string) => exported.parse(source) };
	const text = Object.entries(KINDS).map(([kind, sources]) => {
		const [before, after] = [old, WORKSPACE].map(implementation =>
			sources.map(source => recordParse(implementation, source, source)),
		);
		return `# ${kind}\n\n${renderDifferences(compareRecordings(before!, after!))}\n`;
	});
	await expect(text.join('\n')).toMatchFileSnapshot('differences.kinds.txt');
});

test.each([
	['<svg><use xlink : href="#a"/></svg>', '<svg><use xlink:href="#a"/></svg>'],
	['<svg><use xlink/*a*/:href/></svg>', '<svg><use xlink:href/></svg>'],
	['<svg xml : space="&#97;"/>', '<svg xml:space="&#97;"/>'],
	['<svg xml : space={"a"}/>', '<svg xml:space={"a"}/>'],
])('%s is linted as %s', async (spaced, joined) => {
	const [found, expected] = await Promise.all(
		[spaced, joined].map(async code => {
			const [{ items } = { items: [] }] = await recordLint(WORKSPACE, snippetFile(code), PLAIN);
			return items.map(({ ruleId, message }) => ({ ruleId, message }));
		}),
	);
	expect(expected).not.toStrictEqual([]);
	expect(found).toStrictEqual(expected);
});

describe('the specs of the package', () => {
	test.each([
		['src/parser.ts', () => import('../../packages/@markuplint/jsx-parser/src/parser.ts')],
		['src/index.ts', () => import('../../packages/@markuplint/jsx-parser/src/index.ts')],
		['its name', () => import('@markuplint/jsx-parser')],
	])('have the parser on the Rust parser by %s', async (_, load) => {
		const { parser } = await load();
		expect(parser).toBeInstanceOf(NativeJSXParser);
	});

	test('have the exported one to compare with', () => {
		expect(exported).not.toBeInstanceOf(NativeJSXParser);
	});
});

describe('what is given to `parse`', () => {
	const SOURCES = [
		'<a b="c">d{e}</a>',
		'<a /* b\r\nc */ d="e"/>',
		'<a b /* = */ = "c"/>',
		'<a b="/" / /* c/ */\n>',
		'<>\n<Ab.c/><d-e/></>',
	];
	const OPTIONS: readonly [options: Parameters<typeof exported.parse>[1], sources: readonly string[]][] = [
		[{}, SOURCES],
		[{ depth: 2 }, SOURCES],
		[{ offsetOffset: 5, offsetLine: 3, offsetColumn: 4 }, SOURCES],
		[{ ignoreFrontMatter: true }, ['---\nf: g\n---\n<a\n b/>', ...SOURCES]],
		[{ authoredElementName: ['a', /^d/] }, SOURCES],
		[{ authoredElementName: (name: string) => /^[^a-z]/.test(name) }, SOURCES],
	];

	test.each(OPTIONS)('%o does to both the same', (options, sources) => {
		const [expected, found] = [exported, WORKSPACE.parser].map(parser =>
			sources.map(source => recordDocument(source, source, parser.parse(source, options))),
		);
		expect(found).toStrictEqual(expected);
	});

	test('`authoredElementName` is asked with the same names', () => {
		const [expected, found] = [exported, WORKSPACE.parser].map(parser => {
			const names = new Set<string>();
			parser.parse('<><a/><B.c/><d-e/><></></>', {
				authoredElementName: (name: string) => {
					names.add(name);
					return false;
				},
			});
			return names;
		});
		expect(found).toStrictEqual(expected);
		expect(found).toContain('');
	});

	test.each([['a'], [{ message: 'b', line: 3, col: 4 }], [new RangeError('c')], [null]])(
		'what `authoredElementName` throws is reported the same: %o',
		thrown => {
			const [expected, found] = [exported, WORKSPACE.parser].map(parser =>
				attempt(() =>
					parser.parse('<a/>', {
						authoredElementName: () => {
							throw thrown;
						},
					}),
				),
			);
			expect(found).toStrictEqual(expected);
			expect(found).toHaveProperty('error');
		},
	);
});

function attempt<T>(run: () => T) {
	try {
		return run();
	} catch (error) {
		return { error: recordError(error) };
	}
}
