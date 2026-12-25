import type { MLASTNodeTreeItem } from '@markuplint/ml-ast';
import type { StatementEvent } from '@markuplint/parser-utils';

import { describe, expect, test } from 'vitest';

import { HtmlParser } from './index.js';

/** A template language with `{if a}`, `{elseif b}`, `{else}` and `{/if}`, and `{else/if}` for the last two in one block */
function readStatements(code: string): readonly StatementEvent[] {
	const [name, expression] = code.split(' ');
	switch (name) {
		case 'if': {
			return [{ kind: 'open', name, type: 'if', expression }];
		}
		case 'elseif': {
			return [{ kind: 'next', type: 'if:elseif', expression }];
		}
		case 'else': {
			return [{ kind: 'next', type: 'else' }];
		}
		case '/if': {
			return [{ kind: 'close', name: 'if' }];
		}
		case 'else/if': {
			return [
				{ kind: 'next', type: 'else' },
				{ kind: 'close', name: 'if' },
			];
		}
		default: {
			return [];
		}
	}
}

const parser = new HtmlParser({ ignoreTags: [{ type: 'block', start: '{', end: '}', readStatements }] });

/** What every node but the texts, the blocks and the end tags is: `raw < parent = end tags` */
function elementsOf(code: string) {
	const { nodeList } = parser.parse(code);
	const nameOf = (node: MLASTNodeTreeItem | undefined) => node && (node.raw || `[${node.nodeName}]`);
	return nodeList.flatMap(node => {
		if (node.type === 'invalid') {
			return [`invalid ${node.raw}`];
		}
		if (node.type !== 'starttag') {
			return [];
		}
		const parent = nameOf(nodeList.find(other => other.uuid === node.parentNodeUuid));
		const endTags = nodeList.flatMap(other =>
			other.type === 'endtag' && other.pairNodeUuid === node.uuid
				? [`${other.raw}${other.offset}${other.uuid === node.pairNodeUuid ? '*' : ''}`]
				: [],
		);
		return [
			`${nameOf(node)} < ${parent ?? null} = ${[...endTags, ...(node.sharesEndTag ? ['shared'] : [])].join(' ')}`,
		];
	});
}

describe('a start tag in each branch', () => {
	test('the elements are siblings, and the end tag after them is that of both', () => {
		expect(elementsOf('<div>{if a}<ul class="a">{else}<ul>{/if}<li>b</li></ul></div>')).toStrictEqual([
			'<div> < null = </div>55*',
			'<ul class="a"> < <div> = shared',
			'<ul> < <div> = </ul>50*',
			'<li> < <ul> = </li>45*',
		]);
	});

	test('there may be any number of branches', () => {
		expect(elementsOf('{if a}<p id="a">{elseif b}<p id="b">{elseif c}{else}<p>{/if}t</p>')).toStrictEqual([
			'<p id="a"> < null = shared',
			'<p id="b"> < null = shared',
			'<p> < null = </p>61*',
		]);
	});

	test('a branch may have more than one', () => {
		expect(elementsOf('{if a}<b><i>{else}<b><i>{/if}t</i></b>')).toStrictEqual([
			'<b> < null = shared',
			'<i> < <b> = shared',
			'<b> < null = </b>34*',
			'<i> < <b> = </i>30*',
		]);
	});

	test('one that the end tag is not for has none', () => {
		expect(elementsOf('<div>{if a}<div class="a"><p>{else}<div>{/if}t</div></div>')).toStrictEqual([
			'<div> < null = </div>52*',
			'<div class="a"> < <div> = shared',
			'<p> < <div class="a"> = ',
			'<div> < <div> = </div>46*',
		]);
		expect(elementsOf('{if a}<ul>{else}<ol>{/if}<li>b</li></ol>')).toStrictEqual([
			'<ul> < null = ',
			'<ol> < null = </ol>35*',
			'<li> < <ol> = </li>30*',
		]);
	});

	test('neither has an end tag', () => {
		expect(elementsOf('{if a}<div id="a">{else}<div>{/if}<p>b</p>')).toStrictEqual([
			'<div id="a"> < null = ',
			'<div> < null = ',
			'<p> < <div> = </p>38*',
		]);
	});

	test('what follows is in the element of the branch that has one', () => {
		expect(elementsOf('<div>{if a}<a href="b">{else}{/if}<i>b</i>{if a}</a>{else}{/if}</div>')).toStrictEqual([
			'<div> < null = </div>63*',
			'<a href="b"> < <div> = </a>48*',
			'<i> < <a href="b"> = </i>38*',
		]);
	});

	test('one in a statement in a branch', () => {
		expect(elementsOf('{if a}{if b}<p id="b">{else}<p id="c">{/if}{else}<p>{/if}t</p>')).toStrictEqual([
			'<p id="b"> < null = shared',
			'<p id="c"> < null = shared',
			'<p> < null = </p>58*',
		]);
	});

	test('a `form`, which another one cannot be in', () => {
		expect(elementsOf('{if a}<form id="a">{else}<form>{/if}<p>b</p></form>')).toStrictEqual([
			'<form id="a"> < null = shared',
			'<form> < null = </form>44*',
			'<p> < <form> = </p>40*',
		]);
	});

	test('a part of a table, with what the source omits', () => {
		expect(elementsOf('<table>{if a}<tr id="a">{else}<tr>{/if}<td>b</td></tr></table>')).toStrictEqual([
			'<table> < null = </table>54*',
			'[tbody] < <table> = ',
			'<tr id="a"> < [tbody] = shared',
			'<tr> < [tbody] = </tr>49*',
			'<td> < <tr> = </td>44*',
		]);
	});

	test('a tag whose end tag may be omitted', () => {
		expect(elementsOf('<ul><li>a{if a}<li>b{else}<li>c{/if}<li>d</ul>')).toStrictEqual([
			'<ul> < null = </ul>41*',
			'<li> < <ul> = ',
			'<li> < <ul> = ',
			'<li> < <ul> = ',
			'<li> < <ul> = ',
		]);
	});

	test('`body`, of which a document has one', () => {
		expect(
			elementsOf('<html><head>{if a}</head><body id="a"><div>{else}</head><body><div>{/if}b</div></body></html>'),
		).toStrictEqual([
			'<html> < null = </html>86*',
			'<head> < <html> = </head>18* </head>49',
			'<body id="a"> < <html> = </body>79*',
			'<div> < <body id="a"> = shared',
			'invalid <body>',
			'<div> < <body id="a"> = </div>73*',
		]);
	});
});

describe('what the state is put back to', () => {
	test('the last branch is empty, and one block has the tags of both its ends', () => {
		expect(elementsOf('{if a}<b>{else/if}<u></u></b>')).toStrictEqual([
			'<b> < null = </b>25*',
			'<u> < <b> = </u>21*',
		]);
	});

	test('a formatting element that is made again in a branch is not one of the branch', () => {
		expect(elementsOf('<p><b></p>{if a}<div>{else}t{/if}<u></u></div>')).toStrictEqual([
			'<p> < null = </p>6*',
			'<b> < <p> = ',
			'<div> < null = </div>40*',
			'[b] < <div> = ',
			'<u> < [b] = </u>36*',
			'[b] < null = ',
		]);
	});

	test('one that is made again in each branch names the element before the statement', () => {
		const { nodeList } = parser.parse('<p><b id="c">{if a}<div>s</div>{else}<ul>t</ul>{/if}</b></p>');
		const bold = nodeList.filter(node => node.type === 'starttag').filter(({ nodeName }) => nodeName === 'b');
		expect(bold.map(({ raw, reconstructedFromUuid }) => [raw, reconstructedFromUuid])).toStrictEqual([
			['<b id="c">', undefined],
			['', bold[0]?.uuid],
			['', bold[0]?.uuid],
		]);
	});

	test('those of a formatting element before a cell are not made again in the cell', () => {
		expect(elementsOf('<p><b></p><table><tr><td>{if a}<i>{else}<u>{/if}t</td></tr></table>')).toStrictEqual([
			'<p> < null = </p>6*',
			'<b> < <p> = ',
			'<table> < null = </table>59*',
			'[tbody] < <table> = ',
			'<tr> < [tbody] = </tr>54*',
			'<td> < <tr> = </td>49*',
			'<i> < <td> = ',
			'<u> < <td> = ',
		]);
	});

	test('a `template`', () => {
		expect(elementsOf('<b><table>{if a}<template>{else}</table></b>{/if}')).toStrictEqual([
			'<b> < null = </b>40*',
			'<table> < <b> = </table>32*',
			'<template> < <table> = ',
		]);
	});

	test('`body`, when nothing else is open', () => {
		expect(elementsOf('<html>{if a}<body id="a">{else}<body>{/if}<p>b</p></body></html>')).toStrictEqual([
			'<html> < null = </html>57*',
			'[head] < <html> = ',
			'<body id="a"> < <html> = </body>50*',
			'invalid <body>',
			'<p> < <body id="a"> = </p>46*',
		]);
	});

	test('after `body`, when nothing is open in it', () => {
		const { nodeList } = parser.parse('<html><body></body>{if a}<i>{else}<!--c-->{/if}</html>');
		const comment = nodeList.find(node => node.type === 'comment');
		expect(nodeList.find(node => node.uuid === comment?.parentNodeUuid)?.raw).toBe('<html>');
	});

	test('the end tag that closed an element in the branch is still its own', () => {
		expect(elementsOf('<p>{if a}</p></p>{/if}')).toStrictEqual([
			'<p> < null = </p>9*',
			'[p] < null = ',
			'invalid </p>',
		]);
		expect(elementsOf('<tr>{if a}</table>{/if}')).toStrictEqual(['<tr> < null = ', 'invalid </table>']);
	});
});

test('only the element that is open at the end of its branch, and that another branch goes on after, is cut', () => {
	const cut = (code: string) =>
		parser.parse(code).nodeList.flatMap(node => (node.type === 'starttag' && node.isCutByBranch ? [node.raw] : []));
	expect(cut('{if a}<ul id="a"><li id="b">{else}<ul id="c"><li id="d">{/if}e</li></ul>')).toStrictEqual([
		'<ul id="a">',
		'<li id="b">',
	]);
	expect(cut('{if a}<ul id="a"><li>b</li></ul>{else}<ul id="c"></ul>{/if}')).toStrictEqual([]);
	expect(cut('{if a}<ul id="a">{/if}b{if a}</ul>{/if}')).toStrictEqual([]);
	// Each of the two is the one of a page
	expect(cut('{if !a}<h1 id="a">{/if}{if a}<h1 id="b">{/if}')).toStrictEqual(['<h1 id="b">']);
	expect(cut('<table>t{if a}<div id="a">{/if}{if !a}<div id="b">{/if}')).toStrictEqual(['<div id="b">']);
	// Never rendered
	expect(cut('{if !a}{if a}<b>{/if}{/if}')).toStrictEqual([]);
	// The second one closes the first one in each page
	expect(cut('{if a}<table>{/if}<td>{if !a}<td></td>{/if}')).toStrictEqual([]);
	// Nothing tells of `b` what `a` is
	expect(cut('{if b}{if !a}<i>{/if}{/if}</i>{if a}<b>{/if}')).toStrictEqual([]);
});

describe('an end tag in each branch', () => {
	test('each of them closes the element that is open before the statement', () => {
		expect(elementsOf('<div id="a"><div id="b">c{if a}</div>{else}</div><hr>{/if}</div>')).toStrictEqual([
			'<div id="a"> < null = </div>58*',
			'<div id="b"> < <div id="a"> = </div>31 </div>43*',
			'<hr> < <div id="a"> = ',
		]);
	});

	test('an element in one of the same name', () => {
		expect(elementsOf('{if a}<b>{else}<i>{/if}{if a}<b>t</b></b>{else}</i>{/if}')).toStrictEqual([
			'<b> < null = </b>37*',
			'<i> < null = </i>47*',
			'<b> < <i> = </b>33*',
		]);
	});

	test('an element after the start tags, in one of them', () => {
		expect(elementsOf('{if a}<div>{/if}<b>t{if !a}</b>{else}</b></div>{/if}')).toStrictEqual([
			'<div> < null = </div>41*',
			'<b> < <div> = </b>27 </b>37*',
		]);
	});

	test('one end tag in a condition of its own is that of the element of each branch', () => {
		expect(elementsOf('{if a}<div class="a">{else}<div>{/if}t{if c}</div>{/if}')).toStrictEqual([
			'<div class="a"> < null = shared',
			'<div> < null = </div>44*',
		]);
		// Not of one with an element in it that is not closed, when there is another one
		expect(elementsOf('{if a}<section><div>{elseif b}<section>{else}<i>{/if}t{if c}</section>{/if}')).toStrictEqual(
			['<section> < null = ', '<div> < <section> = ', '<section> < null = </section>60*', '<i> < null = '],
		);
	});

	test('in a branch of a statement around the others', () => {
		expect(elementsOf('{if c}{if a}<div><b>{else}<div>{/if}</div>{/if}')).toStrictEqual([
			'<div> < null = shared',
			'<b> < <div> = ',
			'<div> < null = </div>36*',
		]);
	});

	test('a table in a cell, and text before the end tag', () => {
		expect(
			elementsOf('{if a}<table><tr><td><table>{else}<table>{/if}t</table>{if a}</td></tr></table>{/if}'),
		).toStrictEqual([
			'<table> < null = </table>71*',
			'[tbody] < <table> = ',
			'<tr> < [tbody] = </tr>66*',
			'<td> < <tr> = </td>61*',
			'<table> < <td> = shared',
			'<table> < null = </table>47*',
		]);
	});

	test('`</p>` makes an element when the page has none that is open', () => {
		expect(elementsOf('{if a}<i>{/if}{if !a}</p>{/if}')).toStrictEqual([
			'<i> < null = ',
			'[p] < <i> = ',
			'invalid </p>',
		]);
		expect(elementsOf('<p>{if a}<b>{else}<i>{/if}<div>{if a}</p>{/if}</div>')).toStrictEqual([
			'<p> < null = ',
			'<b> < <p> = ',
			'<i> < <p> = ',
			'<div> < null = </div>46*',
			'[p] < <div> = ',
			'invalid </p>',
		]);
	});

	test('an element that a start tag closes in each page', () => {
		expect(elementsOf('{if a}<p id="a">{else}<p>{/if}t<div>t</div></p>')).toStrictEqual([
			'<p id="a"> < null = ',
			'<p> < null = ',
			'<div> < null = </div>37*',
			'[p] < null = ',
			'invalid </p>',
		]);
		expect(elementsOf('{if a}<p>{else}<div>{/if}<ul></ul>{if a}</p>{else}</div>{/if}')).toStrictEqual([
			'<p> < null = ',
			'<div> < null = </div>50*',
			'<ul> < <div> = </ul>29*',
			'[p] < <div> = ',
			'invalid </p>',
		]);
		expect(elementsOf('<ruby>{if a}<span>{else}<b>{/if}<p>t{if a}<rp></span>{/if}')).toStrictEqual([
			'<ruby> < null = ',
			'<span> < <ruby> = </span>46*',
			'<b> < <ruby> = ',
			'<p> < <b> = ',
			'<rp> < <b> = ',
		]);
	});

	test('an element that a start tag closes in one page', () => {
		expect(elementsOf('{if !a}<p>x{/if}<div>y</div>{if a}<h1>{/if}<u>z</u>{if a}</h1>{/if}')).toStrictEqual([
			'<p> < null = ',
			'<div> < null = </div>22*',
			'<h1> < null = </h1>57*',
			'<u> < <h1> = </u>47*',
		]);
	});

	test.each([
		[
			'{if a}<td><table>{else}<div>{/if}</td>',
			['<td> < null = ', '<table> < <td> = ', '<div> < null = ', 'invalid </td>'],
		],
		[
			'{if a}<span><div>{else}<div>{/if}</span>',
			['<span> < null = ', '<div> < <span> = ', '<div> < null = ', 'invalid </span>'],
		],
		[
			'{if a}<div><object>{else}<p>{/if}</div>',
			['<div> < null = ', '<object> < <div> = ', '<p> < null = ', 'invalid </div>'],
		],
	])('one that an element between the two makes the parser ignore: %s', (code, elements) => {
		expect(elementsOf(code)).toStrictEqual(elements);
	});

	test('one that is written for the element of each branch, in a condition of its own', () => {
		// `</section>` leaves the `div` open in the page with the first branch, which has the end tags after it
		expect(
			elementsOf('{if a}<section><div>{else}<section>{/if}t{if c}</section>{/if}{if d}</div></section>{/if}'),
		).toStrictEqual([
			'<section> < null = </section>74*',
			'<div> < <section> = </div>68*',
			'<section> < null = </section>47*',
		]);
	});

	test('one that a tag of the other branch closes', () => {
		expect(elementsOf('<p>a{if a}<div>b</div>{else}c{/if}')).toStrictEqual([
			'<p> < null = ',
			'<div> < null = </div>16*',
		]);
	});

	test.each([
		[
			'<div>{if a}<a>{else}<span>{/if}t{if a}</a>{else}</span>{/if}</div>',
			['<div> < null = </div>60*', '<a> < <div> = </a>38*', '<span> < <div> = </span>48*'],
		],
		[
			'<div>{if a}<p>{else}<div>{/if}t{if a}</p>{else}</div>{/if}</div>',
			['<div> < null = </div>58*', '<p> < <div> = </p>37*', '<div> < <div> = </div>47*'],
		],
		[
			'<div>{if a}<h1>{else}<h2>{/if}t{if a}</h1>{else}</h2>{/if}</div>',
			['<div> < null = </div>58*', '<h1> < <div> = </h1>37*', '<h2> < <div> = </h2>48*'],
		],
		[
			'<div>{if a}<div>{else}<section>{/if}t{if a}</div>{else}</section>{/if}</div>',
			['<div> < null = </div>70*', '<div> < <div> = </div>43*', '<section> < <div> = </section>55*'],
		],
	])('each is for the element of the same branch of an earlier statement: %s', (code, elements) => {
		expect(elementsOf(code)).toStrictEqual(elements);
	});

	test.each([
		// The other way round, and in a statement of its own
		['{if a}<b>{else}<i>{/if}t{if !a}</i>{else}</b>{/if}', ['<b> < null = </b>41*', '<i> < null = </i>31*']],
		['{if a}<b>{else}<i>{/if}t{if a}</b>{/if}{if !a}</i>{/if}', ['<b> < null = </b>30*', '<i> < null = </i>46*']],
		['{if a}<b>{/if}{if !a}<i>{/if}t{if a}</b>{else}</i>{/if}', ['<b> < null = </b>36*', '<i> < <b> = </i>46*']],
	])('the condition of one is the negation of that of the other: %s', (code, elements) => {
		expect(elementsOf(code)).toStrictEqual(elements);
	});

	test('an element that is in one branch only is closed by the end tag that is', () => {
		expect(elementsOf('{if a}<div><b>{else}<b>{/if}t</b>{if a}</div>{/if}')).toStrictEqual([
			'<div> < null = </div>39*',
			'<b> < <div> = shared',
			'<b> < null = </b>29*',
		]);
		expect(elementsOf('{if a}<div>{else}<section><div>{/if}t</div>{if !a}</section>{/if}')).toStrictEqual([
			'<div> < null = shared',
			'<section> < null = </section>50*',
			'<div> < <section> = </div>37*',
		]);
	});

	test('an element of one statement in that of another', () => {
		expect(
			elementsOf(
				'{if a}<div>{else}<section>{/if}{if b}<div id="b">{else}<div>{/if}t</div>{if a}</div>{else}</section>{/if}',
			),
		).toStrictEqual([
			'<div> < null = </div>78*',
			'<section> < null = </section>90*',
			'<div id="b"> < <section> = shared',
			'<div> < <section> = </div>66*',
		]);
	});

	test('the statements have the same conditions, and the elements the same names', () => {
		expect(elementsOf('{if a}<p>{else}<div><p>{/if}t{if a}</p>{else}</p></div>{/if}')).toStrictEqual([
			'<p> < null = </p>35*',
			'<div> < null = </div>49*',
			'<p> < <div> = </p>45*',
		]);
	});

	test('the statements have other conditions', () => {
		expect(elementsOf('<div>{if a}<b>{else}<i>{/if}t{if c}</i>{else}</b>{/if}</div>')).toStrictEqual([
			'<div> < null = </div>54*',
			'<b> < <div> = </b>45*',
			'<i> < <div> = </i>35*',
		]);
	});

	test('a formatting element that is not closed in the order of the start tags', () => {
		expect(elementsOf('<b><p>{if a}</b>{else}</b>{/if}c</p>')).toStrictEqual([
			'<b> < null = </b>12 </b>22*',
			'<p> < null = </p>32*',
			'[b] < <p> = ',
			'[b] < [b] = ',
		]);
	});

	test('one that closes nothing in any branch', () => {
		expect(elementsOf('<div>{if a}<b>c</b></i>{else}</i>{/if}</div>')).toStrictEqual([
			'<div> < null = </div>38*',
			'<b> < <div> = </b>15*',
			'invalid </i>',
			'invalid </i>',
		]);
	});

	test('`body` and `html`, which are not closed for the tree construction', () => {
		expect(elementsOf('<html><body>a{if a}</body></html>{else}</body></html>{/if}')).toStrictEqual([
			'<html> < null = </html>26* </html>46',
			'[head] < <html> = ',
			'<body> < <html> = </body>19* </body>39',
		]);
	});
});

describe('an element that is not closed in a page', () => {
	test.each([
		['<div>{if a}<div>{else}<i>{/if}t</div>', ['<div> < null = </div>31*', '<div> < <div> = ', '<i> < <div> = ']],
		// Each of the end tags is for the one around in the page with the inner one
		[
			'<div><div>{if a}<div>{else}<i>{/if}t</div></div>',
			['<div> < null = </div>42*', '<div> < <div> = </div>36*', '<div> < <div> = ', '<i> < <div> = '],
		],
		[
			'<section><div>{if a}<div>{else}<i>{/if}t</div></section>',
			['<section> < null = </section>46*', '<div> < <section> = </div>40*', '<div> < <div> = ', '<i> < <div> = '],
		],
		// The end tag of `li` can be omitted
		[
			'<ul><li>{if a}<ul><li>{else}<b>{/if}t</li></ul>',
			[
				'<ul> < null = </ul>42*',
				'<li> < <ul> = </li>37*',
				'<ul> < <li> = ',
				'<li> < <ul> = shared',
				'<b> < <li> = ',
			],
		],
	])('it is the one of the branch: %s', (code, elements) => {
		expect(elementsOf(code)).toStrictEqual(elements);
	});

	test('it is not told when the pages have two conditions that may depend on each other', () => {
		expect(elementsOf('{if b}<main>{else}<div>{/if}{if a}<div>{else}<p>{/if}t</div>')).toStrictEqual([
			'<main> < null = ',
			'<div> < null = </div>54*',
			'<div> < <div> = shared',
			'<p> < <div> = ',
		]);
	});

	test('the end tag of a formatting element does not close the others in it', () => {
		expect(elementsOf('<b><div>{if a}<div>{else}<i>{/if}t</div></b>{if a}</div>{/if}')).toStrictEqual([
			'<b> < null = </b>40*',
			'<div> < <b> = </div>34* </div>50',
			'<div> < <div> = shared',
			'<i> < <div> = ',
		]);
	});

	test('one that a start tag closed before the end tag', () => {
		expect(elementsOf('<p><i>{if a}<p>{/if}{if a}{/if}</i>')).toStrictEqual([
			'<p> < null = ',
			'<i> < <p> = ',
			'<p> < null = ',
			'invalid </i>',
		]);
		expect(elementsOf('{if a}<tr>{/if}{if a}{/if}</table></tr>')).toStrictEqual([
			'<tr> < null = ',
			'invalid </table>',
			'invalid </tr>',
		]);
	});

	test('one that the parser closes as well', () => {
		expect(elementsOf('<b>{if a}<p>{/if}{if a}{else}</b>{/if}')).toStrictEqual([
			'<b> < null = </b>29*',
			'<p> < null = ',
			'[b] < <p> = ',
		]);
	});

	test('one that an element of the same name after it closes', () => {
		expect(elementsOf('<p>a{if a}<p>b{/if}</p>{if a}c{/if}')).toStrictEqual([
			'<p> < null = ',
			'<p> < null = </p>19*',
		]);
	});
});

test('statements that each double the pages', () => {
	const conditions = Array.from({ length: 24 }, (_, index) => `c${index}`);
	const code =
		conditions.map(name => `{if ${name}}<b>{else}<i>{/if}`).join('') +
		conditions.map(name => `{if ${name}}</b>{else}</i>{/if}`).join('');
	const { nodeList } = parser.parse(code);
	expect(nodeList.filter(node => node.type === 'starttag' && !node.isGhost)).toHaveLength(48);
});

describe('an end tag that closes nothing in a page', () => {
	const orphanedIn = (code: string) =>
		parser
			.parse(code)
			.nodeList.flatMap(node =>
				node.type === 'endtag' && node.isOrphanedInBranch ? [`${node.raw}${node.offset}`] : [],
			);

	test.each([
		['{if a}<div>{else}<section><div>{/if}t</div></section>', ['</section>43']],
		['{if a}<section><div>{else}<div>{/if}t</div></section>', ['</section>43']],
		['{if a}<b>{else}<i>{/if}t</b></i>', ['</b>24', '</i>28']],
		['{if a}<b>{else}<i>{/if}t</i>{if a}</i>{/if}', ['</i>24']],
		// Whether `b` is met tells nothing of it
		['{if b}<main>{/if}{if a}<i>{else}<b>{/if}t{if a}</i>{/if}</b>{if b}</main>{/if}', ['</b>56']],
		['{if b}<i>{else}<td>{/if}{if a}<li>{/if}</i>', ['</i>39']],
		['{if a}<b>{/if}{if b}<div>{/if}</b>{if a}{/if}', ['</b>30']],
		['{if a}{if a}<b>{/if}{/if}{if b}{/if}</b>', ['</b>36']],
		['{if a}<p>{else}<li>{/if}t</p></li>', ['</p>25', '</li>29']],
		['{if a}<b><span>{else}<span>{/if}t{if a}</b>{/if}</span>', ['</span>48']],
		// A `p` can have a `table` in quirks mode
		['<!doctype html><body>{if a}<p>{else}<b>{/if}<table></table>{if !a}</b><p>{/if}</p>', ['</p>78']],
		['<html><body>{if a}<p>{else}<b>{/if}<table></table>{if !a}</b><p>{/if}</p>', []],
	])('one that a branch has no start tag for: %s', (code, tags) => {
		expect(orphanedIn(code)).toStrictEqual(tags);
	});

	test('the element has the end tag', () => {
		expect(elementsOf('{if a}<section><div>{else}<div>{/if}t</div></section>')).toStrictEqual([
			'<section> < null = </section>43*',
			'<div> < <section> = shared',
			'<div> < null = </div>37*',
		]);
	});

	test.each([
		'{if a}<div>{else}<section><div>{/if}t</div>{if !a}</section>{/if}',
		'{if a}<b>{else}<i>{/if}t{if a}</b>{else}</i>{/if}',
		// The conditions may depend on each other
		'{if a}<b>{else}<i>{/if}t{if b}</b>{else}</i>{/if}',
		// A branch that has nothing is not told from the other one
		'{if a}<div>{/if}t</div>',
		'<div>{if a}</div><div>{/if}t</div>',
		'{if a}<b>{else}<i>{/if}<div>t{if a}</b>{else}</i>{/if}</div>',
		'<table>t{if a}<div>{/if}{if a}</div>{/if}</table>',
		// The branch that is not written is never rendered
		'{if a}{if a}<b>{/if}{if c}</b>{/if}{/if}',
		'{if !a}<i>{/if}{if a}{if a}{/if}{/if}{if b}</i>{/if}',
		// The start tag of `body` is there whatever is rendered
		'<html>{if a}<li>{/if}</body>{if a}{/if}',
		// The end tag can be omitted
		'<ul>{if a}<li class="a">{else}<li>{/if}t<li>t</li></ul>',
		'{if a}<p>{else}<div>{/if}t{if !a}</div>{/if}',
		// A block stays open when the element that it is in is closed for another of the same name
		'{if b}<a><p>{else}<p>{/if}<a>t</p>',
	])('none: %s', code => {
		expect(orphanedIn(code)).toStrictEqual([]);
	});
});

describe('what is not a branch', () => {
	test('two statements, one after the other, may both be rendered', () => {
		expect(elementsOf('{if a}<div id="a">{/if}{if b}<div id="b">{/if}t</div>')).toStrictEqual([
			'<div id="a"> < null = ',
			'<div id="b"> < <div id="a"> = </div>47*',
		]);
	});

	test('an element that the parser makes again, before a statement', () => {
		const code = '<div><p><b>a<b></p><p>{if a}<span>{else}<i>{/if}t</i></p></div>';
		expect(elementsOf(code)).toStrictEqual([
			'<div> < null = </div>57*',
			'<p> < <div> = </p>15*',
			'<b> < <p> = ',
			'<b> < <b> = ',
			'<p> < <div> = </p>53*',
			'[b] < <p> = ',
			'[b] < [b] = ',
			'<span> < [b] = ',
			'[b] < <p> = ',
			'[b] < [b] = ',
			'<i> < [b] = </i>49*',
		]);
		// The second pair starts after the content of the first one
		expect(
			parser
				.parse(code)
				.nodeList.flatMap(node => (node.type === 'starttag' && node.isGhost ? [node.offset] : [])),
		).toStrictEqual([28, 28, 40, 40]);
	});

	test('a statement with no other branch', () => {
		expect(elementsOf('<div>{if a}<a href="b">{/if}<i>b</i>{if a}</a>{/if}</div>')).toStrictEqual([
			'<div> < null = </div>51*',
			'<a href="b"> < <div> = </a>42*',
			'<i> < <a href="b"> = </i>32*',
		]);
	});

	test('a statement in a tag or in a text', () => {
		expect(elementsOf('<p {if a}id="a"{else}id="b"{/if}>c</p>')).toStrictEqual([
			'<p {if a}id="a"{else}id="b"{/if}> < null = </p>34*',
		]);
		expect(elementsOf('<title>{if a}<p>{else}</p>{/if}</title><p>b</p>')).toStrictEqual([
			'<title> < null = </title>31*',
			'<p> < null = </p>43*',
		]);
	});

	test('a statement whose end is not in the source', () => {
		expect(elementsOf('{if a}<div id="a">{else}<div id="b">')).toStrictEqual([
			'<div id="a"> < null = ',
			'<div id="b"> < <div id="a"> = ',
		]);
	});
});

/**
 * The start tags have the number of their place in the source, so that the same element is found in the tree of the source
 * and in that of what one branch renders. What is before the statement is not compared: an end tag of a formatting element
 * can move what is around it (`<b><p></b>`), in one branch and not in the other.
 */
describe('each branch has the tree that it has when it is rendered', () => {
	const PARTS = [
		'',
		't',
		'<p>',
		'</p>',
		'<b>',
		'</b>',
		'<div>',
		'</div>',
		'<li>',
		'<table><tr><td>',
		'</table>',
		'<form>',
		'</form>',
		'<h1>',
		'</h1>',
		'<template>',
	];

	/** The parent of each element, by their numbers, and `null` when a parent has none */
	const parentsOf = (code: string) => {
		const { nodeList } = parser.parse(code);
		const numbers = new Map(nodeList.map(node => [node.uuid, /n="(\d+)"/.exec(node.raw)?.[1] ?? null]));
		return new Map(
			nodeList.flatMap(node =>
				node.type === 'starttag' && node.raw
					? [[numbers.get(node.uuid), numbers.get(node.parentNodeUuid ?? '') ?? null] as const]
					: [],
			),
		);
	};

	test.each(['', '<div>', '<div><p>', '<table><tr><td>', '<ul><li>', '<b>', '<form><div>', '<template><div>'])(
		'after %s',
		{ timeout: 60_000 },
		before => {
			const different: string[] = [];
			for (const a of PARTS) {
				for (const a2 of ['', '<i>', '</p>', '<div>']) {
					for (const b of PARTS) {
						let count = 0;
						const [start, first, second, after] = [before, a + a2, b, '<u></u><tr>'].map(part =>
							part.replaceAll(/<\w+/g, tag => `${tag} n="${count++}"`),
						) as [string, string, string, string];
						const code = `${start}{if a}${first}{else}${second}{/if}${after}`;
						const tree = parentsOf(code);
						const countBefore = start.split('<').length - 1;
						const rendered = [first, second].map(branch => parentsOf(`${start}{x}${branch}{x}${after}`));
						const isSame = (numbers: readonly string[], page: ReturnType<typeof parentsOf>) =>
							numbers.every(number => tree.get(number) === page.get(number));
						const numbersIn = (part: string) =>
							[...part.matchAll(/n="(\d+)"/g)].map(([, number]) => number!);
						if (
							!isSame(numbersIn(first), rendered[0]!) ||
							!isSame(numbersIn(second), rendered[1]!) ||
							// What follows is read once, so it has the tree of one of the two
							!rendered.some(page => isSame(numbersIn(after), page)) ||
							tree.size < countBefore
						) {
							different.push(code);
						}
					}
				}
			}
			expect(different).toStrictEqual([]);
		},
	);
});

/** Every pair of what two branches open around the same content, with the ways to write the end tags of it */
test('a source of which every page is well-formed has no tag without the other one', { timeout: 60_000 }, () => {
	const NAMES = ['div', 'section', 'b', 'i'];
	const open = (names: readonly string[]) => names.map(name => `<${name}>`).join('');
	const close = (names: readonly string[]) =>
		names
			.toReversed()
			.map(name => `</${name}>`)
			.join('');
	const wrappers = [
		[],
		...NAMES.map(name => [name]),
		['div', 'section'],
		['div', 'div'],
		['section', 'b'],
		['b', 'i'],
		['i', 'b'],
	];
	const incomplete: string[] = [];
	for (const a of wrappers) {
		for (const b of wrappers) {
			const starts = [`{if a}${open(a)}{else}${open(b)}{/if}`, `{if !a}${open(b)}{else}${open(a)}{/if}`];
			const maxShared = Math.min(a.length, b.length);
			for (let shared = 0; shared <= maxShared; shared++) {
				const inner = a.slice(a.length - shared);
				if (inner.join(',') !== b.slice(b.length - shared).join(',')) {
					break;
				}
				const [x, y] = [close(a.slice(0, a.length - shared)), close(b.slice(0, b.length - shared))];
				const ends = [
					`{if a}${x}{else}${y}{/if}`,
					`{if !a}${y}{else}${x}{/if}`,
					`{if a}${x}{/if}{if !a}${y}{/if}`,
				];
				for (const start of starts) {
					for (const content of ['t', '{if b}<u>{else}<s>{/if}t{if b}</u>{else}</s>{/if}']) {
						for (const end of ends) {
							const part = `${start}${content}${close(inner)}${end}`;
							const code = `<main>${part}${part}</main>`;
							const { nodeList } = parser.parse(code);
							const isIncomplete = nodeList.some(
								node =>
									node.type === 'invalid' ||
									(node.type === 'endtag' && node.isOrphanedInBranch) ||
									(node.type === 'starttag' && !node.pairNodeUuid && !node.sharesEndTag),
							);
							if (isIncomplete) {
								incomplete.push(code);
							}
						}
					}
				}
			}
		}
	}
	expect(incomplete).toStrictEqual([]);
});
