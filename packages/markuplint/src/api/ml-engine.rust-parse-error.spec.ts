import type { Config, Violation } from '@markuplint/ml-config';

import rules from '@markuplint/rules';
import { describe, expect, it } from 'vitest';

import { MLEngine } from './ml-engine.js';

const nativeAddonIsBuilt = await import('@markuplint/core').then(
	mod => typeof mod.lintHtml === 'function',
	() => false,
);

const exec = async (
	sourceCode: string,
	rust: boolean,
	config: Config,
	options: { name?: string; fix?: boolean } = {},
) => {
	const file = await MLEngine.toMLFile({ sourceCode, name: options.name ?? 'a.html' });
	const engine = new MLEngine(file!, {
		noSearchConfig: true,
		ignoreExt: true,
		locale: 'en',
		fix: options.fix,
		experimentalRustCore: rust,
		config,
	});
	const result = await engine.exec();
	await engine.close();
	return result!;
};

const brief = (violations: readonly Violation[]) =>
	violations.map(v => `${v.line}:${v.col} ${v.ruleId} ${v.message} [${v.raw}]`);

const parseErrors: Config = { severity: { parseError: 'warning' } };

/** The rules that read what the parser made of tags that close, open or hold nothing. */
const parserRules: Config = {
	rules: {
		'no-unescaped-char': true,
		'no-orphaned-end-tag': true,
		'no-stray-head-or-body-tag': true,
		'no-unclosed-element-at-eof': true,
		'no-content-after-body': true,
		'require-end-tag': true,
		'no-duplicate-attr': true,
		'permitted-contents': true,
		'require-attr': true,
		'require-owned-elements': true,
		'require-accessible-name': true,
	},
};

const sources: readonly string[] = [
	// The tokenizer
	'<p>\n  a &xyz; b &amp c</p>',
	'<p a a>&#0;&#x80;&#xD800;&#x110000;</p>',
	'<p =a><p a"b><p a=1"2><p a="1"b>',
	'<!--c--!><!--><!-- <!-- -->',
	'<!doctype html></p a></p/>',
	'a<',
	'a<p a',
	'<![CDATA[x]]><?php ?><?1',
	'</ x>',
	'\u0001a\0',
	// The tree construction
	'a',
	'<!doctype html><p></b>',
	'<!doctype html><head><noscript><p>',
	'<!doctype html><table><td><!doctype html>',
	'<!doctype html><title>a',
	'<!doctype html><template><div></template>',
	'<svg/><div/><br/>',
	'<svg><td></b><textarea>',
	'<div><svg><path><foreignObject><math></div>a',
	'<table><template></table>',
	'<td>a</td>',
	'<!doctype html><frameset></frameset></html>',
	'<!doctype html><head><noscript><head><noscript></i></noscript></head><title></title><head></i>',
	'<!DOCTYPE html PUBLIC "-//W3C//DTD HTML 4.01//EN">',
	'<!DOCTYPE html SYSTEM "about:legacy-compat"><p><table>',
	'<!doctype><p><table>',
	'<!doctype html><!doctype html>',
	'<!doctype html><head><!doctype html>',
	'<!doctype html><head></head><!doctype html>',
	'<!doctype html></i>',
	'<svg></template>',
	'<!doctype html><frameset></frameset></frameset>',
	'<head></head>a',
	'<body>a</body>',
	// What is dropped, moved or repeated
	'<!doctype html><p>x</p>',
	'<!doctype html><body>a</body>x</html>y',
	'<!doctype html><div>a</div>\t</body>x',
	'<table></input>x<!x>x<tr>y',
	'<ul><h1><table/><img>',
	'<tr><ruby>',
	'<tbody>x',
	'<option></p/><button>',
	'<p><b>a<p>b</b>c',
	'<template><svg/></template>',
	'<math><tr>',
	'<svg><title></title></svg>',
	'<image>',
	'<p>a<iframe>',
	// Positions
	'<p>日本語</b>&xyz;</p>',
	'<p>😀</b><b a a>😀&xyz;</p>',
	'<p>\r\n日本語\r\n😀</b></p>',
	'\uFEFF<!doctype html><p>a</b>',
	'<!doctype html><p>\r\n<b a a>\r\n&xyz;',
	'---\ntitle: 日本語\n---\n<!doctype html><p>a</b>',
];

/**
 * Where the two engines report something else on purpose. The Rust one follows the specification or the source, or the
 * reason says why neither engine is closer to them.
 */
const differences: readonly {
	readonly why: string;
	readonly source: string;
	readonly config: Config;
	readonly ts: readonly string[];
	readonly rust: readonly string[];
}[] = [
	{
		why: 'the TypeScript engine reads `<head>` under another name, so what the content of `head` does not allow stays in it',
		source: '<head><noscript><dd>',
		config: { severity: { parseError: 'warning' } },
		ts: [],
		rust: ['1:17 parse-error Parser conformance error: disallowed-content-in-noscript-in-head [<dd>]'],
	},
	{
		why: 'the TypeScript engine drops a source of which the parser makes no node',
		source: '</i>',
		config: { rules: { 'no-unescaped-char': true, 'no-orphaned-end-tag': true } },
		ts: [],
		rust: ['1:1 no-orphaned-end-tag Orphaned end tag detected [</i>]'],
	},
	{
		why: 'the TypeScript engine takes the first two characters of `</>` for the end tag, and its fix leaves the `>`',
		source: 'a</>b',
		config: { rules: { 'no-unescaped-char': true, 'no-orphaned-end-tag': true } },
		ts: ['1:2 no-orphaned-end-tag Orphaned end tag detected [</]'],
		rust: ['1:2 no-orphaned-end-tag Orphaned end tag detected [</>]'],
	},
	{
		why: 'the TypeScript engine reads the text of an unclosed `style` as markup',
		source: '<style><b>',
		config: { rules: { 'no-unescaped-char': true, 'require-end-tag': true } },
		ts: [
			'1:8 no-unescaped-char Illegal characters must escape in character reference [<]',
			'1:1 require-end-tag Missing the end tag [<style>]',
		],
		rust: ['1:1 require-end-tag Missing the end tag [<style>]'],
	},
	{
		why: 'the TypeScript engine does not look at the source before a `style`, `script` or `xmp`',
		source: '<p></p></b><style></style>',
		config: { rules: { 'no-unescaped-char': true, 'no-orphaned-end-tag': true } },
		ts: [],
		rust: ['1:8 no-orphaned-end-tag Orphaned end tag detected [</b>]'],
	},
	{
		why: 'the TypeScript engine takes an unfinished end tag for an end tag',
		source: 'a</',
		config: { rules: { 'no-unescaped-char': true, 'no-orphaned-end-tag': true } },
		ts: ['1:2 no-orphaned-end-tag Orphaned end tag detected [</]'],
		rust: ['1:2 no-unescaped-char Illegal characters must escape in character reference [<]'],
	},
	{
		why: 'the TypeScript engine reads the text before an unfinished `<` with the end tag in it',
		source: '></b><',
		config: { rules: { 'no-unescaped-char': true, 'no-orphaned-end-tag': true } },
		ts: [
			'1:2 no-unescaped-char Illegal characters must escape in character reference [<]',
			'1:6 no-unescaped-char Illegal characters must escape in character reference [<]',
		],
		rust: [
			'1:2 no-orphaned-end-tag Orphaned end tag detected [</b>]',
			'1:6 no-unescaped-char Illegal characters must escape in character reference [<]',
		],
	},
	{
		why: 'the TypeScript engine drops a source that is a doctype alone',
		source: '<!DOCTYPE>',
		config: { rules: { 'no-unescaped-char': true, 'no-orphaned-end-tag': true } },
		ts: [],
		rust: ['1:1 no-unescaped-char Illegal characters must escape in character reference [<]'],
	},
	{
		why: 'the TypeScript engine does not take what `select` allows for elements',
		source: '<select><i>',
		config: { rules: { 'no-unescaped-char': true } },
		ts: ['1:9 no-unescaped-char Illegal characters must escape in character reference [<]'],
		rust: [],
	},
	{
		why: 'the TypeScript engine counts a character outside the BMP as one column inside a text',
		source: '<p>😀 < b</p>',
		config: { rules: { 'no-unescaped-char': true } },
		ts: ['1:6 no-unescaped-char Illegal characters must escape in character reference [<]'],
		rust: ['1:7 no-unescaped-char Illegal characters must escape in character reference [<]'],
	},
	{
		why: 'the TypeScript engine trims the byte order mark as white space',
		source: '\uFEFF<!doctype html><p>a',
		config: { rules: { 'require-h1': true } },
		ts: ['1:1 require-h1 Require a heading of level 1 [ ]'],
		rust: ['1:1 require-h1 Require a heading of level 1 [\uFEFF]'],
	},
	{
		why: 'parse5 places a character reference after white space at its end',
		source: '<!doctype html><noscript> &lt;',
		config: { severity: { parseError: 'warning' } },
		ts: ['1:30 parse-error Parser conformance error: disallowed-content-in-noscript-in-head [;]'],
		rust: ['1:27 parse-error Parser conformance error: disallowed-content-in-noscript-in-head [&lt;]'],
	},
	{
		why: 'only one violation is left of two of a rule at the same place, and the engines read the elements in another order',
		source: '<svg><html></p>x',
		config: { rules: { 'no-empty-palpable-content': true } },
		ts: ['1:6 no-empty-palpable-content The element should not empty []'],
		rust: ['1:6 no-empty-palpable-content The element should not empty [<html>]'],
	},
	{
		why: 'neither engine finds an element unclosed when an orphaned end tag ends the file, but the TypeScript one makes a text of a U+0000 after it',
		source: '<div>a</b>\0',
		config: { rules: { 'no-unclosed-element-at-eof': true } },
		ts: ['1:1 no-unclosed-element-at-eof The "div" element is not closed at the end of the file [<div>]'],
		rust: [],
	},
];

describe.runIf(nativeAddonIsBuilt)('the parse errors of the Rust engine', () => {
	it.each(sources)('are those of the TypeScript engine, in its order: %j', async source => {
		const ts = await exec(source, false, parseErrors);
		const rust = await exec(source, true, parseErrors);
		expect(brief(rust.violations)).toStrictEqual(brief(ts.violations));
	});

	// The rules run in the order of the configuration in one engine and in the order of the registry in the other
	it.each(sources)('leave the rules with the violations of the TypeScript engine: %j', async source => {
		const ts = await exec(source, false, parserRules);
		const rust = await exec(source, true, parserRules);
		expect(brief(rust.violations).toSorted()).toStrictEqual(brief(ts.violations).toSorted());
	});

	it.each<[string, NonNullable<Config['rules']>, number]>([
		// An element whose tag the source omits, and one that the parser makes again
		['<!doctype html><html><p>b', { 'require-attr': 'lang' }, 4],
		['<p><b a>x<p>y', { 'require-attr': 'id' }, 4],
		['<body><p>a</br>b</p></body>', { 'no-restricted-element': ['br'] }, 1],
		['<svg><title></title><path/></svg><svg><desc>a</desc></svg>', { 'require-accessible-name': true }, 1],
		['<svg aria-label=" "></svg><svg><title>a</title></svg>', { 'require-accessible-name': true }, 0],
		['<div><table>x<body>y</table><body>z</div><body>w', { 'no-stray-head-or-body-tag': true }, 3],
		['<ul></b><li></i>a</ul>', { 'no-orphaned-end-tag': true, 'permitted-contents': true }, 2],
	])('leave what is not a tag of the source to the rules as the TypeScript engine does: %j', async (...args) => {
		const [source, config, count] = args;
		const ts = await exec(source, false, { rules: config });
		const rust = await exec(source, true, { rules: config });
		expect(brief(rust.violations)).toStrictEqual(brief(ts.violations));
		expect(rust.violations).toHaveLength(count);
	});

	it.each(differences)('$why', async ({ source, config, ts, rust }) => {
		expect(brief((await exec(source, false, config)).violations)).toStrictEqual(ts);
		expect(brief((await exec(source, true, config)).violations)).toStrictEqual(rust);
	});

	it.each([
		[
			'<p>\n  a &xyz; b &amp c</p>',
			['2:9 unknown-named-character-reference', '2:17 missing-semicolon-after-character-reference'],
		],
		['<!--c--!><!-->', ['1:9 incorrectly-closed-comment', '1:14 abrupt-closing-of-empty-comment']],
		['<!doctype html><table><td></b>x', []],
		['a', []],
		['<p>\r\n😀</b a>&xyz;', ['2:8 end-tag-with-attributes', '2:13 unknown-named-character-reference']],
	])('are at the place of the code: %j', async (source, expected) => {
		const { violations } = await exec(source, true, parseErrors);
		expect(
			violations.map(v => `${v.line}:${v.col} ${v.message.replace('Parser conformance error: ', '')}`),
		).toStrictEqual(expected);
	});

	it('are off by default', async () => {
		expect((await exec('<p a a>', true, {})).violations).toStrictEqual([]);
	});

	it('take a severity for each code', async () => {
		const config: Config = { severity: { parseError: { 'duplicate-attribute': 'info' } } };
		expect((await exec('<p a a>&xyz;', true, config)).violations).toStrictEqual([
			{
				ruleId: 'parse-error',
				severity: 'info',
				message: 'Parser conformance error: duplicate-attribute',
				line: 1,
				col: 7,
				raw: 'a',
			},
		]);
	});

	it.each([true, false])('are left to the rule that reports the same (%s)', async value => {
		const config: Config = { ...parseErrors, rules: { 'no-duplicate-attr': value } };
		const ts = await exec('<p a a>&xyz;', false, config);
		const rust = await exec('<p a a>&xyz;', true, config);
		expect(brief(rust.violations)).toStrictEqual(brief(ts.violations));
		expect(rust.violations.map(v => v.message)).not.toContain('Parser conformance error: duplicate-attribute');
	});

	it('are left to the same rules as in the TypeScript engine', async () => {
		const mirrors = Object.entries(rules).filter(([, rule]) => rule.meta?.mirrorsParseErrorCodes);
		expect(mirrors.length).toBeGreaterThan(0);
		const source =
			'<html><p a a>&xyz; &amp c &#0; &#x80; &#xD800; &#x110000; &#1; &#; &#x; &#xFDD0; &#38 x</p></template>';
		const messages = async (rust: boolean, rule: string | null) => {
			const config = { ...parseErrors, rules: rule ? { [rule]: false } : {} };
			return (await exec(source, rust, config)).violations.map(v => v.message);
		};
		const all = await messages(true, null);
		for (const [name, rule] of mirrors) {
			const left = await messages(true, name);
			expect(left, name).toStrictEqual(await messages(false, name));
			expect(left, name).toStrictEqual(
				all.filter(message => !rule.meta!.mirrorsParseErrorCodes!.some(code => message.endsWith(`: ${code}`))),
			);
			expect(left.length, name).toBeLessThan(all.length);
		}
	});

	it('do not keep a document from being fixed', async () => {
		const config: Config = {
			...parseErrors,
			rules: { 'case-sensitive-tag-name': true, 'no-orphaned-end-tag': true },
		};
		const source = '<DIV a a>日本語</b>😀</DIV>';
		const ts = await exec(source, false, config, { fix: true });
		const rust = await exec(source, true, config, { fix: true });
		expect(rust.fixedCode).toBe('<div a a>日本語😀</div>');
		expect(rust.fixedCode).toBe(ts.fixedCode);
		expect(brief(rust.violations)).toStrictEqual(brief(ts.violations));
	});

	it('are found in a document or a fragment as `documentMode` says', async () => {
		for (const [documentMode, expected] of [
			['document', ['1:1 parse-error Parser conformance error: missing-doctype []']],
			['fragment', []],
		] as const) {
			const config: Config = { ...parseErrors, parserOptions: { documentMode } };
			const ts = await exec('<p>a</p>', false, config);
			const rust = await exec('<p>a</p>', true, config);
			expect(brief(rust.violations)).toStrictEqual(expected);
			expect(brief(ts.violations)).toStrictEqual(expected);
		}
	});
});

/** A template language reaches the Rust engine as the syntax tree of its TypeScript parser. */
describe.runIf(nativeAddonIsBuilt)('a source of a parser that the Rust engine does not have', () => {
	const php: Config = { parser: { '.php$': '@markuplint/php-parser' } };

	it.each([
		['<p>b</b>c</p>', ['1:5']],
		['<?php echo 1 ?><p title="日😀" a a>é</b></p>', ['1:36']],
		['<ul><li>a</i></li></ul></p>', ['1:10', '1:24']],
		['<div><!--é--></b></div><?= $a ?></table>', ['1:14', '1:33']],
	])('has the violations of the TypeScript engine, orphaned end tags included: %j', async (source, orphaned) => {
		const config: Config = { ...php, ...parseErrors, rules: parserRules.rules };
		const ts = await exec(source, false, config, { name: 'a.php' });
		const rust = await exec(source, true, config, { name: 'a.php' });
		expect(brief(rust.violations).toSorted()).toStrictEqual(brief(ts.violations).toSorted());
		expect(
			rust.violations.filter(v => v.ruleId === 'no-orphaned-end-tag').map(v => `${v.line}:${v.col}`),
		).toStrictEqual(orphaned);
	});

	it('is fixed as the TypeScript engine fixes it', async () => {
		const config: Config = { ...php, rules: { 'no-orphaned-end-tag': true, 'attr-value-quotes': true } };
		const source = '<?= $a ?>😀<p title=日>b</b>é</p>';
		const ts = await exec(source, false, config, { name: 'a.php', fix: true });
		const rust = await exec(source, true, config, { name: 'a.php', fix: true });
		expect(rust.fixedCode).toBe('<?= $a ?>😀<p title="日">bé</p>');
		expect(ts.fixedCode).toBe(rust.fixedCode);
	});
});
