import { describe, expect, test } from 'vitest';

import { HtmlParser } from './parser.js';

const nodesOf = (code: string) =>
	new HtmlParser()
		.parse(code, { ignoreFrontMatter: true })
		.nodeList.map(node => `${node.type} ${node.raw}@${node.offset}:${node.line}:${node.col}`);

const FRONT_MATTER = '---\na: b\n---\n';

describe('a front matter', () => {
	test.each([
		['a text', 'c<p>', ['text c@13:4:1', 'starttag <p>@14:4:2']],
		['a text on another line', '\n c', ['text \n c@13:4:1']],
		['a text with a character reference', '&amp;<p>', ['text &amp;@13:4:1', 'starttag <p>@18:4:6']],
		['an element', '<p>', ['starttag <p>@13:4:1']],
		['a comment', '<!-- c -->', ['comment <!-- c -->@13:4:1']],
		['an end tag that closes nothing', '</p>c', ['invalid </p>@13:4:1', 'text c@17:4:5']],
		['nothing', '', []],
	])('is one node, and %s after it is another', (_, code, nodes) => {
		expect(nodesOf(FRONT_MATTER + code)).toStrictEqual([`psblock ${FRONT_MATTER}@0:1:1`, ...nodes]);
	});

	test('has the white space alone that is before the first tag', () => {
		expect(nodesOf(`${FRONT_MATTER}\n\n<p>`)).toStrictEqual([
			`psblock ${FRONT_MATTER}\n\n@0:1:1`,
			'starttag <p>@15:6:1',
		]);
	});

	test('is before the elements that the text of a document is in', () => {
		expect(nodesOf(`${FRONT_MATTER}c<html>`)).toStrictEqual([
			`psblock ${FRONT_MATTER}@0:1:1`,
			'starttag @13:4:1',
			'starttag @13:4:1',
			'starttag @13:4:1',
			'text c@13:4:1',
			'invalid <html>@14:4:2',
		]);
	});

	test('has the line breaks of the source', () => {
		const frontMatter = '---\r\na: b\r\n---\r\n';
		expect(nodesOf(`${frontMatter}c\r\n<p>`)).toStrictEqual([
			`psblock ${frontMatter}@0:1:1`,
			'text c\r\n@16:4:1',
			'starttag <p>@19:5:1',
		]);
		expect(nodesOf(`${frontMatter}\r\n<p>`)).toStrictEqual([
			`psblock ${frontMatter}\r\n@0:1:1`,
			'starttag <p>@18:5:1',
		]);
	});

	test('has the BOM before it', () => {
		expect(nodesOf(`\uFEFF${FRONT_MATTER}c`)).toStrictEqual([
			`psblock \uFEFF${FRONT_MATTER}@0:1:1`,
			'text c@14:4:1',
		]);
	});
});
