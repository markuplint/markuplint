import { test, expect } from 'vitest';

import { isStartsHeadTagOrBodyTag, optimizeStartsHeadTagOrBodyTagSetup } from './optimize-starts-head-or-body.js';
import { HtmlParser } from './parser.js';

test('isStartsHeadTagOrBodyTag', () => {
	expect(isStartsHeadTagOrBodyTag('<head>')).toBeTruthy();
	expect(isStartsHeadTagOrBodyTag(' <head>')).toBeTruthy();
	expect(isStartsHeadTagOrBodyTag('<body>')).toBeTruthy();
	expect(isStartsHeadTagOrBodyTag(' <body>')).toBeTruthy();
	expect(isStartsHeadTagOrBodyTag('<html>')).toBeFalsy();
	expect(isStartsHeadTagOrBodyTag('<!doctype>')).toBeFalsy();
});

test.each(['<body/>', '<head/>', '<body/class="a">', '<body\r\n>'])(
	'isStartsHeadTagOrBodyTag: a name ends as a tag name of HTML does: %j',
	code => {
		expect(isStartsHeadTagOrBodyTag(code)).toBe(true);
	},
);

test('optimizeStartsHeadTagOrBodyTagSetup', () => {
	expect(
		optimizeStartsHeadTagOrBodyTagSetup(
			'<head attr></Head></head><body>body</head>head<body></BODY attr><headline />',
		),
	).toStrictEqual({
		heads: ['head', 'Head', 'head', 'head'],
		bodies: ['body', 'body', 'BODY'],
		code: '<x-�h attr></x-�h></x-�h><x-�b>body</x-�h>head<x-�b></x-�b attr><headline />',
	});
});

/** Each token of a document (a node, an attribute and its parts, a parse error) with what the source has in its place */
function tokensOf(code: string) {
	const parser = new HtmlParser({ ignoreTags: [{ type: 'block', start: '<%', end: '%>' }] });
	const { nodeList, parseErrors = [] } = parser.parse(code);
	const nodes = nodeList.flatMap(node => [
		node,
		...(node.type === 'starttag' ? node.attributes : []).flatMap(attr =>
			attr.type === 'attr' ? [attr, attr.name, attr.value] : [attr],
		),
	]);
	return {
		names: nodeList.map(node => node.nodeName),
		strings: JSON.stringify([nodeList, parseErrors], (key, value) => (key === 'parentNode' ? null : value)),
		raws: nodes.map(({ raw }) => raw),
		sources: nodes.map(({ raw, offset }) => code.slice(offset, offset + raw.length)),
	};
}

test.each([
	['an end tag that nothing opens', '<head></body><form>'],
	['a tag in `select`', '<body><select> <body>'],
	['a comment', '<BODY><!-- <body > --></BODY>'],
	['the values of attributes', '<body title="<head >" data-a=<body >a</body>'],
	['a text', '<body><textarea>a &amp; <Body > b</textarea></body>'],
	['the content of `style`', '<head><style><head ></style></HEAD>'],
	['a tag that is not closed', '<body>a <body b'],
	['a block of a template language', '<body><% "<Body >" %><p id="<% <head > %>"></p></body>'],
	['a parse error', '<body><p a a="<body >"></p></body>'],
	['a parse error of a tag', '<body><head/></body>'],
	['the name of an attribute', '<body><p <body ></p></body>'],
	['a slash after the name', '<body/><p></p></body>'],
	['a line break of Windows after the name', '<body\r\n class="a"><head\r\n></head\r\n></body\r\n>'],
])('the code that starts with `<head>` or `<body>` has the raw of the source: %s', (_, code) => {
	const { raws, sources, strings } = tokensOf(code);
	expect(raws).toStrictEqual(sources);
	expect(strings).not.toContain('\uFFFD');
});

// A name with the characters of a placeholder, which nothing but a mistake of an encoding brings
test.each(['h', 'b'])('the characters of a placeholder that the source has are left as they are: %s', kind => {
	const name = `x-\uFFFD${kind}`;
	const code = `<body title="${name}"><${name}>${name}<head></head></${name}></body>`;
	const { names, raws, sources } = tokensOf(code);
	expect(raws).toStrictEqual(sources);
	expect(names).toStrictEqual(['body', name, '#text', 'head', 'head', name, 'body']);
});

test.each([
	['<body><p></p></body>', ['html', 'html', undefined, undefined]],
	['<head\r\n></head>', ['html', undefined]],
	['<body/>a', ['html', undefined]],
	['<body><x-\uFFFDa></x-\uFFFDa></body>', ['html', 'web-component', undefined, undefined]],
])('`<head>` and `<body>` are elements of HTML: %s', (code, elementTypes) => {
	const { nodeList } = new HtmlParser().parse(code);
	expect(nodeList.map(node => (node.type === 'starttag' ? node.elementType : undefined))).toStrictEqual(elementTypes);
});

test('the elements that the source omits before the tag keep their names', () => {
	const { nodeList } = new HtmlParser().parse('<body></body>', { documentMode: 'document' });
	expect(nodeList.map(node => `${node.nodeName} ${node.raw}`)).toStrictEqual([
		'html ',
		'head ',
		'body ',
		'body <body>',
		'body </body>',
	]);
});

test('the names of the tags are as they are written', () => {
	expect(tokensOf('<BODY><!-- <body > --><p></p></Body>').names).toStrictEqual([
		'BODY',
		'#comment',
		'p',
		'p',
		'Body',
	]);
});
