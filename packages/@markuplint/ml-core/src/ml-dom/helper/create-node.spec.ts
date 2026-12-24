import { parser } from '@markuplint/html-parser';
import { ARIA_RECOMMENDED_VERSION } from '@markuplint/ml-spec';
import { describe, test, expect } from 'vitest';

import { Document, convertRuleset } from '../../index.js';
import { dummySchemas } from '../../test/index.js';

import { createNode } from './create-node.js';

describe('create Node', () => {
	test('Element', () => {
		const sourceCode = '<div>text</div>';
		const ast = parser.parse(sourceCode);
		const astNode = ast.nodeList[0];
		const ruleset = convertRuleset({});
		const document = new Document(ast, ruleset, dummySchemas(), { ariaVersion: ARIA_RECOMMENDED_VERSION });
		const node = createNode(astNode!, document);
		expect(node.raw).toBe('<div>');
	});

	test('Invalid node (orphaned end tag) has isBogus', () => {
		const sourceCode = '<div></p></div>';
		const ast = parser.parse(sourceCode);
		const ruleset = convertRuleset({});
		const document = new Document(ast, ruleset, dummySchemas(), { ariaVersion: ARIA_RECOMMENDED_VERSION });
		const invalidNode = document.nodeList.find(n => n.raw === '</p>');
		expect(invalidNode).toBeDefined();
		expect((invalidNode as any).isBogus).toBe(true);
	});

	test.each([
		['<div><td class="a">x</td></div>', '<td class="a">', 'starttag', false],
		['<div></b></div>', '</b>', 'endtag', false],
		['<p>a</p><!doctype html>', '<!doctype html>', 'doctype', false],
		['<p>a<b class="c', '<b class="c', 'starttag', true],
		['<div>a</div', '</div', 'endtag', true],
	])('what the parser ignores is a bogus text: %s', (sourceCode, raw, kind, isUnclosed) => {
		const document = new Document(parser.parse(sourceCode), convertRuleset({}), dummySchemas(), {
			ariaVersion: ARIA_RECOMMENDED_VERSION,
		});
		const node = document.nodeList.find(n => n.raw === raw);
		expect(node).toMatchObject({ nodeName: '#text', isBogus: true, bogusKind: kind, isUnclosedTag: isUnclosed });
		// It is no element, which a selector would find
		expect(document.querySelectorAll('td, b, x-invalid')).toHaveLength(0);
	});

	test('a text that is not bogus has no kind', () => {
		const document = new Document(parser.parse('<div>a</div>'), convertRuleset({}), dummySchemas(), {
			ariaVersion: ARIA_RECOMMENDED_VERSION,
		});
		expect(document.nodeList.find(n => n.raw === 'a')).toMatchObject({
			isBogus: false,
			bogusKind: null,
			isUnclosedTag: false,
		});
	});

	test('Normal text node has isBogus false', () => {
		const sourceCode = '<div>hello</div>';
		const ast = parser.parse(sourceCode);
		const ruleset = convertRuleset({});
		const document = new Document(ast, ruleset, dummySchemas(), { ariaVersion: ARIA_RECOMMENDED_VERSION });
		const textNode = document.nodeList.find(n => n.raw === 'hello');
		expect(textNode).toBeDefined();
		expect((textNode as any).isBogus).toBe(false);
	});
});
