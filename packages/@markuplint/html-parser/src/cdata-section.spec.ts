import { parseFragment } from 'parse5';
import { describe, expect, test } from 'vitest';

import { parser } from './index.js';

const NAMES: Readonly<Record<string, string>> = {
	'http://www.w3.org/1999/xhtml': 'html',
	'http://www.w3.org/2000/svg': 'svg',
	'http://www.w3.org/1998/Math/MathML': 'mathml',
};

/** What is in the source but for the end tags, in its order, each with the element that it is in */
function contents(code: string) {
	const { nodeList } = parser.parse(code, { documentMode: 'fragment' });
	return nodeList
		.filter(node => node.type !== 'endtag')
		.map(node => {
			const name = node.type === 'starttag' ? `${NAMES[node.namespace]} ${node.raw}` : `${node.type} ${node.raw}`;
			const parent = nodeList.find(other => other.uuid === node.parentNodeUuid);
			return `${name} < ${parent?.nodeName ?? null}`;
		});
}

function parseErrorCodes(code: string) {
	return (parser.parse(code, { documentMode: 'fragment' }).parseErrors ?? []).map(error => error.code);
}

/**
 * > If there is an adjusted current node and its parser namespace is not the HTML namespace, then switch to the CDATA section state.
 *
 * @see https://html.spec.whatwg.org/multipage/parsing.html#markup-declaration-open-state
 */
describe('a CDATA section', () => {
	describe.each([
		['title', '<svg><title>', '</title></svg>'],
		['desc', '<svg><desc>', '</desc></svg>'],
		['foreignObject', '<svg><foreignObject>', '</foreignObject></svg>'],
		['mi', '<math><mi>', '</mi></math>'],
		['mo', '<math><mo>', '</mo></math>'],
		['mn', '<math><mn>', '</mn></math>'],
		['ms', '<math><ms>', '</ms></math>'],
		['mtext', '<math><mtext>', '</mtext></math>'],
		['annotation-xml', '<math><annotation-xml encoding="text/html">', '</annotation-xml></math>'],
		['text', '<svg><text>', '</text></svg>'],
	])('in %s, which is not in the HTML namespace,', (name, start, end) => {
		test('is a text', () => {
			const code = `${start}<![CDATA[x]]>${end}`;
			expect(contents(code).slice(2)).toStrictEqual([`text <![CDATA[x]]> < ${name}`]);
			expect(parseErrorCodes(code)).toStrictEqual([]);
		});

		test('has no tag and no comment in it', () => {
			const code = `${start}<![CDATA[<b>a</b><!-- c --></${name}>]]>${end}`;
			expect(contents(code).slice(2)).toStrictEqual([`text <![CDATA[<b>a</b><!-- c --></${name}>]]> < ${name}`]);
			expect(parseErrorCodes(code)).toStrictEqual([]);
		});
	});

	test('is one text with the characters around it and with the next section', () => {
		expect(contents('<svg><title>a<![CDATA[b]]>c<![CDATA[d]]></title></svg>').slice(2)).toStrictEqual([
			'text a<![CDATA[b]]>c<![CDATA[d]]> < title',
		]);
	});

	test('goes to the end of the source when it is not closed', () => {
		const code = '<svg><title><![CDATA[x</title></svg>';
		expect(contents(code).slice(2)).toStrictEqual(['text <![CDATA[x</title></svg> < title']);
		expect(parseErrorCodes(code)).toContain('eof-in-cdata');
		expect(parseErrorCodes(code)).not.toContain('cdata-in-html-content');
	});

	test.each([
		['<p><![CDATA[x]]></p>', 'p'],
		['<svg><foreignObject><div><![CDATA[x]]></div></foreignObject></svg>', 'div'],
		['<svg><title><span><![CDATA[x]]></span></title></svg>', 'span'],
		['<math><mi><b><![CDATA[x]]></b></mi></math>', 'b'],
	])('in an element of HTML is a comment, and a parse error: %s', (code, name) => {
		expect(contents(code).at(-1)).toBe(`comment <![CDATA[x]]> < ${name}`);
		expect(parseErrorCodes(code)).toStrictEqual(['cdata-in-html-content']);
	});

	test('at the top of the source is a comment, and a parse error', () => {
		for (const code of ['<![CDATA[x]]>', '<svg><title>a</title></svg><![CDATA[x]]>']) {
			expect(contents(code).at(-1)).toBe('comment <![CDATA[x]]> < null');
			expect(parseErrorCodes(code)).toStrictEqual(['cdata-in-html-content']);
		}
	});

	test('does not change how the markup after it is read: an element is one of HTML', () => {
		const code = '<svg><foreignObject><![CDATA[x]]><div>a</div><![CDATA[y]]><p>b</p></foreignObject><g></g></svg>';
		expect(contents(code)).toStrictEqual([
			'svg <svg> < null',
			'svg <foreignObject> < svg',
			'text <![CDATA[x]]> < foreignObject',
			'html <div> < foreignObject',
			'text a < div',
			'text <![CDATA[y]]> < foreignObject',
			'html <p> < foreignObject',
			'text b < p',
			'svg <g> < svg',
		]);
	});

	test.each(['<![cdata[x]]>', '<![CDATA x]]>', '<!-- x -->', '<!x>', '<!>'])(
		'is written as such: %s is a comment in the title of an SVG',
		declaration => {
			const nodes = contents(`<svg><title>${declaration}<b>a</b></title></svg>`);
			expect(nodes.slice(2)).toStrictEqual([`comment ${declaration} < title`, 'html <b> < title', 'text a < b']);
		},
	);

	test('in the title of an SVG that a template patches is a text', () => {
		const code = '<svg><?marker name="x"?></svg><template for="x"><title><![CDATA[x]]></title></template>';
		expect(contents(code).at(-1)).toBe('text <![CDATA[x]]> < title');
		expect(parseErrorCodes(code)).toStrictEqual([]);
	});
});

test('parse5 alone makes a comment of a section in an integration point: when it does not, `cdata-section.ts` is removed', () => {
	const [svg] = parseFragment('<svg><title><![CDATA[x]]></title></svg>').childNodes;
	expect(svg).toMatchObject({ childNodes: [{ nodeName: 'title', childNodes: [{ nodeName: '#comment' }] }] });
});

test.each([
	['<svg><title><![CDATA[]]></title></svg>', 'title'],
	['<svg><text><![CDATA[]]></text></svg>', 'text'],
	['<svg><title><b></b><![CDATA[]]></title></svg>', 'title'],
	['<svg><title><![CDATA[]]>', 'title'],
	['<svg><g/><![CDATA[]]>', 'svg'],
])('An empty section is in the element that it is written in: %s', (code, parentName) => {
	const { nodeList } = parser.parse(code);
	const section = nodeList.find(node => node.raw === '<![CDATA[]]>');
	const parent = nodeList.find(node => node.uuid === section?.parentNodeUuid);
	expect(section?.type).toBe('text');
	expect(parent?.nodeName).toBe(parentName);
	expect(section?.depth).toBe(parent!.depth + 1);
});
