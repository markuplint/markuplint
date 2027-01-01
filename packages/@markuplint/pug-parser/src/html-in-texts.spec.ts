import type { MLASTDocument, MLASTNodeTreeItem } from '@markuplint/ml-ast';

import { parser as htmlParser } from '@markuplint/html-parser';
import { decodeEntities } from '@markuplint/shared';
import { describe, expect, test } from 'vitest';

import { parser } from './index.js';

/** The tree of a document in one line: `p("a" b("c"))`. A block is in braces, with its behavior. */
function treeOf(doc: MLASTDocument, showsBlocks = true): string {
	const write = (nodes: readonly MLASTNodeTreeItem[]): string[] =>
		nodes.flatMap(node => {
			const children = 'childNodes' in node ? write(node.childNodes) : [];
			switch (node.type) {
				case 'text': {
					const text = (node.data ?? decodeEntities(node.raw)).replaceAll(/\s+/g, ' ').trim();
					return text ? [JSON.stringify(text)] : [];
				}
				case 'starttag': {
					return [`${node.nodeName}(${children.join(' ')})`];
				}
				case 'psblock': {
					const name = node.blockBehavior?.type ?? node.nodeName.replace('#ps:', '');
					return showsBlocks ? [`{${[name, ...children].join(' ')}}`] : children;
				}
				case 'endtag': {
					return [];
				}
				default: {
					return [`${node.type}:${node.raw}`];
				}
			}
		});
	return write(doc.nodeList.filter(node => !node.parentNodeUuid)).join(' ');
}

const tree = (code: string) => treeOf(parser.parse(code));

describe('An element of HTML over several nodes of Pug', () => {
	test.each([
		['a tag of Pug in it', '<div>\np a\n</div>', 'div(p("a"))'],
		['in a tag of Pug', 'div\n  | <section>\n  p a\n  | </section>\np b', 'div(section(p("a"))) p("b")'],
		['one in another', '<div>\n<ul>\nli a\n</ul>\n</div>', 'div(ul(li("a")))'],
		['a text before and after', 'p\n  | a <b>b\n  i c\n  | d</b> e', 'p("a" b("b" i("c") "d") "e")'],
		['a line break in the code before the end tag', '<div>\r\np a\r\n| b\r\n</div>\r\n', 'div(p("a") "b")'],
		['a block in it', '<ul>\neach a in b\n  li= a\n</ul>', 'ul({each li({Code})})'],
		['branches in it', '<ul>\nif a\n  li b\nelse\n  li c\n</ul>', 'ul({if li("b")} {if:else li("c")})'],
		['one that starts in a branch in it', '<div>\nif a\n  <b>\n  p c\n</div>', 'div({if b(p("c"))})'],
		['in a block', 'if a\n  <div>\n  p b\n  </div>\np c', '{if div(p("b"))} p("c")'],
		['in the content of a mixin', '+foo\n  <div>\n  p a\n  </div>', '+foo(div(p("a")))'],
		['a comment of Pug in it', '<div>\n//- c\np a\n</div>', 'div(comment://- c p("a"))'],
		[
			'a comment over them',
			'<!--[if IE]>\nscript(src="a")\n<![endif]-->\np a',
			'comment:<!--[if IE]>\nscript(src="a")\n<![endif]--> p("a")',
		],
		['in SVG', 'svg\n  <foreignObject>\n  div a\n  </foreignObject>', 'svg(foreignObject(div("a")))'],
		['rows of a table', 'table\n  <tr>\n  td a\n  </tr>', 'table(tr(td("a")))'],
		['a tag of Pug that HTML ignores there', '<div>\ntr\n  td a\n</div>', 'div(tr(td("a")))'],
		['an element that is not closed', '| a <i>b\np c', '"a" i("b" p("c"))'],
		['one that is not closed, in a tag of Pug', 'div\n  | <b>a\n  p c\np d', 'div(b("a" p("c"))) p("d")'],
		['a name of code', '<h#{n}>\nb a\n</h#{n}>', 'h#{n}(b("a"))'],
		['a name of code in SVG', 'svg.a\n  | <h#{n}>\n  g', 'svg(h#{n}(g()))'],
	])('%s', (_, code, expected) => {
		expect(tree(code)).toBe(expected);
	});

	test('the tree is the one of the document when the texts have the tag of one', () => {
		expect(tree('doctype html\n<html lang="en">\nhead\n  title a\nbody\n  p b\n</html>')).toBe(
			'doctype:doctype html html(head(title("a")) body(p("b")))',
		);
	});

	test('an element ends with the tag of Pug that it is in, whatever is after it', () => {
		expect(tree('section\n  <div>\nsection\n  | a </div>')).toBe('section(div()) section("a" invalid:</div>)');
		expect(tree('div\n  </div>\np a')).toBe('div(invalid:</div>) p("a")');
	});

	test('an element does not go from what a mixin or a block of a template has to what is around it', () => {
		expect(tree('+foo\n  <div>\np a\n</div>')).toBe('+foo(div()) p("a") invalid:</div>');
		expect(tree('block foo\n  <div>\np a\n</div>')).toBe('{NamedBlock div()} p("a") invalid:</div>');
		expect(tree('<div>\n+foo\n  </div>\np a')).toBe('div(+foo(invalid:</div>) p("a"))');
		expect(tree('<!--\nblock c\n  | -->\np a')).toBe('comment:<!-- {NamedBlock "-->"} p("a")');
	});

	test('an end tag does not close the tag of Pug that it is in', () => {
		expect(tree('<div>\ndiv\n  </div>\n  article #{x}')).toBe('div(div(invalid:</div> article({Code})))');
	});

	test('a block that an element starts in and does not end in has no content', () => {
		expect(tree('ul\n  if a\n    <li class="b">\n  | c\n  | </li>')).toBe('ul({Conditional} li("c"))');
	});

	test('a tag that the text ends in is one of the text', () => {
		expect(tree('p a <b\np c')).toBe('p("a" invalid:<b) p("c")');
	});
});

describe('The HTML of a text is read as Pug outputs it', () => {
	test.each([
		['an interpolation of a tag in a block of text', 'p.\n  a #[b c #[i d]] e\n  f', 'p("a" b("c" i("d")) "e f")'],
		['a bracket in the attribute of one', 'p.\n  a #[a(href=x[0]) y] e\n  f', 'p("a" a("y") "e f")'],
		['a bracket in the text of one, which ends it', 'p.\n  a #[b c [d] e] f\n  g', 'p("a" b("c [d") "e] f g")'],
		['an interpolation in an element of HTML', 'p.\n  <b>a #[i b]</b>\n  c', 'p(b("a" i("b")) "c")'],
		['code in a text', 'p.\n  a #{x} b\n  c', 'p("a" {Code} "b c")'],
		['a text that is after code, in the last block of text', 'p.\n  #{x} b\n  c', 'p({Code} "b c")'],
		['an escaped interpolation', String.raw`p a \#{b} \#[c] <i>d</i>`, 'p("a #{b} #[c]" i("d"))'],
		['a tag over two lines', 'p\n  | <b\n  | class="c">a</b>', 'p(b("a"))'],
		['no element in text only', 'textarea <b>\ntitle a <b>c</b>', 'textarea("<b>") title("a <b>c</b>")'],
		['an element in the title of SVG', 'svg\n  title a <b>c</b>', 'svg(title("a" b("c")))'],
		['a CDATA section in SVG', 'svg\n  text <![CDATA[a <b>]]>', 'svg(text("<![CDATA[a <b>]]>"))'],
		['one in the title of SVG', 'svg\n  title <![CDATA[a <b>]]>', 'svg(title("<![CDATA[a <b>]]>"))'],
		['one with code in it', 'svg\n  title <![CDATA[a #{x} <b>]]>', 'svg(title("<![CDATA[a" {Code} "<b>]]>"))'],
		[
			'one with some tags of Pug in it',
			'svg\n  foreignObject\n    | <![CDATA[\n    b c\n    i d\n    | ]]><u>e</u>\n    p f',
			'svg(foreignObject("<b>c</b><i>d</i>" u("e") p("f")))',
		],
		[
			'one with some tags of Pug after code in it',
			'svg\n  desc\n    | <![CDATA[a\n    = x\n    b c\n    i d\n    | ]]>',
			'svg(desc("<![CDATA[a" {Code} "<b>c</b><i>d</i>"))',
		],
		[
			'one that is not closed in the element',
			'svg\n  title <![CDATA[\n  text c]]>',
			'svg(title("<![CDATA[") text("c]]>"))',
		],
		['one in a branch', 'svg\n  title\n    if a\n      | <![CDATA[<b>]]>', 'svg(title({if "<![CDATA[<b>]]>"}))'],
		[
			'one and an element in foreignObject',
			'svg\n  foreignObject\n    | <![CDATA[a]]><b>c</b>\n    p d',
			'svg(foreignObject("<![CDATA[a]]>" b("c") p("d")))',
		],
		['one in the text of MathML', 'math\n  mi <![CDATA[<b>]]>', 'math(mi("<![CDATA[<b>]]>"))'],
		[
			'one in an annotation of HTML',
			'math\n  annotation-xml(encoding="text/html") <![CDATA[<b>]]>',
			'math(annotation-xml("<![CDATA[<b>]]>"))',
		],
		[
			'one in an element of HTML, which is a comment',
			'svg\n  title\n    b <![CDATA[a]]>',
			'svg(title(b(comment:<![CDATA[a]]>)))',
		],
	])('%s', (_, code, expected) => {
		expect(tree(code)).toBe(expected);
	});

	test('code in the value of an attribute is the value', () => {
		const [, b] = parser.parse('p <b class="#{x}" id="a#{y}" #{z} title=#{t}>a</b>').nodeList;
		const attributes = b?.type === 'starttag' ? b.attributes : [];
		expect(
			attributes.map(attr => [attr.type, attr.raw, attr.offset, attr.type === 'attr' && attr.isDynamicValue]),
		).toStrictEqual([
			['attr', 'class="#{x}"', 5, true],
			['attr', 'id="a#{y}"', 18, true],
			['spread', '#{z}', 29, false],
			['attr', 'title=#{t}', 34, true],
		]);
	});

	test('a value over two lines has the line break that Pug outputs', () => {
		const [, a] = parser.parse('p\n  | <a title="b\n  | c &amp; d">e</a>').nodeList;
		const [attr] = a?.type === 'starttag' ? a.attributes : [];
		expect(attr?.type === 'attr' && [attr.value.raw, attr.potentialValue]).toStrictEqual([
			'b\n  | c &amp; d',
			'b\nc & d',
		]);
	});

	test('the data of a text is what Pug outputs, with the character references decoded', () => {
		const dataOf = (code: string) =>
			parser.parse(code).nodeList.flatMap(node => (node.type === 'text' ? [[node.raw, node.data]] : []));
		expect(dataOf('p\n  | a &lt;\n  | b')).toStrictEqual([['a &lt;\n  | b', 'a <\nb']]);
		expect(dataOf('textarea\n  | a &lt;\n  | b')).toStrictEqual([['a &lt;\n  | b', 'a <\nb']]);
		expect(dataOf('xmp\n  | a &lt;\n  | b')).toStrictEqual([['a &lt;\n  | b', 'a &lt;\nb']]);
		expect(dataOf('p a &lt; b')).toStrictEqual([['a &lt; b', undefined]]);
	});

	test('a parse error has its place in the source', () => {
		const code = '<section>\np\n  | <b\n  | a a>c</b>\n</section>';
		const errors = parser.parse(code).parseErrors ?? [];
		expect(errors.map(error => [error.code, error.startLine, error.startCol, error.raw])).toStrictEqual([
			['duplicate-attribute', 4, 7, 'a'],
		]);
	});
});

/**
 * Makes a code of Pug at random, and the HTML that Pug compiles it to. The elements are ones that no other tag closes, and
 * each one that is written in HTML is closed in the list of nodes that it is opened in.
 */
function createCodeAndHtml(seed: number) {
	let state = seed;
	const random = () => {
		state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
		return state / 2_147_483_648;
	};
	const pick = <T>(items: readonly T[]) => items[Math.floor(random() * items.length)]!;
	const pickName = () => pick(['div', 'section', 'span']);
	type Line = { readonly kind: 'tag' | 'pipe' | 'html'; readonly code: string; readonly html: string };

	const createInline = (depth: number): string => {
		if (depth === 0 || random() < 0.4) {
			return pick(['a', 'b c', '&amp;', 'a > b', 'a<br>b', 'a <!-- </div> --> b']);
		}
		const name = pickName();
		return `x<${name}>${createInline(depth - 1)}</${name}> y`;
	};
	const join = (lines: readonly Line[]) => ({
		code: lines.map(line => line.code).join('\n'),
		// Pug outputs a line break between two lines of one kind of text
		html: lines
			.map((line, i) => (line.kind !== 'tag' && lines[i - 1]?.kind === line.kind ? '\n' : '') + line.html)
			.join(''),
	});
	const createText = (html: string, indent: string): Line =>
		html.startsWith('<') && !html.includes('\n') && random() < 0.5
			? { kind: 'html', code: indent + html, html }
			: { kind: 'pipe', code: `${indent}| ${html.replaceAll('\n', `\n${indent}| `)}`, html };
	const createLines = (depth: number, indent: string): readonly Line[] =>
		Array.from({ length: 1 + Math.floor(random() * 3) }).flatMap((): readonly Line[] => {
			const name = pickName();
			const inline = createInline(2);
			const kind = depth < 4 ? pick(['tag', 'block', 'html', 'html', 'line', 'text', 'pipe']) : 'pipe';
			switch (kind) {
				case 'tag': {
					const { code, html } = join(createLines(depth + 1, `${indent}  `));
					return [{ kind: 'tag', code: `${indent}${name}\n${code}`, html: `<${name}>${html}</${name}>` }];
				}
				case 'block': {
					const { code, html } = join(createLines(depth + 1, `${indent}  `));
					return [{ kind: 'tag', code: `${indent}${pick(['each a in b', 'while a'])}\n${code}`, html }];
				}
				case 'html': {
					return [
						createText(
							pick([`<${name}>`, `<${name} class="a>b">`, `x<${name}>`, `<${name}\nid=a>`]),
							indent,
						),
						...createLines(depth + 1, indent),
						createText(pick([`</${name}>`, `y</${name}>`, `</${name}>z`]), indent),
					];
				}
				case 'line': {
					return [{ kind: 'tag', code: `${indent}${name} ${inline}`, html: `<${name}>${inline}</${name}>` }];
				}
				case 'text': {
					return [
						{
							kind: 'tag',
							code: `${indent}${name}.\n${indent}  ${inline}\n${indent}  b`,
							html: `<${name}>${inline}\nb</${name}>`,
						},
					];
				}
				default: {
					return [createText(inline, indent)];
				}
			}
		});
	return join(createLines(0, ''));
}

describe('Codes made at random', () => {
	const cases = Array.from({ length: 500 }, (_, i) => createCodeAndHtml(i + 1));

	test('have the tree that the HTML of them has', () => {
		// A block divides a text that is one in the HTML
		const joinTexts = (doc: MLASTDocument) => treeOf(doc, false).replaceAll('" "', '').replaceAll(/\s/g, '');
		for (const { code, html } of cases) {
			expect(joinTexts(parser.parse(code)), code).toBe(
				joinTexts(htmlParser.parse(html, { documentMode: 'fragment' })),
			);
		}
	});

	test('have each node in its place of the source, and no part of the source in two nodes', () => {
		for (const { code } of cases) {
			const { nodeList } = parser.parse(code);
			const uuids = new Map(nodeList.map(node => [node.uuid, node]));
			let end = 0;
			for (const node of nodeList) {
				expect(node.raw, code).toBe(code.slice(node.offset, node.offset + node.raw.length));
				expect(node.offset, code).toBeGreaterThanOrEqual(end);
				end = node.offset + node.raw.length;
				if (node.type === 'endtag' || !node.parentNodeUuid) {
					continue;
				}
				const parent = uuids.get(node.parentNodeUuid);
				expect(parent && 'childNodes' in parent && parent.childNodes, code).toContain(node);
				expect(parent && 'depth' in parent && 'depth' in node && node.depth - parent.depth, code).toBe(1);
			}
		}
	});
});

describe('The data of a text over some lines, which has a CDATA section', () => {
	const dataOf = (code: string) =>
		parser.parse(code).nodeList.flatMap(node => (node.type === 'text' ? [node.data] : []));

	test.each([
		['has no delimiter', 'svg\n  title.\n    <![CDATA[a &amp;\n    b]]>', ['\n    a &amp;\nb']],
		['is empty in an empty section', 'svg\n  title\n    | <![CDATA[\n    | ]]>', ['\n']],
		['is decoded around the section', 'svg\n  text\n    | &amp;<![CDATA[&amp;\n    | ]]>&amp;', ['&&amp;\n&']],
		[
			'is as written after code in the section',
			'svg\n  title.\n    <![CDATA[a#{x}\n    &amp;]]>\n    &amp;',
			[undefined, '\n&amp;\n&'],
		],
		[
			'is as written in each branch that closes the section',
			'svg\n  title\n    | <![CDATA[\n    | a\n    if x\n      | &amp;\n      | ]]>\n    else\n      | &lt;\n      | ]]>',
			['\na', '&amp;\n', '&lt;\n'],
		],
		[
			'is decoded after a statement that closes the section in one branch only',
			'svg\n  title\n    | <![CDATA[a\n    if x\n      | b]]>\n    else\n      | &lt;\n      | c\n    | &amp;\n    | d',
			[undefined, undefined, '&lt;\nc', '&\nd'],
		],
		['keeps the delimiters in an element of HTML', 'textarea\n  | <![CDATA[a\n  | ]]>', ['<![CDATA[a\n]]>']],
	])('%s', (_, code, expected) => {
		expect(dataOf(code)).toStrictEqual(expected);
	});
});

test('A text in a branch tells whether a CDATA section is open where it starts', () => {
	const code =
		'svg\n  title\n    | <![CDATA[a\n    if x\n      | b]]>\n    else\n      | c\n      if y\n        | d\n      else\n        | d]]>\n    | e';
	const texts = parser.parse(code).nodeList.flatMap(node => (node.type === 'text' ? [node] : []));
	expect(texts.map(({ raw, startsInCDATASection }) => [raw, startsInCDATASection])).toStrictEqual([
		['<![CDATA[a', false],
		['b]]>', true],
		['c', true],
		['d', true],
		['d]]>', true],
		['e', false],
	]);
});

// Pug writes the value of an attribute as code, and HTML reads what the code gives
test.each([
	['annotation-xml(encoding="text/html")', 'http://www.w3.org/1999/xhtml'],
	["annotation-xml(encoding='application/xhtml+xml')", 'http://www.w3.org/1999/xhtml'],
	['annotation-xml(encoding="MathML-Content")', 'http://www.w3.org/1998/Math/MathML'],
	['annotation-xml(encoding=type)', 'http://www.w3.org/1998/Math/MathML'],
	['annotation-xml(\'encoding\'="text/html")', 'http://www.w3.org/1999/xhtml'],
	['annotation-xml(encoding=`text/html`)', 'http://www.w3.org/1999/xhtml'],
	['annotation-xml(encoding="text/" + "html")', 'http://www.w3.org/1998/Math/MathML'],
])('The elements in %s are in %s', (annotation, namespace) => {
	const { nodeList } = parser.parse(`math\n  ${annotation}\n    p a`);
	const p = nodeList.find(node => node.type === 'starttag' && node.nodeName === 'p');
	expect(p?.type === 'starttag' && p.namespace).toBe(namespace);
});
