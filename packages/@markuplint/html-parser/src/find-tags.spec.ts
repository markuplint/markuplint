import { describe, expect, test } from 'vitest';

import { findTags } from './find-tags.js';
import { isDocumentFragment } from './is-document-fragment.js';
import { HtmlParser } from './parser.js';

const tagsOf = (code: string) =>
	[...findTags(code)]
		.filter(({ kind }) => kind !== 'comment')
		.map(({ kind, name, offset }) => `${kind}${name && ` ${name}`}@${offset}`);

describe('findTags', () => {
	test.each([
		['', []],
		['a < b << c', []],
		['<P class="a">b</P>', ['starttag p@0', 'endtag p@14']],
		['a<br/><br>', ['starttag br@1', 'starttag br@6']],
		['<!DocType html><html>', ['doctype@0', 'starttag html@15']],
		['<!doctypehtml><p>', ['doctype@0', 'starttag p@14']],
		['< p><b>', ['starttag b@4']],
	])('finds the tags and the doctypes: %j', (code, tags) => {
		expect(tagsOf(code)).toStrictEqual(tags);
	});

	test.each([
		['a comment', '<!-- <p> --><b>', ['starttag b@12']],
		['a comment that has a `>`', '<!-- a > <i> --><b>', ['starttag b@16']],
		['a comment that ends at once', '<!--><b><!---><i>', ['starttag b@5', 'starttag i@14']],
		['a comment with another end', '<!-- <p> --!><b>', ['starttag b@13']],
		['a comment without an end', '<b><!-- <p>', ['starttag b@0']],
		['a value', '<a b="<p>" c=\'<p>\'><b>', ['starttag a@0', 'starttag b@19']],
		['a value without an end', '<a b="<p>', ['starttag a@0']],
		['a script', '<script>"<p>"</script><b>', ['starttag script@0', 'endtag script@13', 'starttag b@22']],
		['a script without an end', '<script>"<p>"', ['starttag script@0']],
		['a `textarea`', '<TextArea><p></textarea >', ['starttag textarea@0', 'endtag textarea@13']],
		['a processing instruction', '<?xml version="1.0"?><b>', ['starttag b@21']],
		['a code of a template language', '<% List<String> a; %><b>', ['starttag b@21']],
	])('finds none in %s', (_, code, tags) => {
		expect(tagsOf(code)).toStrictEqual(tags);
	});

	test('tells where each ends', () => {
		const partsOf = (code: string, start?: number) =>
			[...findTags(code, start)].map(
				({ kind, offset, endOffset }) => `${kind} ${endOffset && code.slice(offset, endOffset)}`,
			);
		const code = '<!doctype html><!-- <p> --><a b=">">c</a>';
		expect(partsOf(code)).toStrictEqual([
			'doctype <!doctype html>',
			'comment <!-- <p> -->',
			'starttag <a b=">">',
			'endtag </a>',
		]);
		expect(partsOf(code, 27)).toStrictEqual(['starttag <a b=">">', 'endtag </a>']);
		expect(partsOf('<p><b class="<i>')).toStrictEqual(['starttag <p>', 'starttag null']);
		expect(partsOf('<p></b <i')).toStrictEqual(['starttag <p>', 'endtag null']);
		expect(partsOf('<p><!-- <i>')).toStrictEqual(['starttag <p>', 'comment null']);
	});

	test('reads a quotation mark that starts no value as the tokenizer does', () => {
		expect(tagsOf("<a b'c><p>")).toStrictEqual(['starttag a@0', 'starttag p@7']);
	});

	test('takes a time that grows as the source does', () => {
		const timeOf = (code: string) => {
			const start = performance.now();
			tagsOf(code);
			return performance.now() - start;
		};
		for (const [code, tail] of [
			['<a b="c" d=e f', ''],
			['<a b="', '"'],
		] as const) {
			timeOf(code.repeat(20_000) + tail);
			const short = Math.max(timeOf(code.repeat(20_000) + tail), 1);
			// Ten times the source: a hundred times the time when each part of it is read again from every other one
			expect(timeOf(code.repeat(200_000) + tail) / short).toBeLessThan(50);
		}
	});
});

describe('a document', () => {
	test.each([
		'<!doctype html><html>',
		'<!doctypehtml>',
		'<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Strict//EN"\n\t"http://www.w3.org/TR/xhtml1/DTD/xhtml1-strict.dtd">',
		'<!doctype svg>',
		'<html/>',
		'\uFEFF<!doctype html>',
		'<!-- c --><!doctype html>',
		'<!-- c --><html>',
		'<!-- a -->\n<!-- <p> -->\n<html>',
		'<?xml version="1.0"?><!doctype html>',
		'{{!-- c --}}\n<!doctype html>',
		'<%@ page language="java" %><!doctype html>',
		'---\nlayout: a\n---\n<html>',
		'See the <html> tag',
	])('starts with a doctype or `<html>`, after what is no element: %j', code => {
		expect(isDocumentFragment(code)).toBe(false);
	});

	test.each([
		'<style>a{}</style><!doctype html><html>',
		'<cfset a = 1>\n<!doctype html>\n<body>',
		'<c:set var="a" value="b"/>\n<html>\n<head>',
		'<c:set var="a" value="b"/><html><body>',
		'<head></head><html><body>',
	])('has two of the parts of a document after an element: %j', code => {
		expect(isDocumentFragment(code)).toBe(false);
	});

	test.each([
		'<!-- \n<html> --><p>a</p>',
		'<p title="<!doctype html>">a</p>',
		'<textarea>\n<!doctype html>\n</textarea>',
		'<script>\n"<html>"</script>',
		'<html-element></html-element>',
		'<p>a</p>\n<html>',
		'<p>a</p>\n<html></html>',
		'<pre>\n<!doctype html>\n</pre>',
		'<div>a<html>b</div>',
		'<head></head><body></body>',
	])('is not what has none of them, one alone after an element, or one in what is not markup: %j', code => {
		expect(isDocumentFragment(code)).toBe(true);
	});

	test.each([
		['<% a %><!doctype html><p>', false],
		['<% "<p>" %>\n<html>', false],
		['<html<% a %>>', false],
		['<%# <html> %>\n<p>a</p>', true],
	])('after a block of a template language: %j', (code, isFragment) => {
		const parser = new HtmlParser({ ignoreTags: [{ type: 'block', start: '<%', end: '%>' }] });
		expect(parser.parse(code).isFragment).toBe(isFragment);
	});
});

describe('a source that starts with `<head>` or `<body>`', () => {
	const nodesOf = (code: string) =>
		new HtmlParser({ ignoreTags: [{ type: 'block', start: '<%', end: '%>' }] })
			.parse(code)
			.nodeList.map(node => `${node.type} ${node.raw}`);

	test.each(['<!-- c -->', '<% a %>', '{{> a }}', '\uFEFF', '<?php a() ?>'])('has the element after %j', before => {
		expect(nodesOf(`${before}<head><title>a</title></head><body class="a"><p>b</p></body>`).slice(1)).toStrictEqual(
			[
				'starttag <head>',
				'starttag <title>',
				'text a',
				'endtag </title>',
				'endtag </head>',
				'starttag <body class="a">',
				'starttag <p>',
				'text b',
				'endtag </p>',
				'endtag </body>',
			],
		);
	});

	test('has the element after an end tag that another file has the start tag of', () => {
		expect(nodesOf('</head><body><p>a</p></body>')).toStrictEqual([
			'invalid </head>',
			'starttag <body>',
			'starttag <p>',
			'text a',
			'endtag </p>',
			'endtag </body>',
		]);
	});

	test('has it with a block that gives it attributes', () => {
		expect(nodesOf('<body<% attrs() %>><p>a</p></body>')).toStrictEqual([
			'starttag <body<% attrs() %>>',
			'starttag <p>',
			'text a',
			'endtag </p>',
			'endtag </body>',
		]);
	});
});
