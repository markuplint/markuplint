/**
 * The syntax trees that postcss-selector-parser builds of the texts below, for the port of it that the Rust engine has.
 *
 * `crates/markuplint-selector/src/syntax.rs` is a port of the parser that this package reads a selector with. The trees
 * are written to `syntax/expected.ndjson` beside it, which the tests of the port read as well: both have to give the
 * same. When an update of postcss-selector-parser changes a tree or a message, this spec fails. Write the file again with
 * `npx vitest run packages/@markuplint/selector/src/selector-syntax-port.spec.ts -u`, and bring the port to the new
 * version until its tests pass (`cargo test -p markuplint-selector syntax`).
 *
 * @module
 */
import path from 'node:path';

import parser from 'postcss-selector-parser';
import { expect, test } from 'vitest';

const EXPECTED = path.resolve(import.meta.dirname, '../../../../crates/markuplint-selector/src/syntax/expected.ndjson');

const texts = {
	notOfTheSpecification: [
		'h1,,h2',
		'h1,',
		',',
		'',
		' ',
		'div*',
		'*div',
		'a/deep/b',
		'a >>> b',
		'a > > b',
		'> a',
		'a >',
		'a||b',
		'&.b',
		'a&',
		'(x)',
		'a(x)',
		'"s"',
		'1a',
		'.1a',
		'#1a',
		'a%b',
		'$a',
		'#{$a}',
		'::before',
		':before',
		':not',
		':not()',
		':not(a,)',
	],
	whiteSpaceAndComments: [
		'a  b',
		'a\n>\tb',
		' a , b ',
		'a /*c*/ b',
		'a/*c*/b',
		'a/*c*/,b',
		'a /*c*/,b',
		'/*c*/ a',
		':is( a , b )',
		':is(/*c*/a)',
		':is(a/*c*/)',
	],
	escapes: [
		String.raw`\31 a`,
		String.raw`\000031b`,
		String.raw`.\31 23`,
		String.raw`#a\.b`,
		String.raw`\0 `,
		String.raw`\d800 `,
		String.raw`\110000 `,
		String.raw`\\`,
		'a\\\nb',
		String.raw`\é`,
		String.raw`[a="\31 "]`,
		String.raw`[\61 =b]`,
		String.raw`:n\6ft(a)`,
		String.raw`\73 vg|a`,
	],
	attributes: [
		'[a]',
		'[ a ]',
		'[a=b]',
		'[a = b]',
		'[a="b"]',
		"[a='b']",
		'[a="b" i]',
		'[a="b"i]',
		'[a=b i]',
		'[a=b I]',
		'[a=b s]',
		'[a==b]',
		'[a~=b]',
		'[a|=b]',
		'[a^=b]',
		'[a$=b]',
		'[a*=b]',
		'[a!=b]',
		'[svg|a]',
		'[*|a]',
		'[|a]',
		'[svg|a|=b]',
		'[a/*c*/=/*d*/b/*e*/]',
		'[a=""]',
		'[a="]"]',
		'[a=b c]',
		'[data-a.b]',
		'[a:b]',
	],
	namespaces: ['svg|a', '*|a', '|a', 'svg|*', '*|*', '|*', 'a|b|c'],
	pseudoClasses: [
		':NOT(a)',
		':not(a, b)',
		':is(a > b)',
		':has(> a)',
		':role(button|1.2)',
		':aria(has no name)',
		':model(flow)',
		':nth-child(2n + 1)',
		':display-size(>= 2)',
		':is(:is(a))',
		':a::b',
		':heading(1, 2)',
	],
	rejected: [
		'a)',
		':not(',
		':not(a',
		'(',
		'[a',
		'[',
		'[]',
		'[=b]',
		'[a=]',
		'[a="b]',
		'.',
		'#',
		'. a',
		'#.a',
		':',
		'::',
		'a:',
		': a',
		'a:(b)',
		'"a',
		"'",
		'a/*c',
		'/',
		'a;b',
		'a{b}',
		'@a',
		'[a]b"',
		'!',
		'^',
		'=',
		']',
		'a|',
		'|',
		'a| b',
		'[a|]',
		'[a"b"]',
	],
};

test('the trees of the selectors that the port of the Rust engine is compared with', async () => {
	const lines = Object.values(texts)
		.flat()
		.map(selector => JSON.stringify({ selector, tree: read(selector) }));

	await expect(`${lines.join('\n')}\n`).toMatchFileSnapshot(EXPECTED);
});

/** The tree as a text: the nodes of a selector are separated by `;`, and the selectors by `,`. */
function read(selector: string) {
	try {
		return describe(parser().astSync(selector));
	} catch (error) {
		// The parser throws an `Error` for a text that it rejects. A `TypeError` is a defect of the parser.
		return error instanceof TypeError ? 'DEFECT' : `rejected: ${(error as Error).message}`;
	}
}

function describe({ nodes }: { readonly nodes: readonly parser.Selector[] }): string {
	return nodes.map(selector => selector.nodes.map(node => describeNode(node)).join('; ')).join(' , ');
}

/** What a node is: its type, its `toString()` and its properties. */
function describeNode(node: parser.Node): string {
	switch (node.type) {
		case 'attribute': {
			return [
				`attribute \`${node}\` name=${node.attribute}`,
				...describeNamespace(node.namespace),
				...(node.operator === undefined ? [] : [`operator=${node.operator}`]),
				...(node.value === undefined ? [] : [`value=${node.value}`]),
				...(node.insensitive ? ['insensitive'] : []),
			].join(' ');
		}
		case 'pseudo': {
			const contents = node.nodes.length > 0 ? ` (${describe(node)})` : '';
			return `pseudo \`${node}\` value=${node.value}${contents}`;
		}
		case 'tag':
		case 'universal': {
			// The declarations of the package leave the namespace of `Universal` out
			const { namespace } = node as parser.Tag;
			return [`${node.type} \`${node}\``, ...describeNamespace(namespace), `value=${node.value}`].join(' ');
		}
		default: {
			return `${node.type} \`${node}\` value=${node.value}`;
		}
	}
}

/** The namespace of `|a` is `true`: a prefix that is written, and empty. */
function describeNamespace(namespace: string | true | undefined) {
	return namespace === undefined ? [] : [`namespace=${namespace === true ? '' : namespace}`];
}
