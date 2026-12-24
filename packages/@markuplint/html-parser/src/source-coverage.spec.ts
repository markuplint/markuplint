import type { DefaultTreeAdapterMap } from 'parse5';

import { parseFragment } from 'parse5';
import { describe, expect, test } from 'vitest';

import { HtmlParser } from './parser.js';

/** Tags that the tree construction ignores, moves or closes by itself, the text around them and what is no markup */
const PIECES = [
	'<div>',
	'</div>',
	'<p>',
	'</p>',
	'<b>',
	'</b>',
	'<a>',
	'<table>',
	'</table>',
	'<tr>',
	'<td>',
	'</td>',
	'<li>',
	'<svg>',
	'</svg>',
	'<style></b>',
	'</style>',
	'<!doctype html>',
	'<body>',
	'</>',
	'<!--</p>-->',
	'x',
	' \n',
	'\r\n',
];

/** Every sequence of a number of the pieces */
function* sequences(length: number): Generator<string> {
	if (length === 0) {
		yield '';
		return;
	}
	for (const rest of sequences(length - 1)) {
		for (const piece of PIECES) {
			yield rest + piece;
		}
	}
}

type Parse5Node = DefaultTreeAdapterMap['node'];

function textOf(node: Parse5Node): string {
	if ('value' in node) {
		return node.value;
	}
	const children = 'content' in node ? node.content.childNodes : 'childNodes' in node ? node.childNodes : [];
	return children.map(child => textOf(child)).join('');
}

/** The order of the texts is the one of the source, but the tree has a text that is moved out of a table before the table */
const inOrder = (code: string, text: string) => (/<table>|<tr>/.test(code) ? [...text].toSorted().join('') : text);

/** What is wrong with the nodes of a code, if anything is */
function findFault(parser: HtmlParser, code: string, documentMode: 'fragment' | 'document'): string | null {
	const { nodeList } = parser.parse(code, { documentMode });
	const offsets = nodeList
		.filter(node => !(node.type === 'starttag' && node.isGhost))
		.toSorted((a, b) => a.offset - b.offset);
	let end = 0;
	for (const node of offsets) {
		if (node.raw === '') {
			return `${node.type} has nothing of the source`;
		}
		if (code.slice(node.offset, node.offset + node.raw.length) !== node.raw) {
			return `${node.type} ${node.raw} is not at ${node.offset}`;
		}
		if (node.offset < end) {
			return `${node.type} ${node.raw} has characters of the node before it`;
		}
		// The content of `style` is no node when it has an end tag
		if (node.offset > end && !code.slice(0, end).endsWith('<style>')) {
			return `${code.slice(end, node.offset)} is in no node`;
		}
		const lines = code.slice(0, node.offset).split('\n');
		if (node.line !== lines.length || node.col !== lines.at(-1)!.length + 1) {
			return `${node.type} ${node.raw} is not at ${node.line}:${node.col}`;
		}
		end = node.offset + node.raw.length;
	}
	if (end !== code.length) {
		return `${code.slice(end)} is in no node`;
	}
	return null;
}

/** The text of the nodes, and that of the tree of parse5 */
function textsOf(parser: HtmlParser, code: string) {
	const { nodeList } = parser.parse(code, { documentMode: 'fragment' });
	return {
		markuplint: inOrder(
			code,
			nodeList
				.map(node => (node.type === 'text' ? node.raw : ''))
				.join('')
				.replaceAll('\r\n', '\n'),
		),
		parse5: inOrder(code, textOf(parseFragment(code, { scriptingEnabled: false }))),
	};
}

describe('the nodes of a source of three pieces', () => {
	test.each(['fragment', 'document'] as const)(
		'have each character of it once, at its place, in a %s',
		documentMode => {
			const parser = new HtmlParser();
			const faults: string[] = [];
			for (const code of sequences(3)) {
				const fault = findFault(parser, code, documentMode);
				if (fault) {
					faults.push(`${JSON.stringify(code)}: ${fault}`);
				}
			}
			expect(faults.slice(0, 20)).toStrictEqual([]);
		},
	);

	test('have the text that the tree of parse5 has', () => {
		const parser = new HtmlParser();
		const different: string[] = [];
		for (const code of sequences(3)) {
			// The content of `style` is no node when it has an end tag
			if (code.includes('</style>')) {
				continue;
			}
			const { markuplint, parse5 } = textsOf(parser, code);
			if (markuplint !== parse5) {
				different.push(`${JSON.stringify(code)}: ${JSON.stringify(markuplint)}, ${JSON.stringify(parse5)}`);
			}
		}
		expect(different.slice(0, 20)).toStrictEqual([]);
	});
});
