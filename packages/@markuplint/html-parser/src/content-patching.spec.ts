import { describe, expect, test } from 'vitest';

import { parser } from './index.js';

const SHORT: Readonly<Record<string, string>> = {
	'http://www.w3.org/1999/xhtml': 'html',
	'http://www.w3.org/2000/svg': 'svg',
	'http://www.w3.org/1998/Math/MathML': 'mathml',
};

/** Every element of the source in tree order: its name and its namespace. */
function elements(code: string, documentMode: 'fragment' | 'document' = 'fragment'): string[] {
	return parser
		.parse(code, { documentMode })
		.nodeList.filter(node => node.type === 'starttag')
		.map(node => `${node.nodeName} ${SHORT[node.namespace] ?? node.namespace}`);
}

/** Every element of the source in tree order: its name, and how deep it is. */
function depths(code: string): string[] {
	return parser
		.parse(code, { documentMode: 'fragment' })
		.nodeList.filter(node => node.type === 'starttag')
		.map(node => `${node.nodeName} ${node.depth}`);
}

function parseErrorCodes(code: string): string[] {
	return (parser.parse(code, { documentMode: 'fragment' }).parseErrors ?? []).map(error => error.code);
}

/**
 * What the HTML Standard says of the content of a `template` that patches a range: it is parsed in the namespace
 * of the parent of the instruction, so the same markup in place and in the template is the same tree.
 *
 * @see https://html.spec.whatwg.org/multipage/scripting.html#the-template-element
 */
describe('the content of a template that patches into SVG or MathML', () => {
	test('an <?start?>…<?end?> range of an svg element', () => {
		expect(
			elements('<svg><?start name="x"?><?end?></svg><template for="x"><circle></circle></template>'),
		).toStrictEqual(['svg svg', 'template html', 'circle svg']);
	});

	test('a <?marker?> of an svg element', () => {
		expect(elements('<svg><?marker name="x"?></svg><template for="x"><circle></circle></template>')).toStrictEqual([
			'svg svg',
			'template html',
			'circle svg',
		]);
	});

	test('a <?marker?> of a math element', () => {
		expect(
			elements('<math><?marker name="x"?></math><template for="x"><mi></mi><mo></mo></template>'),
		).toStrictEqual(['math mathml', 'template html', 'mi mathml', 'mo mathml']);
	});

	test('the instruction that ends with > alone', () => {
		expect(
			elements('<svg><?start name="x"><?end></svg><template for="x"><circle></circle></template>'),
		).toStrictEqual(['svg svg', 'template html', 'circle svg']);
	});

	test('an element in the content is in the namespace, to any depth', () => {
		expect(
			elements('<svg><?marker name="x"?></svg><template for="x"><g><g><circle></circle></g></g></template>'),
		).toStrictEqual(['svg svg', 'template html', 'g svg', 'g svg', 'circle svg']);
	});

	test('the content is not patched into an html element', () => {
		expect(elements('<p><?marker name="x"?></p><template for="x"><circle></circle></template>')).toStrictEqual([
			'p html',
			'template html',
			'circle html',
		]);
	});

	test.each([
		[
			'the name of no instruction',
			'<svg><?marker name="other"?></svg><template for="x"><circle></circle></template>',
		],
		['an empty for', '<svg><?marker name=""?></svg><template for=""><circle></circle></template>'],
		['no for', '<svg><?marker name="x"?></svg><template><circle></circle></template>'],
		['no instruction', '<svg></svg><template for="x"><circle></circle></template>'],
		[
			'an instruction after the template',
			'<template for="x"><circle></circle></template><svg><?marker name="x"?></svg>',
		],
		[
			'a comment that looks like an instruction',
			'<svg><!--?marker name="x"?--></svg><template for="x"><circle></circle></template>',
		],
		['an xml instruction', '<svg><?xml name="x"?></svg><template for="x"><circle></circle></template>'],
		['an instruction with no name', '<svg><?marker?></svg><template for="x"><circle></circle></template>'],
		['a start that is never ended', '<svg><?start name="y"?></svg><template for="x"><circle></circle></template>'],
	])('%s: the content stays HTML', (_, code) => {
		const circle = elements(code).find(element => element.startsWith('circle'));
		expect(circle).toBe('circle html');
	});

	test('the second template of a name finds no instruction: the first took them', () => {
		expect(
			elements(
				'<svg><?marker name="x"?></svg><template for="x"><circle></circle></template><template for="x"><circle></circle></template>',
			),
		).toStrictEqual(['svg svg', 'template html', 'circle svg', 'template html', 'circle html']);
	});

	test('a range takes the instructions in it too', () => {
		expect(
			elements(
				'<svg><?start name="x"?><g><?marker name="y"?></g><?end?></svg><template for="x"><circle></circle></template><template for="y"><rect></rect></template>',
			),
		).toStrictEqual(['svg svg', 'g svg', 'template html', 'circle svg', 'template html', 'rect html']);
	});

	test('a start that nests another start ends at its own end', () => {
		expect(
			elements(
				'<svg><?start name="x"?><?start name="y"?><?end?><?end?><?start name="z"?></svg><template for="z"><circle></circle></template>',
			),
		).toStrictEqual(['svg svg', 'template html', 'circle svg']);
	});

	test('a start with no end ranges to the end of its parent', () => {
		expect(
			elements('<svg><?start name="x"?><g></g></svg><template for="x"><circle></circle></template>'),
		).toStrictEqual(['svg svg', 'g svg', 'template html', 'circle svg']);
	});

	test.each([
		['an annotation-xml', '<math><annotation-xml><?marker name="x"?></annotation-xml></math>'],
		['an mi (a MathML text integration point)', '<math><mi><?marker name="x"?></mi></math>'],
		['an mtext', '<math><mtext><?marker name="x"?></mtext></math>'],
		[
			'a foreignObject (an HTML integration point)',
			'<svg><foreignObject><?marker name="x"?></foreignObject></svg>',
		],
		['a desc', '<svg><desc><?marker name="x"?></desc></svg>'],
		[
			'an annotation-xml of an HTML encoding',
			'<math><annotation-xml encoding="text/html"><?marker name="x"?></annotation-xml></math>',
		],
	])('the target is %s: the content is not patched into it and stays HTML', (_, target) => {
		const circle = elements(`${target}<template for="x"><circle></circle></template>`).find(element =>
			element.startsWith('circle'),
		);
		expect(circle).toBe('circle html');
	});

	test('a template that is in the content of another template that patches (nested patching) is not patched', () => {
		expect(
			elements(
				'<svg><?marker name="x"?><?marker name="y"?></svg><template for="x"><template for="y"><circle></circle></template></template>',
			).filter(element => element.startsWith('circle')),
		).toStrictEqual(['circle svg']);
	});

	test.each([
		[
			'an instruction in an element of the content',
			'<svg><?marker name="a"?></svg><template for="a"><g><?marker name="b"?></g></template><template for="b"><circle></circle></template>',
			['svg svg', 'template html', 'g svg', 'template html', 'circle svg'],
		],
		[
			'an instruction directly in the content',
			'<svg><?marker name="a"?></svg><template for="a"><?marker name="b"?></template><template for="b"><circle></circle></template>',
			['svg svg', 'template html', 'template html', 'circle svg'],
		],
		[
			'an instruction in the content that patches into HTML',
			'<p><?marker name="a"?></p><template for="a"><?marker name="b"?></template><template for="b"><circle></circle></template>',
			['p html', 'template html', 'template html', 'circle html'],
		],
		[
			'an instruction in the content of a template that patches nothing is not found',
			'<template><?marker name="b"?></template><template for="b"><circle></circle></template>',
			['template html', 'template html', 'circle html'],
		],
	])('the content is in the tree where the markers are: %s', (_, code, expected) => {
		expect(elements(code)).toStrictEqual(expected);
	});

	test('an instruction in the content that a range takes is taken with it', () => {
		expect(
			elements(
				'<svg><?start name="a"?><?marker name="m"?><?end?></svg>' +
					'<template for="m"><g><?marker name="b"?></g></template>' +
					'<template for="a"><rect></rect></template>' +
					'<template for="b"><circle></circle></template>',
			),
		).toStrictEqual([
			'svg svg',
			'template html',
			'g svg',
			'template html',
			'rect svg',
			'template html',
			'circle html',
		]);
	});

	test.each([
		['<template><math><mi>x</mi></math></template>', ['template html', 'math mathml', 'mi mathml']],
		[
			'<template><svg><foreignObject><p></p></foreignObject></svg></template>',
			['template html', 'svg svg', 'foreignObject svg', 'p html'],
		],
	])('a template that patches nothing has the namespaces of the markup in place: %s', (code, expected) => {
		expect(elements(code)).toStrictEqual(expected);
	});

	// @see https://html.spec.whatwg.org/multipage/scripting.html#the-template-element
	test('the markers are looked for in the parent of the template: one outside of it is not found', () => {
		expect(
			elements('<svg><?marker name="x"?></svg><div><template for="x"><circle></circle></template></div>'),
		).toStrictEqual(['svg svg', 'div html', 'template html', 'circle html']);
	});

	test('a template in body finds a marker in head (the markers are looked for in html)', () => {
		const circles = elements(
			'<!DOCTYPE html><head><?marker name="x"?></head><body><svg><?marker name="x"?></svg>' +
				'<template for="x"><circle></circle></template><template for="x"><circle></circle></template></body>',
			'document',
		).filter(element => element.startsWith('circle'));
		expect(circles).toStrictEqual(['circle html', 'circle svg']);
	});

	test.each([
		['the document', 'document'],
		['the fragment', 'fragment'],
	] as const)('%s is read the same', (_, mode) => {
		expect(
			elements('<svg><?marker name="x"?></svg><template for="x"><circle></circle></template>', mode).filter(
				element => element.startsWith('circle'),
			),
		).toStrictEqual(['circle svg']);
	});

	test('a template with `is` is patched as any other (a customized built-in is defined in a script, which is not run)', () => {
		expect(
			elements('<svg><?marker name="x"?></svg><template for="x" is="x-a"><circle></circle></template>'),
		).toStrictEqual(['svg svg', 'template html', 'circle svg']);
	});

	test('a template inside an svg element is the element of SVG, and so is its content', () => {
		expect(elements('<svg><template><circle></circle></template></svg>')).toStrictEqual([
			'svg svg',
			'template svg',
			'circle svg',
		]);
	});

	test('an element that is left open at the end of the content does not take what follows the template', () => {
		const code = '<svg><?marker name="x"?></svg><template for="x"><g></template><circle></circle>';
		expect(elements(code)).toStrictEqual(['svg svg', 'template html', 'g svg', 'circle html']);
		expect(parseErrorCodes(code)).toContain('closing-of-element-with-open-child-elements');
	});

	test('the elements of the content are in the template, in the order of the source', () => {
		expect(
			depths('<svg><?marker name="x"?></svg><template for="x"><g><circle></circle></g><rect/></template><p></p>'),
		).toStrictEqual(['svg 0', 'template 0', 'g 1', 'circle 2', 'rect 1', 'p 0']);
	});

	// @see https://html.spec.whatwg.org/multipage/parsing.html#tag-open-state
	test.each([
		['a processing instruction', '<?start name="x"?>', []],
		['a processing instruction that ends with `>` alone', '<?marker name="x">', []],
		['a processing instruction of any target', '<?php echo 1 ?>', []],
		['an XML declaration', '<?xml version="1.0"?>', ['unexpected-question-mark-instead-of-tag-name']],
		['a `<?` with no target', '<? x>', ['unexpected-question-mark-instead-of-tag-name']],
		['an instruction that is not closed', '<?start name="x"', ['unexpected-question-mark-instead-of-tag-name']],
	])('the parse errors of %s', (_, code, expected) => {
		expect(parseErrorCodes(code)).toStrictEqual(expected);
	});

	test('the content after the template is HTML again', () => {
		expect(
			elements('<svg><?marker name="x"?></svg><template for="x"><circle></circle></template><p></p><svg></svg>'),
		).toStrictEqual(['svg svg', 'template html', 'circle svg', 'p html', 'svg svg']);
	});

	test('a template that the end of the source leaves open', () => {
		expect(elements('<svg><?marker name="x"?></svg><template for="x"><g><circle></circle>')).toStrictEqual([
			'svg svg',
			'template html',
			'g svg',
			'circle svg',
		]);
	});

	describe('the same tree as the markup written in place', () => {
		test.each([
			'<circle r="1"></circle>',
			'<circle r="1"/><rect></rect>',
			'<g><circle/><title>t</title></g>',
			'<text>a<tspan>b</tspan>c</text>',
			'<foreignObject><p>x</p><div></div></foreignObject>',
			'<foreignObject><table><tr><td></td></tr></table></foreignObject>',
			'<desc><div>x</div></desc>',
			'<template><circle></circle></template>',
			'<style>a <g></g> b</style>',
			'<script>a <g></g> b</script>',
			'<a><circle></circle></a>',
			'<clippath><path></path></clippath>',
			'<foreignobject><div></div></foreignobject>',
		])('%s', markup => {
			const inPlace = elements(`<svg>${markup}</svg>`).slice(1);
			expect(elements(`<svg><?marker name="x"?></svg><template for="x">${markup}</template>`)).toStrictEqual([
				'svg svg',
				'template html',
				...inPlace,
			]);
		});

		test.each([
			'<mi>x</mi><mo>+</mo><mn>1</mn>',
			'<mrow><mi>x</mi></mrow>',
			'<mi><span>x</span></mi>',
			'<mtext><div></div></mtext>',
			'<annotation-xml encoding="text/html"><div></div></annotation-xml>',
			'<semantics><annotation-xml><svg><rect></rect></svg></annotation-xml></semantics>',
		])('%s (MathML)', markup => {
			const inPlace = elements(`<math>${markup}</math>`).slice(1);
			expect(elements(`<math><?marker name="x"?></math><template for="x">${markup}</template>`)).toStrictEqual([
				'math mathml',
				'template html',
				...inPlace,
			]);
		});
	});

	describe('a tag that breaks out of foreign content is ignored: the template stands for the element that it patches', () => {
		test.each([
			['a start tag directly in the content', '<div></div><circle></circle>', ['circle svg']],
			[
				'a start tag in an element of the content',
				'<g><div>x</div><circle></circle></g>',
				['g svg', 'circle svg'],
			],
			['</p>', '<g><p>x</p></g>', ['g svg']],
			['</br>', '<g></br></g>', ['g svg']],
			['a font with a size', '<g><font size="1"></font><circle></circle></g>', ['g svg', 'circle svg']],
		])('%s (SVG)', (_, markup, expected) => {
			expect(elements(`<svg><?marker name="x"?></svg><template for="x">${markup}</template>`)).toStrictEqual([
				'svg svg',
				'template html',
				...expected,
			]);
		});

		test('MathML', () => {
			expect(
				elements(
					'<math><?marker name="x"?></math><template for="x"><mrow><div>x</div><mi></mi></mrow></template>',
				),
			).toStrictEqual(['math mathml', 'template html', 'mrow mathml', 'mi mathml']);
		});

		test('in the content of a template that patches nothing, which is HTML, a start tag is read as it is', () => {
			expect(elements('<template><g><div>x</div></g></template>')).toStrictEqual([
				'template html',
				'g html',
				'div html',
			]);
		});
	});

	test('a CDATA section in the content is not a parse error: it is foreign content', () => {
		const inSvg = parseErrorCodes('<svg><![CDATA[x]]></svg>');
		const inTemplate = parseErrorCodes('<svg><?marker name="x"?></svg><template for="x"><![CDATA[x]]></template>');
		expect(inSvg).not.toContain('cdata-in-html-content');
		expect(inTemplate).not.toContain('cdata-in-html-content');
	});

	test('a CDATA section in the content of a template that patches HTML is a parse error', () => {
		expect(parseErrorCodes('<p><?marker name="x"?></p><template for="x"><![CDATA[x]]></template>')).toContain(
			'cdata-in-html-content',
		);
	});

	test('the `template` tells the namespace of its content, and no other element does', () => {
		const contentNamespaces = (code: string) =>
			parser
				.parse(code, { documentMode: 'fragment' })
				.nodeList.filter(node => node.type === 'starttag')
				.map(node => [node.nodeName, node.contentNamespace]);
		expect(contentNamespaces('<svg><?marker name="x"?></svg><template for="x"><g></g></template>')).toStrictEqual([
			['svg', undefined],
			['template', 'http://www.w3.org/2000/svg'],
			['g', undefined],
		]);
		expect(contentNamespaces('<math><?marker name="x"?></math><template for="x"></template>')).toStrictEqual([
			['math', undefined],
			['template', 'http://www.w3.org/1998/Math/MathML'],
		]);
		expect(contentNamespaces('<p><?marker name="x"?></p><template for="x"></template>')).toStrictEqual([
			['p', undefined],
			['template', undefined],
		]);
	});

	test('the position of an element in the content is its position in the source', () => {
		const code = '<svg><?marker name="x"?></svg>\n<template for="x">\n  <circle r="-1"></circle></template>';
		const circle = parser
			.parse(code, { documentMode: 'fragment' })
			.nodeList.find(node => node.type === 'starttag' && node.nodeName === 'circle');
		expect(circle).toMatchObject({ raw: '<circle r="-1">', line: 3, col: 3, offset: code.indexOf('<circle') });
	});
});
