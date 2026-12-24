import type { MLASTElement, MLASTTag, MLASTText } from '@markuplint/ml-ast';

import { describe, test, expect } from 'vitest';

import { Parser } from './parser.js';

class DefaultParser extends Parser {}

// A language that closes an element only with `/>` or its end tag (`<br>` is not closed by its name)
class XmlParser extends Parser {
	constructor() {
		super({ selfCloseType: 'xml' });
	}
}

const HTML = 'http://www.w3.org/1999/xhtml';
const SVG = 'http://www.w3.org/2000/svg';

const fragment = (raw: string) => ({ raw, offset: 0, line: 1, col: 1, depth: 0, parentNode: null });

const describeNodes = (nodes: readonly (MLASTTag | MLASTText)[]) =>
	nodes.map(node =>
		node.type === 'starttag'
			? `${node.nodeName} ${node.namespace === SVG ? 'svg' : node.namespace === HTML ? 'html' : node.namespace}`
			: `${node.type} ${JSON.stringify(node.raw)}`,
	);

describe('Parser#parseCodeFragment', () => {
	test('a start tag is in the namespace that the open elements of the fragment give', () => {
		const nodes = new DefaultParser().parseCodeFragment(
			fragment('<svg><foreignObject><div></div></foreignObject><g></g></svg><p></p>'),
		);
		expect(describeNodes(nodes.filter(node => node.type === 'starttag'))).toStrictEqual([
			'svg svg',
			'foreignObject svg',
			'div html',
			'g svg',
			'p html',
		]);
	});

	test('a void element of HTML is not the parent of what follows it', () => {
		const nodes = new XmlParser().parseCodeFragment(fragment('<math><mtext><br><mglyph></mglyph></mtext></math>'));
		expect(describeNodes(nodes.filter(node => node.type === 'starttag'))).toStrictEqual([
			'math http://www.w3.org/1998/Math/MathML',
			'mtext http://www.w3.org/1998/Math/MathML',
			'br html',
			'mglyph http://www.w3.org/1998/Math/MathML',
		]);
	});

	test('a component in the fragment is closed by its end tag, and is no integration point', () => {
		const nodes = new DefaultParser().parseCodeFragment(
			fragment('<math><mi><Comp></Comp><mglyph></mglyph></mi><mi><Desc><b></b></Desc></mi></math>'),
		);
		expect(describeNodes(nodes.filter(node => node.type === 'starttag'))).toStrictEqual([
			'math http://www.w3.org/1998/Math/MathML',
			'mi http://www.w3.org/1998/Math/MathML',
			'Comp html',
			'mglyph http://www.w3.org/1998/Math/MathML',
			'mi http://www.w3.org/1998/Math/MathML',
			'Desc html',
			'b html',
		]);
	});

	test('`/>` closes an element of foreign content', () => {
		const nodes = new DefaultParser().parseCodeFragment(fragment('<svg><foreignObject/><rect/></svg><p></p>'));
		expect(describeNodes(nodes.filter(node => node.type === 'starttag'))).toStrictEqual([
			'svg svg',
			'foreignObject svg',
			'rect svg',
			'p html',
		]);
	});

	test('the content of the `style` of SVG is markup, that of the `script` of HTML in SVG is text', () => {
		const nodes = new DefaultParser().parseCodeFragment(
			fragment(
				'<svg><style>a <g></g></style><foreignObject><script>s.replace(/<br\\s*\\/?>/g, "")</script></foreignObject></svg>',
			),
		);
		expect(describeNodes(nodes)).toStrictEqual([
			'svg svg',
			'style svg',
			'text "a "',
			'g svg',
			'endtag "</g>"',
			'endtag "</style>"',
			'foreignObject svg',
			'script html',
			'text "s.replace(/<br\\\\s*\\\\/?>/g, \\"\\")"',
			'endtag "</script>"',
			'endtag "</foreignObject>"',
			'endtag "</svg>"',
		]);
	});

	test('an end tag that no start tag of the fragment opens moves the nodes after it to the parent', () => {
		const nodes = new DefaultParser().parseCodeFragment(fragment('<a><b>x</c>y</b></a>'));
		expect(nodes.map(node => `${node.raw} ${node.depth}`)).toStrictEqual([
			'<a> 0',
			'<b> 1',
			'x 2',
			'</c> 1',
			'y 1',
			'</b> 1',
			'</a> 0',
		]);
	});

	test('in a text that the language has placed, an end tag that no start tag opens closes nothing', () => {
		const nodes = new DefaultParser().parseCodeFragment(fragment('<a><b>x</c>y</b></a>'), { inPlacedText: true });
		expect(nodes.map(node => `${node.raw} ${node.depth}`)).toStrictEqual([
			'<a> 0',
			'<b> 1',
			'x 2',
			'</c> 2',
			'y 2',
			'</b> 1',
			'</a> 0',
		]);
	});
});

describe('Parser#isOwnedEndTag', () => {
	const body = { nodeName: 'body' } as MLASTElement;
	const div = { nodeName: 'div' } as MLASTElement;
	const tag = (nodeName: string) => ({ nodeName }) as MLASTTag;

	test('is the `</html>` in a text of `body` by default', () => {
		const parser = new DefaultParser();
		expect(parser.isOwnedEndTag(tag('html'), body)).toBe(true);
		expect(parser.isOwnedEndTag(tag('HTML'), body)).toBe(true);
		expect(parser.isOwnedEndTag(tag('html'), div)).toBe(false);
		expect(parser.isOwnedEndTag(tag('body'), body)).toBe(false);
		expect(parser.isOwnedEndTag(tag('html'), null)).toBe(false);
	});
});

describe('Parser#parseCodeFragment: an end tag without a name', () => {
	test('is one tag, and not a part of the text around it', () => {
		const nodes = new DefaultParser().parseCodeFragment(fragment('a</>b'));
		expect(nodes.map(node => `${node.type} ${node.raw}@${node.offset}`)).toStrictEqual([
			'text a@0',
			'endtag </>@1',
			'text b@4',
		]);
	});
});

describe('Parser#parseCodeFragment: a solidus in a tag', () => {
	test.each(['<a/b>', '<a / b>'])('%s is the element `a` with the attribute `b`', raw => {
		const nodes = new DefaultParser().parseCodeFragment(fragment(raw));
		expect(nodes).toHaveLength(1);
		const tag = nodes[0] as MLASTElement;
		expect(tag.type).toBe('starttag');
		expect(tag.nodeName).toBe('a');
		expect(tag.attributes.map(attr => attr.raw)).toStrictEqual(['b']);
		expect(tag.attributes.map(attr => raw.slice(attr.offset, attr.offset + attr.raw.length))).toStrictEqual(['b']);
		expect(tag.attributes.map(attr => attr.col)).toStrictEqual([raw.indexOf('b') + 1]);
	});

	test('the attribute after an attribute and a solidus is at its place', () => {
		const raw = '<a c/b>';
		const tag = new DefaultParser().parseCodeFragment(fragment(raw))[0] as MLASTElement;
		expect(tag.attributes.map(attr => [attr.raw, attr.offset])).toStrictEqual([
			['c', 3],
			['b', 5],
		]);
	});

	test('a start tag with a solidus between attributes is one tag, whose attributes are at their places', () => {
		const raw = '<a b="c" /d="e"> y';
		const nodes = new DefaultParser().parseCodeFragment(fragment(raw));
		const tag = nodes[0] as MLASTElement;
		expect(nodes.map(node => node.type)).toStrictEqual(['starttag', 'text']);
		expect(tag.attributes.map(attr => `${attr.raw}@${attr.offset}`)).toStrictEqual(['b="c"@3', 'd="e"@10']);
	});

	test.each(['<a/=x>', '<a / ">', "<a/'x'>", '<a/=>', '<a b/=c>', '<a/ /b>'])(
		'%s is a start tag that is read to its end',
		raw => {
			const nodes = new DefaultParser().parseCodeFragment(fragment(raw));
			expect(nodes.map(node => `${node.type}:${node.raw}`)).toStrictEqual([`starttag:${raw}`]);
		},
	);

	test.each(['x <a b=" y', "x <a b='c> y"])('a start tag with a value that is not closed (%s) is text', raw => {
		const nodes = new DefaultParser().parseCodeFragment(fragment(raw));
		expect(nodes.every(node => node.type === 'text')).toBe(true);
		expect(nodes.map(node => node.raw).join('')).toBe(raw);
	});

	test('the part of a tag that cannot be read is one text with the text around it, and what follows it is read', () => {
		const nodes = new DefaultParser().parseCodeFragment(fragment('x <a b=" y <i>z'));
		expect(nodes.map(node => `${node.type}:${node.raw}@${node.offset}`)).toStrictEqual([
			'text:x <a b=" y @0',
			'starttag:<i>@11',
			'text:z@14',
		]);
	});

	test('the positions of what follows tags that cannot be read count the lines', () => {
		const nodes = new DefaultParser().parseCodeFragment(fragment('x\n<a b=\'\n y <c d=" z <i>w'));
		expect(
			nodes.map(node => `${node.raw.replaceAll('\n', '⏎')}@${node.offset}:${node.line}:${node.col}`),
		).toStrictEqual(['x⏎<a b=\'⏎ y <c d=" z @0:1:1', '<i>@21:3:13', 'w@24:3:16']);
	});

	test.each([
		['<a/b', ['starttag:<a/b@0'], [['b']]],
		['x <a/b y', ['text:x @0', 'starttag:<a/b y@2'], [['b', 'y']]],
		['<a/', ['starttag:<a/@0'], [[]]],
		['<a b c', ['starttag:<a b c@0'], [['b', 'c']]],
		['x <a b=1', ['text:x @0', 'starttag:<a b=1@2'], [['b=1']]],
	])(
		'a start tag that is not ended (%s) is read to the end of the code, each attribute once',
		(raw, expected, attrs) => {
			const nodes = new DefaultParser().parseCodeFragment(fragment(raw));
			expect(nodes.map(node => `${node.type}:${node.raw}@${node.offset}`)).toStrictEqual(expected);
			expect(
				nodes
					.filter((node): node is MLASTElement => node.type === 'starttag')
					.map(tag => tag.attributes.map(a => a.raw)),
			).toStrictEqual(attrs);
		},
	);

	// Only `/>` ends a tag as self-closing: a solidus that a space or a name follows is a parse error and is dropped
	test.each([
		['<a />', '/>'],
		['<a//>', '/>'],
		['<a / >', '>'],
		['<a/ >', '>'],
		['<a b="c"/ >', '>'],
		['<a/b>', '>'],
	])('the tag %s is closed with `%s`', (raw, tagCloseChar) => {
		const tag = new DefaultParser().parseCodeFragment(fragment(raw))[0] as MLASTElement;
		expect(tag.tagCloseChar).toBe(tagCloseChar);
	});

	test('the attribute after a solidus is at its place when an astral character is before it', () => {
		const raw = '<a t="😀"/b>';
		const tag = new DefaultParser().parseCodeFragment(fragment(raw))[0] as MLASTElement;
		expect(tag.attributes.map(attr => `${attr.raw}@${attr.offset}`)).toStrictEqual(['t="😀"@3', 'b@10']);
	});

	test('the attributes are at their places after a solidus in a tag on another line', () => {
		const raw = '<div>\n<a x/b="1" c>';
		const tag = new DefaultParser()
			.parseCodeFragment(fragment(raw))
			.find((node): node is MLASTElement => node.type === 'starttag' && node.nodeName === 'a')!;
		expect(tag.attributes.map(attr => `${attr.raw}@${attr.offset}:${attr.line}:${attr.col}`)).toStrictEqual([
			'x@9:2:4',
			'b="1"@11:2:6',
			'c@17:2:12',
		]);
	});
});

describe('Parser#parseCodeFragment: a text of many tags', () => {
	// It reads the rest of the text by an index and never copies it for each tag, so the time grows with the size of
	// the text. A copy for each tag took seconds for this size (a quadratic growth).
	test('is read in a time that does not grow with the square of its size', () => {
		const raw = 'x<a b="c">'.repeat(20_000);
		const start = performance.now();
		const nodes = new DefaultParser().parseCodeFragment(fragment(raw));
		const elapsed = performance.now() - start;
		expect(nodes).toHaveLength(40_000);
		expect(elapsed).toBeLessThan(5000);
	});
});
