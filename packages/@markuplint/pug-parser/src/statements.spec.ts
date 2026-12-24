import type { MLASTDocument, MLASTNodeTreeItem } from '@markuplint/ml-ast';

import { describe, expect, test } from 'vitest';

import { parser } from './index.js';

/** The tree of a document in one line. `*` is a block that renders nothing, `!` an element that a branch cuts. */
function treeOf(doc: MLASTDocument): string {
	const write = (nodes: readonly MLASTNodeTreeItem[]): string =>
		nodes
			.filter(node => node.type !== 'endtag')
			.map(node => {
				const children =
					'childNodes' in node && node.childNodes.length > 0 ? `(${write(node.childNodes)})` : '';
				switch (node.type) {
					case 'text': {
						return JSON.stringify(node.raw.trim());
					}
					case 'starttag': {
						return `${node.nodeName}${node.isCutByBranch ? '!' : ''}${children}`;
					}
					case 'psblock': {
						const name = node.blockBehavior?.type ?? node.nodeName.replace('#ps:', '');
						return `{${name}${node.rendersNothing ? '*' : ''}}${children}`;
					}
					default: {
						return node.type;
					}
				}
			})
			.join(' ');
	return write(doc.nodeList.filter(node => !node.parentNodeUuid));
}

/** The content of each branch, by the statement */
function branchesOf(doc: MLASTDocument) {
	return (doc.flatStatements ?? []).map(({ branches }) =>
		branches.map(({ type, startOffset, endOffset }) => `${type} ${doc.raw.slice(startOffset, endOffset).trim()}`),
	);
}

describe('a statement that an element goes over the branches of', () => {
	test.each([
		[
			'the start tag in each branch',
			'if a\n  | <div class="a">\nelse\n  | <div>\np b\n| </div>\np c',
			'{Conditional*} div! {Conditional*} div(p("b")) p("c")',
			[['if | <div class="a">', 'if:else | <div>']],
		],
		[
			'the end tag in each branch',
			'| <div>\np a\nif b\n  | </div>\nelse\n  | </div>\n  hr\np c',
			'div(p("a") {Conditional*} {Conditional*}) hr p("c")',
			[['if | </div>', 'if:else | </div>\n  hr']],
		],
		[
			'more in a branch than the tag',
			'div\n  if a\n    p b\n    | <ul>\n  else\n    | <ul>\n  li c\n  | </ul>',
			'div({Conditional*} p("b") ul! {Conditional*} ul(li("c")))',
			[['if p b\n    | <ul>', 'if:else | <ul>']],
		],
		[
			'`case`',
			'case a\n  when 1\n    | <b>\n  default\n    | <b>\ni c\n| </b>',
			'{Case*} {When*} b! {When*} b(i("c"))',
			[['switch:case | <b>', 'switch:default | <b>']],
		],
		[
			'a loop and its `else`',
			'each a in b\n  | <b>\nelse\n  | <b>\ni c\n| </b>',
			'{Each*} b! {EachElse*} b(i("c"))',
			[['each | <b>', 'each:empty | <b>']],
		],
		[
			'a statement in a branch of another',
			'if a\n  if b\n    | <b>\n  else\n    | <b>\nelse\n  | <b>\ni c\n| </b>',
			'{Conditional*} {Conditional*} b! {Conditional*} b! {Conditional*} b(i("c"))',
			[
				['if if b\n    | <b>\n  else\n    | <b>', 'if:else | <b>'],
				['if | <b>', 'if:else | <b>'],
			],
		],
		[
			'two statements of one condition',
			'if a\n  | <div>\np b\nif a\n  | </div>\np c',
			'{Conditional*} div(p("b") {Conditional*}) p("c")',
			[['if | <div>'], ['if | </div>']],
		],
	])('%s', (_, code, tree, branches) => {
		const doc = parser.parse(code);
		expect(treeOf(doc)).toBe(tree);
		expect(branchesOf(doc)).toStrictEqual(branches);
	});
});

test.each([
	['tags of Pug', 'ul\n  if a\n    li b\n  else\n    li c', 'ul({if}(li("b")) {if:else}(li("c")))'],
	['tags of HTML', 'if a\n  | <b>c</b>\nelse\n  | <b>d</b>', '{if}(b("c")) {if:else}(b("d"))'],
	[
		'in an element over several nodes',
		'<ul>\nif a\n  li b\nelse\n  li c\n</ul>',
		'ul({if}(li("b")) {if:else}(li("c")))',
	],
	['an element that is not closed', 'if a\n  | <b>c\nelse\n  | <b>d\np e', '{if}(b("c")) {if:else}(b("d")) p("e")'],
])('the blocks have their content when each element ends in the branch that it starts in: %s', (_, code, tree) => {
	const doc = parser.parse(code);
	expect(treeOf(doc)).toBe(tree);
	expect(doc.flatStatements).toBeUndefined();
});
