import { nodeListToDebugMaps } from '@markuplint/parser-utils';
import { describe, test, expect } from 'vitest';

import { parser } from './parser.js';

const parse = parser.parse.bind(parser);

describe('Node list', () => {
	test('a code', () => {
		const doc = parse('<div>abc{ efg }hij</div>');
		expect(nodeListToDebugMaps(doc.nodeList)).toStrictEqual([
			'[1:1]>[1:6](0,5)div: <div>',
			'[1:6]>[1:9](5,8)#text: abc',
			'[1:9]>[1:16](8,15)#ps:smarty-scriptlet: {␣efg␣}',
			'[1:16]>[1:19](15,18)#text: hij',
			'[1:19]>[1:25](18,24)div: </div>',
		]);
	});

	test('two codes', () => {
		const doc = parse('<div>abc{ efg }hij{ kim }</div>');
		expect(nodeListToDebugMaps(doc.nodeList)).toStrictEqual([
			'[1:1]>[1:6](0,5)div: <div>',
			'[1:6]>[1:9](5,8)#text: abc',
			'[1:9]>[1:16](8,15)#ps:smarty-scriptlet: {␣efg␣}',
			'[1:16]>[1:19](15,18)#text: hij',
			'[1:19]>[1:26](18,25)#ps:smarty-scriptlet: {␣kim␣}',
			'[1:26]>[1:32](25,31)div: </div>',
		]);
	});

	test('two codes2', () => {
		const doc = parse('<div>abc{ efg }hij{ klm }nop</div>');
		expect(nodeListToDebugMaps(doc.nodeList)).toStrictEqual([
			'[1:1]>[1:6](0,5)div: <div>',
			'[1:6]>[1:9](5,8)#text: abc',
			'[1:9]>[1:16](8,15)#ps:smarty-scriptlet: {␣efg␣}',
			'[1:16]>[1:19](15,18)#text: hij',
			'[1:19]>[1:26](18,25)#ps:smarty-scriptlet: {␣klm␣}',
			'[1:26]>[1:29](25,28)#text: nop',
			'[1:29]>[1:35](28,34)div: </div>',
		]);
	});

	test('two codes2 on bare', () => {
		const doc = parse('abc{ efg }hij{ klm }nop');
		expect(nodeListToDebugMaps(doc.nodeList)).toStrictEqual([
			'[1:1]>[1:4](0,3)#text: abc',
			'[1:4]>[1:11](3,10)#ps:smarty-scriptlet: {␣efg␣}',
			'[1:11]>[1:14](10,13)#text: hij',
			'[1:14]>[1:21](13,20)#ps:smarty-scriptlet: {␣klm␣}',
			'[1:21]>[1:24](20,23)#text: nop',
		]);
	});

	test('nest block', () => {
		const doc = parse('{if foo}abcdef{/if}');
		expect(nodeListToDebugMaps(doc.nodeList)).toStrictEqual([
			'[1:1]>[1:9](0,8)#ps:smarty-scriptlet: {if␣foo}',
			'[1:9]>[1:15](8,14)#text: abcdef',
			'[1:15]>[1:20](14,19)#ps:smarty-scriptlet: {/if}',
		]);
	});

	test('nest block', () => {
		const doc = parse('{if foo}abc{ foo }def{/if}');
		expect(nodeListToDebugMaps(doc.nodeList)).toStrictEqual([
			'[1:1]>[1:9](0,8)#ps:smarty-scriptlet: {if␣foo}',
			'[1:9]>[1:12](8,11)#text: abc',
			'[1:12]>[1:19](11,18)#ps:smarty-scriptlet: {␣foo␣}',
			'[1:19]>[1:22](18,21)#text: def',
			'[1:22]>[1:27](21,26)#ps:smarty-scriptlet: {/if}',
		]);
	});

	test('nest block', () => {
		const doc = parse(`{if user}
<div>{ user.name }</div>
{/if}
`);
		expect(nodeListToDebugMaps(doc.nodeList)).toStrictEqual([
			'[1:1]>[1:10](0,9)#ps:smarty-scriptlet: {if␣user}',
			'[1:10]>[2:1](9,10)#text: ⏎',
			'[2:1]>[2:6](10,15)div: <div>',
			'[2:6]>[2:19](15,28)#ps:smarty-scriptlet: {␣user.name␣}',
			'[2:19]>[2:25](28,34)div: </div>',
			'[2:25]>[3:1](34,35)#text: ⏎',
			'[3:1]>[3:6](35,40)#ps:smarty-scriptlet: {/if}',
			'[3:6]>[4:1](40,41)#text: ⏎',
		]);

		const el = doc.nodeList[3];
		const parent = doc.nodeList.find(n => n.uuid === doc.nodeList[3]?.parentNodeUuid);
		const el2 = parent && 'childNodes' in parent ? parent.childNodes?.[0] : undefined;
		expect(el?.nodeName).toBe(el2?.nodeName);
		expect(el?.uuid).toBe(el2?.uuid);
	});

	test('Full HTML', () => {
		const doc = parse(`<!DOCTYPE html>
<html lang="en">
	<head>
		{include file='path/to'}
		<meta />
	</head>
	<body></body>
</html>
`);
		expect(nodeListToDebugMaps(doc.nodeList)).toStrictEqual([
			'[1:1]>[1:16](0,15)#doctype: <!DOCTYPE␣html>',
			'[1:16]>[2:1](15,16)#text: ⏎',
			'[2:1]>[2:17](16,32)html: <html␣lang="en">',
			'[2:17]>[3:2](32,34)#text: ⏎→',
			'[3:2]>[3:8](34,40)head: <head>',
			'[3:8]>[4:3](40,43)#text: ⏎→→',
			"[4:3]>[4:27](43,67)#ps:smarty-scriptlet: {include␣file='path/to'}",
			'[4:27]>[5:3](67,70)#text: ⏎→→',
			'[5:3]>[5:11](70,78)meta: <meta␣/>',
			'[5:11]>[6:2](78,80)#text: ⏎→',
			'[6:2]>[6:9](80,87)head: </head>',
			'[6:9]>[7:2](87,89)#text: ⏎→',
			'[7:2]>[7:8](89,95)body: <body>',
			'[7:8]>[7:15](95,102)body: </body>',
			'[7:15]>[8:1](102,103)#text: ⏎',
			'[8:1]>[8:8](103,110)html: </html>',
			'[8:8]>[9:1](110,111)#text: ⏎',
		]);
	});

	test('mutable text node', () => {
		const doc = parse('<title>{ title }</title>');
		expect(nodeListToDebugMaps(doc.nodeList)).toStrictEqual([
			'[1:1]>[1:8](0,7)title: <title>',
			'[1:8]>[1:17](7,16)#ps:smarty-scriptlet: {␣title␣}',
			'[1:17]>[1:25](16,24)title: </title>',
		]);
	});
});

describe('Tags', () => {
	test('smarty-comment', () => {
		expect(parse('{* any *}').nodeList[0]?.nodeName).toBe('#ps:smarty-comment');
	});

	test('smarty-scriptlet', () => {
		expect(parse('{ any }').nodeList[0]?.nodeName).toBe('#ps:smarty-scriptlet');
	});
});

describe('An empty tag', () => {
	/** The nodes with the parent of each one; the content of a tag is left out */
	const treeOf = (code: string) => {
		const { nodeList } = parse(code);
		return nodeList.map(node => {
			const parent = nodeList.find(({ uuid }) => uuid === node.parentNodeUuid);
			return `${node.type} ${node.raw.replace(/^\{.*\}$/, '{}')} < ${parent?.raw ?? ''}`;
		});
	};

	test.each([
		'<!doctype html><html><head>{}<title>x</title></head><body>a</body></html>',
		'<!doctype html><html>{}<head></head>{}<body></body></html>',
		'<table>{}<tr>{}<td></td></tr></table>',
		'<table><colgroup>{}<col></colgroup></table>',
		'<select>{}<option>a</option></select>',
		'<p>a{}b</p>{}',
		'<p class="{}" id={} {}>a</p>',
	])('is in the place that a tag with content is in: %s', code => {
		const tree = treeOf(code);
		expect(tree.join('\n')).toContain('{}');
		expect(tree).toStrictEqual(treeOf(code.replaceAll('{}', '{$a}')).map(node => node.replaceAll('{$a}', '{}')));
	});
});

describe('A tag after a `<` and a letter of a text', () => {
	test.each([
		['<p>a<b {}</p>', ['</p>']],
		['<p>a<b {}{}</p>', ['</p>']],
		['a<b {\n$c} d <i>x</i>', [' d ', '<i>', 'x', '</i>']],
		['<p>a<b {$c}</p>', ['</p>']],
	])('does not take the tags after it for attributes: %s', (code, after) => {
		const { nodeList } = parse(code);
		expect(nodeList.slice(-after.length).map(node => node.raw)).toStrictEqual(after);
		expect(nodeList.filter(node => node.type === 'invalid')).toStrictEqual([]);
	});
});

describe('A tag with a line break beside its delimiters', () => {
	test.each([
		'<p>{\n$a}</p>\n<b>x</b>',
		'<p {\n$a\n}>a</p>\n<b>x</b>',
		'<p class="{\n$a}">a</p>\n<b>x</b>',
		'<script>function a() {\n\tb();\n}</script>\n<b>x</b>',
	])('does not move the lines after it: %s', code => {
		const { nodeList } = parse(code);
		const lines = code.split('\n').length;
		expect(nodeList.slice(-3).map(node => `${node.raw} ${node.line}:${node.col}`)).toStrictEqual([
			`<b> ${lines}:1`,
			`x ${lines}:4`,
			`</b> ${lines}:5`,
		]);
	});
});

describe('A tag in a comment of HTML', () => {
	test('is a part of the comment', () => {
		const { nodeList } = parse('<!-- {$a} {* b *} --><p>{$c}</p>');
		expect(nodeList.map(node => `${node.nodeName} ${node.raw}`)).toStrictEqual([
			'#comment <!-- {$a} {* b *} -->',
			'p <p>',
			'#ps:smarty-scriptlet {$c}',
			'p </p>',
		]);
	});
});

describe('A tag of three characters', () => {
	test('is the value of an attribute', () => {
		const [p] = parse('<p class="{a}" id="b{c}">').nodeList;
		expect(
			p?.type === 'starttag' &&
				p.attributes.map(attr => attr.type === 'attr' && [attr.value.raw, attr.isDynamicValue]),
		).toStrictEqual([
			['{a}', true],
			['b{c}', true],
		]);
	});
});

describe('Issues', () => {
	test('#470', () => {
		const ast = parse("<script>{literal}const obj = { foo: 'bar' };{/literal}</script>");
		expect(nodeListToDebugMaps(ast.nodeList)).toStrictEqual([
			'[1:1]>[1:9](0,8)script: <script>',
			'[1:55]>[1:64](54,63)script: </script>',
		]);
	});
});

test.each([
	['{literal}a{/literal}', [null]],
	['{* a *}', []],
	['{$a}', [null]],
	['{if $a}{else}{/if}', [], [], []],
	['{if $a}', undefined],
])('what the blocks render, as far as their code tells: %s', (code, ...renderedTexts) => {
	const blocks = parse(code).nodeList.map(node => (node.type === 'psblock' ? node.renderedText : node.raw));
	expect(blocks).toStrictEqual(renderedTexts);
});

test.each([
	['{', [['psblock', 0, '{']]],
	[
		'a{',
		[
			['text', 0, 'a'],
			['psblock', 1, '{'],
		],
	],
	[
		'<p>{',
		[
			['starttag', 0, '<p>'],
			['psblock', 3, '{'],
		],
	],
	[
		'<p>{$a',
		[
			['starttag', 0, '<p>'],
			['psblock', 3, '{$a'],
		],
	],
])('a block that the file ends in: %s', (code, expected) => {
	expect(parse(code).nodeList.map(({ type, offset, raw }) => [type, offset, raw])).toStrictEqual(expected);
});
