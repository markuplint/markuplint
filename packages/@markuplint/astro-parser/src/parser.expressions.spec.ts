import { nodeListToDebugMaps } from '@markuplint/parser-utils';
import { describe, test, expect } from 'vitest';

import { parser } from './parser.js';

const map = (code: string) => nodeListToDebugMaps(parser.parse(code).nodeList);

/**
 * Characterizes how an expression that contains elements is split: the code before the first element and the code after
 * the last one are a `MustacheTag` each, which may be a brace alone.
 */
describe('expressions that contain elements', () => {
	test('an expression that is only an element is a single MustacheTag around it', () => {
		expect(map('<p>{<b></b>}</p>')).toEqual([
			'[1:1]>[1:4](0,3)p: <p>',
			'[1:4]>[1:13](3,12)#ps:MustacheTag: {<b></b>}',
			'[1:5]>[1:8](4,7)b: <b>',
			'[1:8]>[1:12](7,11)b: </b>',
			'[1:13]>[1:17](12,16)p: </p>',
		]);
	});

	test('a conditional expression with two elements', () => {
		expect(map('<p>{cond ? <a></a> : <b></b>}</p>')).toEqual([
			'[1:1]>[1:4](0,3)p: <p>',
			'[1:4]>[1:12](3,11)#ps:MustacheTag: {cond␣?␣',
			'[1:12]>[1:15](11,14)a: <a>',
			'[1:15]>[1:19](14,18)a: </a>',
			'[1:22]>[1:25](21,24)b: <b>',
			'[1:25]>[1:29](24,28)b: </b>',
			'[1:29]>[1:30](28,29)#ps:MustacheTag: }',
			'[1:30]>[1:34](29,33)p: </p>',
		]);
	});

	test('a logical expression with an element', () => {
		expect(map('<p>{cond && <b></b>}</p>')).toEqual([
			'[1:1]>[1:4](0,3)p: <p>',
			'[1:4]>[1:13](3,12)#ps:MustacheTag: {cond␣&&␣',
			'[1:13]>[1:16](12,15)b: <b>',
			'[1:16]>[1:20](15,19)b: </b>',
			'[1:20]>[1:21](19,20)#ps:MustacheTag: }',
			'[1:21]>[1:25](20,24)p: </p>',
		]);
	});

	test('a comment and the white space between elements next to each other are nodes of the page', () => {
		const { nodeList } = parser.parse('<p>{cond && <a></a> <b></b><!-- c -->}</p>');
		expect(nodeListToDebugMaps(nodeList, false)).toEqual([
			'[1:1]>[1:4](0,3)p: <p>',
			'[1:4]>[1:13](3,12)#ps:MustacheTag: {cond␣&&␣',
			'[1:13]>[1:16](12,15)a: <a>',
			'[1:16]>[1:20](15,19)a: </a>',
			'[1:20]>[1:21](19,20)#text: ␣',
			'[1:21]>[1:24](20,23)b: <b>',
			'[1:24]>[1:28](23,27)b: </b>',
			'[1:28]>[1:38](27,37)#comment: <!--␣c␣-->',
			'[1:38]>[1:39](37,38)#ps:MustacheTag: }',
			'[1:39]>[1:43](38,42)p: </p>',
		]);
	});

	test.each([
		['{<a></a>}', 'always'],
		['{<a></a><b></b>}', 'always'],
		['{[<a></a>, <b></b>]}', 'always'],
		['{cond && <a></a><b></b>}', 'together'],
		['{items.map(item => [<a></a>, <b></b>])}', 'together'],
		['{cond ? <a></a> : <b></b>}', undefined],
		['{name}', undefined],
	])('%s tells which of its elements are rendered', (code, rendersChildNodes) => {
		const [block] = parser.parse(code).nodeList;
		expect(block?.type === 'psblock' && [block.rendersChildNodes]).toStrictEqual([rendersChildNodes]);
	});

	test('the closing MustacheTag may render a text', () => {
		const blocks = parser
			.parse('<p>{cond ? <a></a> : name}</p>')
			.nodeList.filter(node => node.type === 'psblock')
			.map(block => [block.raw, block.renderedText]);
		expect(blocks).toStrictEqual([
			['{cond ? ', undefined],
			[' : name}', [null]],
		]);
	});

	test.each([
		['{a && (<b />)}'],
		['{a ? <b /> : <i />}'],
		['{a ? <b /> : null}'],
		["{a ? <b /> : ''}"],
		['{a ? <b /> : c ? <i /> : undefined}'],
		['{[<b />, <i />,]}'],
		['{a.map(c => (<b />))}'],
		['{a.map(c => c && <b />)}'],
		['{a.map(async c => (<b />))}'],
		['{a.map(c => { return <b />; })}'],
		['{a.map(function (c) { if (c) { return <b />; } return; })}'],
		['{(() => <b />)()}'],
	])('the closing MustacheTag of %s renders nothing', code => {
		const closing = parser.parse(`<p>${code}</p>`).nodeList.findLast(node => node.type === 'psblock');
		expect(closing?.renderedText).toStrictEqual([]);
	});

	test.each([
		['{a ? <b /> : 0}', [null, '0', null]],
		['{a ? <b /> : true}', [null, 'true', null]],
		["{a ? <b /> : 'c'}", [null, 'c', null]],
		['{a ? <b /> : c ? name : <i />}', [null]],
		['{[<b />, name]}', [null]],
		['{a.map(c => (c ? <b /> : c.name))}', [null]],
		['{a.map(c => { if (c) { return <b />; } return name; })}', [null]],
		['{render(<b />)}', [null]],
		['{a.filter(c => (<b />))}', [null]],
	])('the closing MustacheTag of %s may render something', (code, texts) => {
		const closing = parser.parse(`<p>${code}</p>`).nodeList.findLast(node => node.type === 'psblock');
		expect(closing?.renderedText?.map(piece => piece && piece.text)).toStrictEqual(texts);
	});

	test.each([
		['<p>{a && (<b></b><i></i>)}</p>', ['p', '{a && (', 'b', '/b', 'i', '/i', ')}', '/p']],
		['<p>{\n<b></b>\n<i></i>\n}</p>', ['p', '{\n', 'b', '/b', '\n', 'i', '/i', '\n}', '/p']],
		['<p>{ <b></b> }</p>', ['p', '{ ', 'b', '/b', ' }', '/p']],
		['<p>{ <b></b> /* c */ }</p>', ['p', '{ ', 'b', '/b', ' /* c */ ', '}', '/p']],
		['<p>{<b></b>/* c */}</p>', ['p', '{', 'b', '/b', '/* c */', '}', '/p']],
		['<p>{a ? (<b></b><i></i>) : <u></u>}</p>', ['p', '{a ? (', 'b', '/b', 'i', '/i', 'u', '/u', '}', '/p']],
	])(
		'nodes side by side, and a node with a comment, are not in a fragment that the source does not have: %j',
		(code, expected) => {
			const { nodeList } = parser.parse(code);
			expect(
				nodeList.map(node =>
					node.type === 'starttag' ? node.nodeName : node.type === 'endtag' ? `/${node.nodeName}` : node.raw,
				),
			).toStrictEqual(expected);
			// No part of the source is in two nodes
			const ranges = nodeList.map(node => [node.offset, node.offset + node.raw.length]);
			expect(ranges.toSorted(([a = 0], [b = 0]) => a - b).flat()).toStrictEqual(
				ranges.flat().toSorted((a, b) => a - b),
			);
		},
	);

	test.each([
		['<p>{<b></b> x}</p>', [' x']],
		['<p>{<b></b> x <i></i> y}</p>', [' x ', ' y']],
		['<p>{<b></b>, x}</p>', [', x']],
		['<p>{a && (<b></b> <i></i>)}</p>', [' ']],
		['<p>{a.map(x => <b></b> <i></i>)}</p>', [' ']],
		['<p>{<b></b> x {y} }</p>', [' x ']],
	])('what is written after an element of the expression is a text of the page: %j', (code, texts) => {
		const { nodeList } = parser.parse(code);
		expect(nodeList.flatMap(node => (node.type === 'text' ? [node.raw] : []))).toStrictEqual(texts);
	});

	test('fragment shorthand is a nameless fragment element', () => {
		expect(map('<><b></b></>')).toEqual([
			'[1:1]>[1:3](0,2)#jsx-fragment: <>',
			'[1:3]>[1:6](2,5)b: <b>',
			'[1:6]>[1:10](5,9)b: </b>',
			'[1:10]>[1:13](9,12)#jsx-fragment: </>',
		]);
	});

	test('the Fragment component is an element named Fragment', () => {
		expect(map('<Fragment><b></b></Fragment>')).toEqual([
			'[1:1]>[1:11](0,10)Fragment: <Fragment>',
			'[1:11]>[1:14](10,13)b: <b>',
			'[1:14]>[1:18](13,17)b: </b>',
			'[1:18]>[1:29](17,28)Fragment: </Fragment>',
		]);
	});

	test('a self-closing script produces no text node', () => {
		expect(map('<script />')).toEqual(['[1:1]>[1:11](0,10)script: <script␣/>']);
	});
});

/**
 * The JavaScript parser that reads a value in braces cannot read the types of TypeScript, and the value ends at the
 * brace that closes it.
 */
describe('a value with the types of TypeScript', () => {
	test.each([
		['(l: string) => l'],
		['x.filter((line): line is string => Boolean(line))'],
		['(l: string) => `${l}}`'],
	])('%s', value => {
		const element = parser.parse(`<a b={${value}} c={d}>e</a>`).nodeList.find(node => node.type === 'starttag');
		expect(
			element?.type === 'starttag' &&
				element.attributes.map(attr => (attr.type === 'attr' ? [attr.name.raw, attr.value.raw] : null)),
		).toStrictEqual([
			['b', value],
			['c', 'd'],
		]);
	});
});

describe('the text that an expression renders', () => {
	/** The texts of each block of the expressions in a paragraph, and `undefined` for one that tells none */
	const textsOf = (code: string) =>
		parser
			.parse(`<p>一${code}三</p>`)
			.nodeList.filter(node => node.type === 'psblock')
			.map(node => node.renderedText?.map(piece => piece && piece.text));

	test.each([
		['{"二"}', ['二']],
		["{'二' + '三'}", ['二', '三']],
		['{`二${2}`}', ['二', '2']],
		['{true}', ['true']],
		['{false}', []],
		['{null}', []],
		['{["二", "三"]}', [null, '二', null, '三', null]],
		['{"二" as string}', ['二']],
		['{"a&amp;b"}', ['a&amp;b']],
	])('%s renders %j', (code, texts) => {
		expect(textsOf(code)).toStrictEqual([texts]);
	});

	test('tells no text of code', () => {
		expect(textsOf('{value}')).toStrictEqual([undefined]);
	});

	test('reads a string that is beside an element in the part of the expression that has it', () => {
		expect(textsOf('{ok ? <b /> : "二"}')).toStrictEqual([undefined, [null, '二', null]]);
		expect(textsOf('{ok ? "二" : <b />}')).toStrictEqual([[null, '二', null], [null]]);
	});

	test('says where the characters are written in the block', () => {
		const block = parser.parse('<p>{ "二" }</p>').nodeList.find(node => node.type === 'psblock');
		expect(block?.type === 'psblock' && block.renderedText).toStrictEqual([{ text: '二', start: 3, end: 4 }]);
	});
});

/** As in JSX, a comment of JavaScript in an expression is a comment node in the block of the expression */
describe('the comments of an expression', () => {
	test.each([
		['<p>{/* c */}</p>', ['/* c */']],
		['<p>{ // c\n}</p>', ['// c']],
		['<p>{x /* c */}</p>', ['/* c */']],
		['<p>{/* c */ /* d */}</p>', ['/* c */', '/* d */']],
		['<p>{/* textlint-disable */}a</p>', ['/* textlint-disable */']],
		// Those of the front matter, of an attribute and of a script are of the code there
		['---\n// c\n---\n<p a={/* d */ 1}></p><script>/* e */</script>', []],
		// After an element, it is text: the compiler of Astro writes it to the page
		['<p>{<b></b>/* c */}</p>', []],
		['<p>{a && (/* c */ <b></b>)}</p>', ['/* c */']],
		['<p>{a && (<b>{/* c */}</b>)}</p>', ['/* c */']],
		['<p>{a && (<b a={/* d */ 1}></b>)}</p>', []],
	])('%j', (source, comments) => {
		const { nodeList } = parser.parse(source);
		const found = nodeList.filter(node => node.type === 'comment');
		expect(found.map(node => node.raw)).toStrictEqual(comments);
		expect(found.map(node => node.type === 'comment' && node.isBogus)).toStrictEqual(comments.map(() => false));
		expect(found.map(node => source.slice(node.offset, node.offset + node.raw.length))).toStrictEqual(comments);
	});

	test('are of no element and of no block, so that the text goes on past them', () => {
		const { nodeList } = parser.parse('<p>a{/* c */}b</p>');
		const comment = nodeList.find(node => node.type === 'comment');
		expect(comment?.parentNodeUuid).toBeNull();
	});
});

test.each([
	['<p>{a && <b />}</p>', false],
	['<p>{a ? <b /> : null}</p>', false],
	['<p>{a ? <b /> : c}</p>', undefined],
	['<p>{a}</p>', undefined],
])('tells of an expression that renders no element but those that are written in it: %s', (code, expected) => {
	const block = parser.parse(code).nodeList.find(node => node.type === 'psblock');
	expect(block?.type === 'psblock' && block.rendersUnknownElement).toBe(expected);
});

describe('an element that is given to code is in one that is not known', () => {
	test('one for each element', () => {
		expect(map('<p>{wrap(<a></a>, <b>c</b>)}</p>')).toStrictEqual([
			'[1:1]>[1:4](0,3)p: <p>',
			'[1:4]>[1:10](3,9)#ps:MustacheTag: {wrap(',
			'[1:10]>[1:10](9,9)#unknown(👻): ',
			'[1:10]>[1:13](9,12)a: <a>',
			'[1:13]>[1:17](12,16)a: </a>',
			'[1:19]>[1:19](18,18)#unknown(👻): ',
			'[1:19]>[1:22](18,21)b: <b>',
			'[1:22]>[1:23](21,22)#text: c',
			'[1:23]>[1:27](22,26)b: </b>',
			'[1:27]>[1:29](26,28)#ps:MustacheTag: )}',
			'[1:29]>[1:33](28,32)p: </p>',
		]);
	});

	/** The names from the outermost element to the innermost one */
	const path = (code: string, name: string) => {
		const { nodeList } = parser.parse(code);
		const names: string[] = [];
		let node = nodeList.find(({ nodeName }) => nodeName === name);
		while (node) {
			names.unshift(node.nodeName);
			const { parentNodeUuid, depth }: (typeof nodeList)[number] = node;
			const parent = nodeList.find(({ uuid }) => uuid === parentNodeUuid);
			expect(depth).toBe(parent ? parent.depth + 1 : 0);
			expect(parent && 'childNodes' in parent ? parent.childNodes : [node]).toContain(node);
			node = parent;
		}
		return names;
	};

	test.each([
		['<ul>{wrap(<b />)}</ul>', ['ul', '#ps:MustacheTag', '#unknown', 'b']],
		['{wrap(<b />)}', ['#ps:MustacheTag', '#unknown', 'b']],
		['<ul>{wrap(<><b /></>)}</ul>', ['ul', '#ps:MustacheTag', '#unknown', '#jsx-fragment', 'b']],
		[
			'<ul>{wrap(<i>{wrap(<b />)}</i>)}</ul>',
			['ul', '#ps:MustacheTag', '#unknown', 'i', '#ps:MustacheTag', '#unknown', 'b'],
		],
		// They are written side by side
		['<ul>{wrap(() => <i /><b />)}</ul>', ['ul', '#ps:MustacheTag', '#unknown', 'b']],
		['<ul>{items.map(item => <b />)}</ul>', ['ul', '#ps:MustacheTag', 'b']],
		['<ul>{[<b />, a].filter(Boolean)}</ul>', ['ul', '#ps:MustacheTag', 'b']],
		['<ul>{items.map(({ a = <b /> }) => <i>{a}</i>)}</ul>', ['ul', '#ps:MustacheTag', '#unknown', 'b']],
		[
			'<ul>{items.map(item => { const a = <b />; return <i>{a}</i>; })}</ul>',
			['ul', '#ps:MustacheTag', '#unknown', 'b'],
		],
		['<ul>{items.map(item => { const a = <i />; return <b>{a}</b>; })}</ul>', ['ul', '#ps:MustacheTag', 'b']],
		['<ul>{items.map(item => { const a = <b />; return a; })}</ul>', ['ul', '#ps:MustacheTag', 'b']],
	])('%s', (code, expected) => {
		expect(path(code, 'b')).toStrictEqual(expected);
	});

	test('its namespace is told as that of what is in a component', () => {
		const namespaceOf = (code: string, name: string) => {
			const node = parser.parse(code).nodeList.find(({ nodeName }) => nodeName === name);
			return node?.type === 'starttag' && node.namespace;
		};
		expect(namespaceOf('<svg>{wrap(<a />)}</svg>', 'a')).toBe('http://www.w3.org/2000/svg');
		expect(namespaceOf('<svg>{wrap(<a />)}</svg>', '#unknown')).toBe('http://www.w3.org/2000/svg');
		expect(namespaceOf('{wrap(<g />)}', 'g')).toBe('http://www.w3.org/2000/svg');
		expect(namespaceOf('<div>{wrap(<a />)}</div>', 'a')).toBe('http://www.w3.org/1999/xhtml');
	});

	test('a comment of the code is of no element, and one in an element is of that element', () => {
		const comments = (code: string) =>
			parser.parse(code).nodeList.flatMap(({ type, raw }) => (type === 'comment' ? [raw] : []));
		expect(comments('<p>{wrap(/* a */ <b />)}</p>')).toStrictEqual(['/* a */']);
		expect(comments('<p>{wrap(<b a={/* b */ 1} />)}</p>')).toStrictEqual([]);
	});
});

test.each([
	['{a.map(({ b = <i /> }) => <p>{b}</p>)}', 'each'],
	['{a.map(b => { const c = <i />; return <p>{c}</p>; })}', 'each'],
	['{a(({ b = <i /> }) => c.map(d => <p>{b}</p>))}', undefined],
	['{(() => { const b = <i />; return <p>{b}</p>; })()}', undefined],
])('whether an expression is a loop is told by what it renders: %s', (code, type) => {
	const [block] = parser.parse(code).nodeList;
	expect(block?.type === 'psblock' && block.blockBehavior?.type).toBe(type);
});
