import path from 'node:path';

import { mlTest } from 'markuplint';
import { describe, expect, test } from 'vitest';

import type rules from './index.js';

/**
 * A markup that each rule reports, with the value and the options that it needs for it. The rule that is left out
 * reports nothing with the bundled spec data (its JSDoc).
 */
const inputs: Readonly<
	Record<Exclude<keyof typeof rules, 'no-aria-on-unsupported-element'>, readonly [html: string, setting?: object]>
> = {
	'aria-prop-requires-role': ['<cite ARIA-PRESSED="true"></cite>'],
	'attr-order': ['<input readonly disabled />'],
	'attr-value-quotes': ["<div class='a'></div>"],
	'case-sensitive-attr-name': ['<div CLASS="a"></div>'],
	'case-sensitive-tag-name': ['<DIV data-lowercase></DIV>'],
	'class-naming': ['<div class="b"></div>', { value: '/^a$/' }],
	'consistent-table-row-length': ['<table><tr><th></th><th></th></tr><tr><td></td></tr></table>'],
	'element-supports-aria-prop': ['<br aria-atomic="true">'],
	'form-attr-references-form': ['<div id="x"></div><input form="x">'],
	'head-element-order': ['<html><head><title>Title</title><meta charset="UTF-8"></head><body></body></html>'],
	'heading-levels-match-aria': ['<section headingoffset="1"><h1>x</h1></section>'],
	'input-list-references-datalist': ['<div id="x"></div><input list="x">'],
	'itemprop-requires-itemscope': ['<div itemprop="a"></div>'],
	'label-for-references-labelable': ['<div id="x"></div><label for="x">a</label>'],
	'label-has-control': ['<label>foo</label>'],
	'label-no-multiple-controls': ['<label><input><input></label>'],
	'link-types': ['<link rel="self">'],
	'map-id-name-match': ['<map id="a" name="b"></map>'],
	'meta-charset-position': [`<!doctype html><!--${'a'.repeat(1024)}--><meta charset="utf-8">`],
	'meter-value-bounds': ['<meter value="2">2</meter>'],
	'no-abstract-role': ['<div role="roletype"></div>'],
	'no-always-matching-source': ['<picture><source><source srcset="y"><img src="z" alt=""></picture>'],
	'no-ambiguous-navigable-target-names': ['<a href="path/to" target="self"></a>'],
	'no-aria-hidden-on-hidden-until-found': ['<div hidden="until-found" aria-hidden="true"></div>'],
	'no-aria-on-presentational-children': ['<div role="button"><span ROLE="img"></span></div>'],
	'no-aria-owns-on-presentational-children': ['<button type="button" aria-owns="">Save</button>'],
	'no-boolean-attr-value': ['<input required=required />'],
	'no-broken-fragment-link': [
		'<!doctype html><html><head><title>t</title></head><body><a href="#main">a</a></body></html>',
	],
	'no-circular-aria-owns': ['<div id="a" aria-owns="a"></div>'],
	'no-consecutive-br': ['<p>text<br><br></p>'],
	'no-content-after-body': ['<html><body></body><p>a</p></html>'],
	'no-contradictory-aria-prop': ['<input required aria-required="false">'],
	'no-default-aria-value': ['<h3 aria-level="3">a</h3>'],
	'no-default-value': ['<input size="20">'],
	'no-deprecated-aria-prop': ['<div role="button" aria-errormessage="x"></div>'],
	'no-deprecated-attr': ['<a NAME="top">Top</a>'],
	'no-deprecated-element': ['<fencedframe></fencedframe>'],
	'no-deprecated-role': ['<div role="directory"></div>'],
	'no-disallowed-ancestor': ['<main><main>text</main></main>'],
	'no-disallowed-attr': ['<link import="foo">'],
	'no-duplicate-aria-owns': ['<div aria-owns="a"></div><div aria-owns="a"></div><p id="a"></p>'],
	'no-duplicate-attr': ['<div k K></div>'],
	'no-duplicate-autofocus': ['<input autofocus><input autofocus>'],
	'no-duplicate-dt': ['<dl><dt>a</dt><dt>a</dt><dd></dd></dl>'],
	'no-duplicate-h1': ['<html><body><h1>text</h1><h1>text</h1></body></html>'],
	'no-duplicate-id': ['<div id="a"><p id="a"></p></div>'],
	'no-duplicate-sibling-attr': [
		'<video><track kind="subtitles" src="a.vtt" default><track kind="captions" src="b.vtt" default></video>',
	],
	'no-duplicate-visible-main': ['<main></main><main></main>'],
	'no-empty-palpable-content': ['<p></p>'],
	'no-empty-table-track': ['<table><tr><td>a</td></tr><tr></tr></table>'],
	'no-event-handler-attr': ['<div onclick="e => e"></div>'],
	'no-experimental-features': ['<time hour12="">t</time>'],
	'no-extra-selected-options': ['<select><option selected></option><option selected></option></select>'],
	'no-focusable-in-aria-hidden': ['<button aria-hidden="true">click</button>'],
	'no-hardcoded-id': ['<div id="foo"></div>'],
	'no-ineffective-attr': ['<div xml:space="preserve">x</div>'],
	'no-input-file-value': ['<input type="FILE" value="x">'],
	'no-invalid-aria-prop-value': ['<h2 aria-level="2.5">a</h2>'],
	'no-invalid-attr-value': ['<img src="" alt>'],
	'no-malformed-character-reference': ['<p>&#;</p>'],
	'no-mismatched-aspect-ratio': [
		'<img src="/50x50.png" width="100" height="50" alt="">',
		{ options: { documentRoot: path.join(import.meta.dirname, 'no-mismatched-aspect-ratio', 'fixtures') } },
	],
	'no-mixed-srcset-descriptors': ['<img srcset="small.png 480w, large.png" src="small.png" alt="photo">'],
	'no-nested-top-level-landmark': ['<html><body><main><main></main></main></body></html>'],
	'no-nonstandard-features': ['<canvas moz-opaque></canvas>'],
	'no-obsolete-attr': ['<img align="top">'],
	'no-obsolete-doctype': [
		'<!DOCTYPE HTML PUBLIC "-//W3C//DTD HTML 4.01//EN" "http://www.w3.org/TR/html4/strict.dtd"><p>a</p>',
	],
	'no-obsolete-element': ['<font></font>'],
	'no-orphaned-end-tag': ['<div>a</span>b</div>'],
	'no-prohibited-naming': ['<rt aria-label="x">y</rt>'],
	'no-pseudo-list': ['<p>・a</p>'],
	'no-redundant-accessible-name': ['<img alt="Photo" aria-label="X">'],
	'no-redundant-aria-prop': ['<input required aria-required="true">'],
	'no-redundant-role': ['<nav role="navigation"></nav>'],
	'no-refer-to-non-existent-id': [
		'<!doctype html><html><head><title>a</title></head><body><label for="a">a</label></body></html>',
	],
	'no-restricted-attr': ['<div X-ATTR></div>', { options: { disallowAttrs: ['x-attr'] } }],
	'no-restricted-element': ['<div><p>a</p></div>', { value: ['p'] }],
	'no-skipped-heading-level': ['<h1>a</h1><h3>b</h3>'],
	'no-stray-head-or-body-tag': ['<div>a</head>b</div>'],
	'no-stray-start-tag-or-doctype': ['<div>a<td>b</div>'],
	'no-table-cell-overlap': ['<table><tr><td></td><td rowspan="2"></td></tr><tr><td colspan="2"></td></tr></table>'],
	'no-table-span-overflow': ['<table><tr><td rowspan="3">a</td></tr></table>'],
	'no-unclosed-element-at-eof': ['<div><time>'],
	'no-unescaped-char': ['<p>a < b</p>'],
	'no-unknown-attr': ['<a as="span"></a>'],
	'no-unknown-role': ['<div role="foo"></div>'],
	'no-unpaired-srcset-sizes': ['<img srcset="image.png" sizes="100vw" src="image.png" alt="photo">'],
	'no-unsupported-browser-features': ['<dialog></dialog>', { options: { browserslist: 'ie 11' } }],
	'permitted-contents': ['<ul>TEXT</ul>'],
	'permitted-roles': ['<install role="none"></install>'],
	'placeholder-label-option': ['<select required></select>'],
	'progress-value-bounds': ['<progress value="5"></progress>'],
	'require-accessible-name': ['<button></button>'],
	'require-adjacent-popover': ['<button popovertarget="a">a</button><p>b</p><div id="a" popover>c</div>'],
	'require-ancestor': ['<div><area alt="x" href="#"></div>'],
	'require-aria-prop': ['<div role="slider"></div>'],
	'require-attr': ['<img>'],
	'require-datetime': ['<time>a</time>'],
	'require-dialog-autofocus': ['<button command="show-modal" commandfor="d">Open</button><dialog id="d"></dialog>'],
	'require-doctype': ['<html></html>'],
	'require-element': ['<html><head></head></html>', { value: ['meta[charset="UTF-8"]'] }],
	'require-end-tag': ['<html><body></body>'],
	'require-h1': ['<html><body>text</body></html>'],
	'require-landmark-label': ['<html><body><nav></nav><nav></nav></body></html>'],
	'require-owned-elements': ['<ul></ul>'],
	'require-parent-role': ['<div><div role="listitem">a</div></div>'],
	'role-supports-aria-prop': ['<div role="heading" aria-pressed="true"></div>'],
	'sizes-auto-requires-lazy-loading': ['<img srcset="s.png 480w" sizes="AUTO" src="s.png" alt="p">'],
	'tab-requires-tabpanel': ['<div role="tablist"><div role="tab" aria-selected="true">a</div></div>'],
	'usemap-references-map': [
		'<!doctype html><html><head><title>a</title></head><body><img src="a.png" alt="" usemap="#m"></body></html>',
	],
	'valid-importmap': ['<script type="importmap"></script>'],
	'valid-speculation-rules': ['<script type="speculationrules">{</script>'],
};

/**
 * What these report is about the document: there is no element to turn them off for.
 */
const aboutDocument: ReadonlySet<string> = new Set([
	'no-obsolete-doctype',
	'require-doctype',
	'require-element',
	'require-h1',
]);

const cases = Object.entries(inputs).map(([name, [html, setting]]) => ({ name, html, setting: setting ?? true }));

async function lint(html: string, config: Parameters<typeof mlTest>[1]) {
	const { violations } = await mlTest(html, config);
	return violations;
}

describe('a rule reads the setting of the element that it reports', () => {
	test.each(cases)('$name reports nothing when it is off for every element', async ({ name, html, setting }) => {
		const rules = { [name]: setting };
		expect(await lint(html, { rules })).not.toStrictEqual([]);

		const violations = await lint(html, { rules, nodeRules: [{ selector: '*', rules: { [name]: false } }] });
		expect(violations.length > 0).toBe(aboutDocument.has(name));
	});

	test.each(cases.filter(({ name }) => !aboutDocument.has(name)))(
		'$name reports the same when a selector alone turns it on',
		async ({ name, html, setting }) => {
			const rules = { [name]: setting };
			expect(await lint(html, { nodeRules: [{ selector: '*', rules }] })).toStrictEqual(
				await lint(html, { rules }),
			);
		},
	);
});
