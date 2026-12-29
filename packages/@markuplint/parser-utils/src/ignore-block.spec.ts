import type { MLASTElement, MLASTNodeTreeItem, MLASTText } from '@markuplint/ml-ast';

import { describe, test, expect } from 'vitest';

import { ignoreBlock, restoreNode } from './ignore-block.js';
import { Parser } from './parser.js';

const tags = [
	{
		type: 'ejs-tag',
		start: /<%/,
		end: /%>/,
	},
];

describe('ignoreBlock', () => {
	test('basic', () => {
		const result = ignoreBlock('<div><%= test %></div>', tags);
		expect(result).toStrictEqual({
			source: '<div><%= test %></div>',
			replaced: '<div><!></div>',
			stack: [
				{
					type: 'ejs-tag',
					index: 5,
					startTag: '<%',
					taggedCode: '= test ',
					endTag: '%>',
					resolved: false,
				},
			],
			maskChar: '',
		});
	});

	test('2 tags', () => {
		const result = ignoreBlock('<div><%= test %></div><div><%= test2 %></div>', tags);
		expect(result).toStrictEqual({
			source: '<div><%= test %></div><div><%= test2 %></div>',
			replaced: '<div><!></div><div><!></div>',
			stack: [
				{
					type: 'ejs-tag',
					index: 5,
					startTag: '<%',
					taggedCode: '= test ',
					endTag: '%>',
					resolved: false,
				},
				{
					type: 'ejs-tag',
					index: 27,
					startTag: '<%',
					taggedCode: '= test2 ',
					endTag: '%>',
					resolved: false,
				},
			],
			maskChar: '',
		});
	});

	test('without closing tag', () => {
		const result = ignoreBlock('<div><%= test', tags);
		expect(result).toStrictEqual({
			source: '<div><%= test',
			replaced: '<div><!>',
			stack: [
				{
					type: 'ejs-tag',
					index: 5,
					startTag: '<%',
					taggedCode: '= test',
					endTag: null,
					resolved: false,
				},
			],
			maskChar: '',
		});
	});

	test('with line break', () => {
		const result = ignoreBlock('<div><% if () {\n\t\n} %></div>', tags);
		expect(result).toStrictEqual({
			source: '<div><% if () {\n\t\n} %></div>',
			replaced: '<div><!\n\n></div>',
			stack: [
				{
					type: 'ejs-tag',
					index: 5,
					startTag: '<%',
					taggedCode: ' if () {\n\t\n} ',
					endTag: '%>',
					resolved: false,
				},
			],
			maskChar: '',
		});
	});

	test('CRLF', () => {
		const result = ignoreBlock('<div><%\r\nif () {\r\n}\r\n%></div>', tags);
		expect(result).toStrictEqual({
			source: '<div><%\r\nif () {\r\n}\r\n%></div>',
			replaced: '<div><!\n\n\n></div>',
			stack: [
				{
					type: 'ejs-tag',
					index: 5,
					startTag: '<%',
					taggedCode: '\r\nif () {\r\n}\r\n',
					endTag: '%>',
					resolved: false,
				},
			],
			maskChar: '',
		});
	});

	test('multiple tags', () => {
		const result = ignoreBlock('<% 1 %>2<%= 3 %>4<%_ 5 _%>6<%- 7 -%>8<%% 9 %>', [
			{
				type: 'ejs-whitespace-slurping',
				start: /<%_/,
				end: /%>/,
			},
			{
				type: 'ejs-output-value',
				start: /<%=/,
				end: /%>/,
			},
			{
				type: 'ejs-output-unescaped',
				start: /<%-/,
				end: /%>/,
			},
			{
				type: 'ejs-comment',
				start: /<%#/,
				end: /%>/,
			},
			{
				type: 'ejs-scriptlet',
				start: /<%(?!%)/,
				end: /%>/,
			},
		]);

		expect(result).toStrictEqual({
			source: '<% 1 %>2<%= 3 %>4<%_ 5 _%>6<%- 7 -%>8<%% 9 %>',
			replaced: '<!>2<!>4<!>6<!>8<%% 9 %>',
			stack: [
				{
					type: 'ejs-scriptlet',
					index: 0,
					startTag: '<%',
					taggedCode: ' 1 ',
					endTag: '%>',
					resolved: false,
				},
				{
					type: 'ejs-output-value',
					index: 8,
					startTag: '<%=',
					taggedCode: ' 3 ',
					endTag: '%>',
					resolved: false,
				},
				{
					type: 'ejs-whitespace-slurping',
					index: 17,
					startTag: '<%_',
					taggedCode: ' 5 _',
					endTag: '%>',
					resolved: false,
				},
				{
					type: 'ejs-output-unescaped',
					index: 27,
					startTag: '<%-',
					taggedCode: ' 7 -',
					endTag: '%>',
					resolved: false,
				},
			],
			maskChar: '',
		});
	});
});

describe('ignoreBlock in a start tag', () => {
	const mask = (length: number) => ignoreBlock('', tags).maskChar.repeat(length);

	test('a block in the place of an attribute is masked as the characters of a name', () => {
		expect(ignoreBlock('<div <%= attrs %> class="a"></div>', tags).replaced).toBe(
			`<div ${mask(12)} class="a"></div>`,
		);
	});

	test('a block in an unquoted value is masked as the characters of the value', () => {
		expect(ignoreBlock('<div id=<%= id %>></div>', tags).replaced).toBe(`<div id=${mask(9)}></div>`);
	});

	test('a block in a quoted value, or after the tag, is a bogus comment', () => {
		expect(ignoreBlock('<div id="<%= id %>"></div>', tags).replaced).toBe(`<div id="<!${mask(6)}>"></div>`);
		expect(ignoreBlock('<div title="a>b"><%= x %></div>', tags).replaced).toBe(
			`<div title="a>b"><!${mask(5)}></div>`,
		);
		expect(ignoreBlock('<script>if (a<b) {}</script><%= x %>', tags).replaced).toBe(
			`<script>if (a<b) {}</script><!${mask(5)}>`,
		);
	});
});

describe('ignoreBlock: the start of a block', () => {
	test('is not looked for in the blocks before it', () => {
		const { stack } = ignoreBlock('<%a<%b%>c%><%d%>', tags);
		expect(stack.map(block => [block.index, block.taggedCode])).toStrictEqual([
			[0, 'a<%b'],
			[11, 'd'],
		]);
	});

	test('is found at the start of the code only, when the pattern says so', () => {
		const { stack } = ignoreBlock('%a%%b%', [{ type: 'line', start: /^%/, end: /%/ }]);
		expect(stack.map(block => [block.index, block.taggedCode])).toStrictEqual([[0, 'a']]);
	});

	test('at the end of the code is a block without content', () => {
		const { stack } = ignoreBlock('<p>a</p><%', tags);
		expect(stack.map(block => [block.index, block.startTag, block.taggedCode, block.endTag])).toStrictEqual([
			[8, '<%', '', null],
		]);
	});

	test('is not found where the pattern matches an empty string', () => {
		const { stack } = ignoreBlock('a<%b%>', [{ type: 'optional', start: /(?:<%)?/, end: /%>/ }]);
		expect(stack.map(block => [block.index, block.taggedCode])).toStrictEqual([[1, 'b']]);
	});
});

describe('ignoreBlock: the flags and the assertions of a pattern', () => {
	const found = (source: string, start: RegExp, end: RegExp) =>
		ignoreBlock(source, [{ type: 'block', start, end }]).stack.map(
			block => `${block.startTag}|${block.taggedCode}|${block.endTag}`,
		);

	test('a lookbehind sees the masks of the blocks before, not their code', () => {
		expect(found('{aaaa}{bbbb}', /(?<!\})\{/, /\}/)).toStrictEqual(['{|aaaa|}', '{|bbbb|}']);
		expect(found('b1Xb2X', /\bb/, /X/)).toStrictEqual(['b|1|X', 'b|2|X']);
	});

	test.each([
		['i', 'x[A]b', /\[a/i, /\]B/i, ['[A||]b']],
		['s', 'x<\n%a%>', /<.%/s, /%.?>/s, ['<\n%|a|%>']],
		['m', 'a\n%b\nc', /^%/m, /$/m, ['%|b|']],
		['u', 'x\u{1F600}a%', /\u{1F600}/u, /%/u, ['\u{1F600}|a|%']],
	])('the flag %s is kept', (_, source, start, end, expected) => {
		expect(found(source, start, end)).toStrictEqual(expected);
	});

	test('a pattern that is global or sticky is looked for from the start of the code', () => {
		const start = /<%/g;
		start.lastIndex = 5;
		expect(found('a<%b%>', start, /%>/y)).toStrictEqual(['<%|b|%>']);
	});

	test('a unicode pattern that matches an empty string goes on after a character of two code units', () => {
		expect(found('\u{1F600}<%a%>', /(?:<%)?/u, /%>/)).toStrictEqual(['<%|a|%>']);
	});
});

describe('ignoreBlock: the blocks that a tag gives itself', () => {
	const block = (index: number, taggedCode: string) => ({ index, startTag: '${', taggedCode, endTag: '}' });
	const maskOf = (source: string, blocks: readonly ReturnType<typeof block>[]) =>
		ignoreBlock(source, [{ type: 'a', start: '${', end: '}', findBlocks: () => blocks }], '@');

	test('are masked, and not what the patterns find', () => {
		const { replaced, stack } = maskOf('a${ {b: {}} }c\\${d}${e}', [block(1, ' {b: {}} '), block(19, 'e')]);
		expect(replaced).toBe('a<!@@@@@@@@@>c\\${d}<!@>');
		expect(stack).toStrictEqual([
			{ ...block(1, ' {b: {}} '), type: 'a', resolved: false },
			{ ...block(19, 'e'), type: 'a', resolved: false },
		]);
	});

	test('keep their line breaks', () => {
		expect(maskOf('${a\n}\n', [block(0, 'a\n')]).replaced).toBe('<!@\n>\n');
	});

	test('can be none', () => {
		expect(maskOf('${a}', [])).toMatchObject({ replaced: '${a}', stack: [] });
	});

	test.each([
		['in another', [block(0, 'a{b}'), block(2, 'b')]],
		['in another order than that of the code', [block(4, 'b'), block(0, 'a')]],
	])('are refused %s', (_, blocks) => {
		expect(() => maskOf('${a}${b}', blocks)).toThrow(TypeError);
	});

	test('are given the source, and not what another tag has masked', () => {
		const given: string[] = [];
		const findBlocks = (code: string) => {
			given.push(code);
			return [];
		};
		ignoreBlock('<%a%>${b}', [...tags, { type: 'a', start: '${', end: '}', findBlocks }]);
		expect(given).toStrictEqual(['<%a%>${b}']);
	});
});

describe('ignoreBlock: a block in another one', () => {
	const nunjucks = [
		{ type: 'tag', start: '{%', end: '%}' },
		{ type: 'comment', start: '{#', end: '#}' },
	];

	test('is a part of the one around it', () => {
		const source = '{# {% a %} {% b %} #}<p>{% c %}</p>';
		const { replaced, stack } = ignoreBlock(source, nunjucks, '@');
		expect(replaced).toBe(`<!${'@'.repeat(18)}><p><!@@@@></p>`);
		expect(stack).toStrictEqual([
			{
				type: 'comment',
				index: 0,
				startTag: '{#',
				taggedCode: ' {% a %} {% b %} ',
				endTag: '#}',
				resolved: false,
			},
			{ type: 'tag', index: 24, startTag: '{%', taggedCode: ' c ', endTag: '%}', resolved: false },
		]);
	});

	test('is a part of the one around it that has no end', () => {
		const { replaced, stack } = ignoreBlock('a{# {% b %}', nunjucks, '@');
		expect(replaced).toBe('a<!@@@@@@@>');
		expect(stack.map(block => [block.taggedCode, block.endTag])).toStrictEqual([[' {% b %}', null]]);
	});
});

describe('restoreNode', () => {
	const base = { line: 1, depth: 0, parentNode: null, parentNodeUuid: null } as const;

	test('puts the blocks of one text back in the children of its parent, in the order of the code', () => {
		class TestParser extends Parser<never> {}
		const parser = new TestParser();
		const source = 'a<%b%>c<%d%><%e%>';
		const blocks = ignoreBlock(source, tags);
		const text: MLASTText = {
			...base,
			uuid: 't',
			type: 'text',
			nodeName: '#text',
			raw: blocks.replaced,
			offset: 0,
			col: 1,
		};
		const parent = { uuid: 'p', type: 'starttag', childNodes: [] } as unknown as MLASTElement;
		parser.appendChild(parent, text);

		const nodeList = restoreNode(parser, [text], blocks);
		expect(nodeList.map(node => [node.nodeName, node.raw, node.offset])).toStrictEqual([
			['#text', 'a', 0],
			['#ps:ejs-tag', '<%b%>', 1],
			['#text', 'c', 6],
			['#ps:ejs-tag', '<%d%>', 7],
			['#ps:ejs-tag', '<%e%>', 12],
		]);
		expect(parent.childNodes).toStrictEqual(nodeList);
	});

	test('gives the place of each part of a text that has line breaks', () => {
		class TestParser extends Parser<never> {}
		const source = 'a\nbc <%d\ne%> f\n<%g%>h';
		const blocks = ignoreBlock(source, tags);
		const text: MLASTText = {
			...base,
			uuid: 't',
			type: 'text',
			nodeName: '#text',
			raw: blocks.replaced,
			offset: 10,
			line: 3,
			col: 5,
		};
		const moved = { ...blocks, stack: blocks.stack.map(block => ({ ...block, index: block.index + 10 })) };
		const nodeList = restoreNode(new TestParser(), [text], moved);
		expect(nodeList.map(node => `${node.raw}@${node.offset}:${node.line}:${node.col}`)).toStrictEqual([
			'a\nbc @10:3:5',
			'<%d\ne%>@15:4:4',
			' f\n@22:5:4',
			'<%g%>@25:6:1',
			'h@30:6:6',
		]);
	});

	test('reads the nodes a number of times that does not grow with the square of their number', () => {
		const readsOf = (count: number) => {
			class TestParser extends Parser<never> {}
			let reads = 0;
			const blocks = ignoreBlock('<p><%b%>'.repeat(count), tags);
			const nodeList = Array.from({ length: count }, (_, i): MLASTNodeTreeItem[] => {
				const offset = i * 8;
				// The tags stay in the list, before the blocks that are restored after them
				const tag = {
					...base,
					uuid: `p${i}`,
					type: 'starttag',
					nodeName: 'p',
					raw: '<p>',
					col: offset + 1,
					attributes: [],
					get offset() {
						reads++;
						return offset;
					},
				} as unknown as MLASTElement;
				return [
					tag,
					{
						...base,
						uuid: `${i}`,
						type: 'text',
						nodeName: '#text',
						raw: blocks.replaced.slice(offset + 3, offset + 8),
						offset: offset + 3,
						col: offset + 4,
					},
				];
			}).flat();
			const restored = restoreNode(new TestParser(), nodeList, blocks);
			expect(restored.filter(node => node.nodeName === '#ps:ejs-tag')).toHaveLength(count);
			return reads;
		};
		// Twice the blocks: about 2 times the reads, and 4 times when each block looks for its node from the first one
		expect(readsOf(400) / readsOf(200)).toBeLessThan(2.5);
	});
});

describe('ignoreBlock: a block without room for a bogus comment', () => {
	const braces = [{ type: 'braces', start: '{', end: '}' }];

	// `<!>` has three characters
	test.each(['a{}b', '{}', 'a{'])('does not change the length of the code: %s', source => {
		expect(ignoreBlock(source, braces).replaced).toHaveLength(source.length);
	});

	test.each([
		['white space in content, where a tree is built as if nothing was there', '<p>{}</p>', '<p>  </p>'],
		['white space and its line break in content', 'a{\n', 'a \n'],
		['characters of a name in a start tag', '<p {}>', '<p @@>'],
		['characters of a value in a start tag', '<p a={} b="{}">', '<p a=@@ b="@@">'],
		['characters of a value when a bogus comment would have none of the mask', '<p b="{a}">{a}', '<p b="@@@"><!>'],
		['the end of what only looks like a start tag', '<p>a<b {}</p>', '<p>a<b @></p>'],
		['the end of what only looks like a start tag, after a name', '<p>a<b{}</p>', '<p>a<b@></p>'],
		['characters of a name when it has no room for the end of the tag', 'a<b {', 'a<b @'],
	])('is %s', (_, source, replaced) => {
		expect(ignoreBlock(source, braces, '@').replaced).toBe(replaced);
	});

	// Each has room for three characters, and not for the `<!` and the `>` beside the line break
	test.each([
		['white space in content', '<p>{\na}</p>', '<p> \n  </p>'],
		['the mask in raw text', '<script>{\na}</script>', '<script>@\n@@</script>'],
		['the mask in a start tag', '<p {\na} b="{\nc}">', '<p @\n@@ b="@\n@@">'],
		['the end of what only looks like a start tag', '<p>a<b {\na}</p>', '<p>a<b @\n@></p>'],
	])('does not lose the line break after its first character: %s', (_, source, replaced) => {
		expect(ignoreBlock(source, braces, '@').replaced).toBe(replaced);
	});

	test('does not lose a line break that is a part of the start or the end of the block', () => {
		const lines = [{ type: 'lines', start: /%\n/, end: /\n%/ }];
		expect(ignoreBlock('a%\nb\n%c', lines, '@').replaced).toBe('a \n \n c');
		expect(ignoreBlock('a%%\nb\n%%c', [{ type: 'lines', start: /%%\n/, end: /\n%%/ }], '@').replaced).toBe(
			'a<!\n@\n@>c',
		);
	});

	test('stays in the text, where it is restored', () => {
		class TestParser extends Parser<never> {}
		const blocks = ignoreBlock('a{}b', braces);
		const text: MLASTText = {
			uuid: 't',
			type: 'text',
			nodeName: '#text',
			raw: blocks.replaced,
			offset: 0,
			line: 1,
			col: 1,
			depth: 0,
			parentNode: null,
			parentNodeUuid: null,
		};
		const nodeList = restoreNode(new TestParser(), [text], blocks);
		expect(nodeList.map(node => `${node.nodeName} ${node.raw}@${node.offset}`)).toStrictEqual([
			'#text a@0',
			'#ps:braces {}@1',
			'#text b@3',
		]);
	});
});

describe('ignoreBlock: a block in the name of a tag, or directly after it', () => {
	const braces = [{ type: 'braces', start: '{', end: '}' }];

	test.each([
		['the mask in a name', '<h{n}>a</h{n}>', '<h@@@>a</h@@@>'],
		['the mask in a name that the source does not close', '<h{n} <p>', '<h@@@ <p>'],
		['a letter and the mask when it is all of a name', '<{n}>a</{n}>', '<x@@>a</x@@>'],
		['white space and the mask when it stands for attributes', '<li{n}>a</li>', '<li @@>a</li>'],
		['each as what it is in a name and after it', '<{n}{a}>a</{n}>', '<x@@ @@>a</x@@>'],
		['the end of what only looks like a tag', '<p>a<b{abc}</p>', '<p>a<b<!@@></p>'],
		['the mask in an unquoted value that the source does not close', '<a href=x{n}</p>', '<a href=x@@@</p>'],
		['the mask where an unquoted value starts', '<a href={n}</p>', '<a href=@@@</p>'],
	])('is %s', (_, source, replaced) => {
		expect(ignoreBlock(source, braces, '@').replaced).toBe(replaced);
	});
});

describe('ignoreBlock: a code of many blocks', () => {
	// The limit is far above what a time that grows with the size takes (well under a second), and far below what one
	// that grows with the square of the size takes (tens of seconds)
	test.each([
		['in content', 'text of a template <%= value %>\n'.repeat(100_000)],
		['in one start tag', `<p ${'<%= value %> '.repeat(30_000)}>`],
		['after a `<` and a letter that is no tag', `a <b ${'<%= value %> '.repeat(30_000)}`],
	])('is masked in a time that does not grow with the square of its size: %s', (_, source) => {
		const start = performance.now();
		const { replaced } = ignoreBlock(source, tags);
		const elapsed = performance.now() - start;
		expect(replaced).toHaveLength(source.length);
		expect(replaced).not.toContain('value');
		expect(elapsed).toBeLessThan(5000);
	});
});

describe('restoreNode: what a block renders', () => {
	const base = { line: 1, col: 1, depth: 0, offset: 0, parentNode: null, parentNodeUuid: null } as const;
	class TestParser extends Parser<never> {}

	test.each([
		['a part of a text', 'a<%b%>', { type: 'text', nodeName: '#text' }],
		['a node by itself', '<%b%>', { type: 'comment', nodeName: '#comment', isBogus: true }],
	] as const)('is what its tag declares, when it does (%s)', (_, source, node) => {
		const restore = (tag: object) => {
			const blocks = ignoreBlock(source, [{ type: 'tag', start: '<%', end: '%>', ...tag }]);
			return restoreNode(new TestParser(), [{ ...base, ...node, uuid: 'n', raw: blocks.replaced }], blocks).at(
				-1,
			);
		};
		expect(restore({ renderedText: [null] })).toHaveProperty('renderedText', [null]);
		expect(restore({ renderedText: [] })).toHaveProperty('renderedText', []);
		expect(restore({})).not.toHaveProperty('renderedText');
	});
});

describe('restoreNode: a block in a node that is neither a text nor a tag', () => {
	test.each([
		['comment', '<!--<%a%><%\nb%>-->'],
		['doctype', '<!doctype <%a%>'],
	] as const)('is put back in its raw: %s', (type, source) => {
		class TestParser extends Parser<never> {}
		const blocks = ignoreBlock(source, tags);
		const node = {
			uuid: 'n',
			type,
			nodeName: `#${type}`,
			raw: blocks.replaced,
			offset: 0,
			line: 1,
			col: 1,
			depth: 0,
			parentNode: null,
			parentNodeUuid: null,
		} as unknown as MLASTNodeTreeItem;
		expect(blocks.replaced).not.toBe(source);
		const nodeList = restoreNode(new TestParser(), [node], blocks);
		expect(nodeList.map(node => [node.type, node.raw])).toStrictEqual([[type, source]]);
	});
});

describe('restoreNode: a list of nodes that is not in the order of the code', () => {
	test('has the blocks in the places of their nodes', () => {
		class TestParser extends Parser<never> {}
		const source = '<%a%><%b%><%c%>';
		const text = (offset: number): MLASTText => ({
			uuid: `${offset}`,
			type: 'text',
			nodeName: '#text',
			raw: '<!@@>',
			offset,
			line: 1,
			col: offset + 1,
			depth: 0,
			parentNode: null,
			parentNodeUuid: null,
		});
		const nodeList = restoreNode(new TestParser(), [text(5), text(0), text(10)], ignoreBlock(source, tags, '@'));
		expect(nodeList.map(node => `${node.raw}@${node.offset}`)).toStrictEqual(['<%b%>@5', '<%a%>@0', '<%c%>@10']);
	});
});
