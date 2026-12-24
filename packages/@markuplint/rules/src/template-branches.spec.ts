import { mlTest } from 'markuplint';
import { describe, expect, test } from 'vitest';

/**
 * What the rules say about a template whose elements are in the branches of a statement, against what they say about the
 * pages that it renders.
 *
 * A template is written here as `[a]…[:]…[/]`: the content when `a` is true, and the one when it is not. The tag of a
 * language takes the place of each of them, with white space in it so that they all have one length: a report has the
 * same place in every language.
 */
const TAG = /\[(\/|:|[a-z]+)\]/g;
const TAG_LENGTH = 24;

type Tags = {
	readonly open: (name: string) => string;
	readonly next: string;
	readonly end: string;
	/** What is after the white space */
	readonly tail: string;
};

const languages: Readonly<Record<string, Tags>> = {
	ejs: { open: name => `<% if (${name}) {`, next: '<% } else {', end: '<% }', tail: ' %>' },
	erb: { open: name => `<% if ${name}`, next: '<% else', end: '<% end', tail: ' %>' },
	php: { open: name => `<?php if ($${name}) :`, next: '<?php else :', end: '<?php endif;', tail: ' ?>' },
	mustache: { open: name => `{{#if ${name}`, next: '{{else', end: '{{/if', tail: '}}' },
	nunjucks: { open: name => `{% if ${name}`, next: '{% else', end: '{% endif', tail: ' %}' },
	liquid: { open: name => `{% if ${name}`, next: '{% else', end: '{% endif', tail: ' %}' },
	smarty: { open: name => `{if $${name}`, next: '{else', end: '{/if', tail: '}' },
	svelte: { open: name => `{#if ${name}`, next: '{:else', end: '{/if', tail: '}' },
};

/** The languages whose tags are apart from the elements. An element of Svelte is in one branch. */
const templateLanguages = Object.keys(languages).filter(language => language !== 'svelte');

function write(template: string, language: string) {
	const { open, next, end, tail } = languages[language]!;
	return template.replaceAll(TAG, (_, tag: string) => {
		const head = tag === ':' ? next : tag === '/' ? end : open(tag);
		return head.padEnd(TAG_LENGTH - tail.length) + tail;
	});
}

/** The pages that the template renders: one for each combination of what the conditions are */
function render(template: string): readonly string[] {
	const tags = [...template.matchAll(TAG)];
	const names = [...new Set(tags.map(([, tag]) => tag!).filter(tag => /[a-z]/.test(tag)))];
	return Array.from({ length: 2 ** names.length }, (_, values) => {
		/** Whether the branch that is read is the one that is rendered, by the statement */
		const open: boolean[] = [];
		let page = '';
		let index = 0;
		for (const { 0: written, 1: tag, index: start } of tags) {
			page += open.every(Boolean) ? template.slice(index, start) : '';
			index = start + written.length;
			if (tag === '/') {
				open.pop();
			} else if (tag === ':') {
				open.push(!open.pop());
			} else {
				open.push(Math.floor(values / 2 ** names.indexOf(tag!)) % 2 === 1);
			}
		}
		return page + template.slice(index);
	});
}

async function lint(code: string, language?: string) {
	const { violations } = await mlTest(code, {
		...(language ? { parser: { '.*': `@markuplint/${language}-parser` } } : {}),
		extends: ['markuplint:recommended'],
		rules: { 'require-h1': false },
	});
	return violations.map(({ ruleId, line, col }) => `${ruleId} ${line}:${col}`);
}

test('the templates are written and rendered as the tests below need', () => {
	const template = 'x[a]b[c]d[:]e[/]f[:]g[/]h';
	expect(render(template)).toStrictEqual(['xgh', 'xbefh', 'xgh', 'xbdfh']);
	expect(write('[a]b[:]c[/]', 'ejs')).toBe(
		'<% if (a) {           %>b<% } else {           %>c<% }                  %>',
	);
});

describe('a template has no report when no page that it renders has one', () => {
	test.each([
		// The branches have whole elements
		'<div>[a]<p id="x">b</p>[:]<p id="x">c</p>[/]</div>',
		'<div>[a]<p id="x">b</p>[:][b]<p id="x">c</p>[:]<p id="x">d</p>[/][/]</div>',
		'<!doctype html><html lang="en"><head><meta charset="utf-8">[a]<title>b</title>[:]<title>c</title>[/]</head><body><p>d</p></body></html>',
		'<fieldset>[a]<legend>b</legend>[:]<legend>c</legend>[/]<p>d</p></fieldset>',
		'<label>a [a]<input name="b">[:]<input name="c">[/]</label>',
		'<div>[a]<h1>b</h1>[:]<h1>c</h1>[/]<h2>d</h2></div>',
		'<table><tbody>[a]<tr><td>b</td><td>c</td></tr>[:]<tr><td>d</td><td>e</td></tr>[/]<tr><td>f</td><td>g</td></tr></tbody></table>',
		'<table><tbody><tr>[a]<td>b</td>[:]<td>c</td>[/]<td>d</td></tr><tr><td>e</td><td>f</td></tr></tbody></table>',
		'<p>a[a]<br>[:]<br>[/]b</p>',
		'<p><time>[a]2020-01-01[:]2021-01-01[/]</time></p>',
		// The start tag of an element is in each branch
		'[a]<div class="b" id="x">[:]<div id="x">[/]<p>c</p></div>',
		'<p>[a]<label class="b">[:]<label>[/]c <input name="d"></label></p>',
		'[a]<details class="b">[:]<details>[/]<summary>c</summary>d</details>',
		'<details>[a]<summary class="b">[:]<summary>[/]c</summary>d</details>',
		'[a]<dl class="b">[:]<dl>[/]<dt>c</dt><dd>d</dd></dl>',
		'<div>[a]<p class="b">[:]<p>[/]c<p>d</p></div>',
		'<ul>[a]<li class="b">[:]<li>[/]c<li>d</ul>',
		'<!doctype html><html lang="en"><head><meta charset="utf-8"><title>a</title></head>[a]<body class="b">[:]<body>[/]<p>c</p></body></html>',
		'[a]<form action="b">[:]<form action="c">[/]<p>d</p></form>',
		// The end tag is
		'<div><p>a</p>[a]</div>[:]</div><hr>[/]<p>b</p>',
		'<div class="b"><p>1</p>[a]</div><div class="b">[:]<hr>[/]<p>2</p></div>',
		'<!doctype html><html lang="en"><head><meta charset="utf-8"><title>a</title></head><body>[a]<p>b</p></body></html>[:]<p>c</p></body></html>[/]',
		// Both are
		'<header>[a]<p class="b"><a href="/">[:]<h1 class="b"><a href="/">[/]c</a>[a]</p>[:]</h1>[/]</header>',
		// One of the branches has them
		'<div class="b">[a]<div class="c">[:]<p>d</p>[/]<p>e</p>[a]</div>[/]<p>f</p></div>',
		'<div class="b">[a]<div class="c">[/]<p>d</p>[a]</div>[:]<hr>[/]<p>e</p></div>',
		'<div><p>[a]<b>[/]c[a]</b>[:]<br>[/]d</p><p>[a]<span>[:]<i>[/]e[a]</span>[:]</i>[/]</p></div>',
		// Attributes
		'<p[a] class="b"[:] class="c"[/]>d</p>',
		'<p[a] id="b"[/]>c</p><p id="d">e</p>',
		'<input[a] type="checkbox"[:] type="text"[/] name="b" aria-label="c">',
	])('%s', async template => {
		for (const page of render(template)) {
			expect({ page, reports: await lint(page) }).toStrictEqual({ page, reports: [] });
		}
		for (const language of templateLanguages) {
			const code = write(template, language);
			expect({ code, reports: await lint(code, language) }).toStrictEqual({ code, reports: [] });
		}
	});
});

test.each([
	['<div>[a]<p id="x">b</p>[/][a]<p id="x">c</p>[/]</div>', ['no-duplicate-id 1:96', 'no-duplicate-id 1:96']],
	[
		'<div>[a]<p id="x">b</p>[:]<p id="x">c</p>[/]<p id="x">d</p></div>',
		['no-duplicate-id 1:111', 'no-duplicate-id 1:111'],
	],
	['<h1>a</h1>[a]<h2>b</h2>[:]<h3>c</h3>[/]', ['no-skipped-heading-level 1:69']],
	['<button>[a][/]</button>', ['require-accessible-name 1:1']],
	['<p>a<br>[a]<br>[:]b[/]</p>', ['no-consecutive-br 1:33']],
	['<p><time>[a]2020-01-01[:]May 5, 2021[/]</time></p>', ['require-datetime 1:4']],
	[
		'<table><tbody><tr><td>a</td><td>b</td></tr><tr>[a]<td>c</td>[:]<td>d</td>[/]</tr></tbody></table>',
		['consistent-table-row-length 1:44'],
	],
])('the reports are the same in every language: %s', async (template, expected) => {
	for (const language of Object.keys(languages)) {
		const reports = await lint(write(template, language), language);
		expect({ language, reports }).toStrictEqual({ language, reports: expected });
	}
});
