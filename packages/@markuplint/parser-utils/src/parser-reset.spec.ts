import type { MLASTNodeTreeItem } from '@markuplint/ml-ast';

import { describe, expect, test } from 'vitest';

import { Parser } from './parser.js';

type State = { visited: number };

/**
 * Writes its state and the embedded parse errors while it parses, and fails when it is told to.
 */
class StatefulParser extends Parser<string, State> {
	shouldFail = false;

	constructor() {
		super({}, { visited: 0 });
	}

	tokenize() {
		return { ast: ['a'], isFragment: true };
	}

	nodeize(origin: string, parentNode: null, depth: number) {
		this.state.visited += 1;
		this.accumulateParseErrors([
			{
				code: 'eof-in-tag',
				startOffset: 0,
				startLine: 1,
				startCol: 1,
				endOffset: 1,
				endLine: 1,
				endCol: 2,
				raw: origin,
			},
		]);
		if (this.shouldFail) {
			throw new Error('failed');
		}
		return this.visitText({ ...this.sliceFragment(0, 1), depth, parentNode });
	}
}

describe('Parser#parse after a parse that threw', () => {
	test('starts from the state that a new parser starts from', () => {
		const parser = new StatefulParser();
		parser.shouldFail = true;
		expect(() => parser.parse('a')).toThrow('failed');
		expect(parser.state).toStrictEqual({ visited: 0 });
	});

	test('does not hand the embedded parse errors of the failed parse to the next one', () => {
		const parser = new StatefulParser();
		parser.shouldFail = true;
		expect(() => parser.parse('a')).toThrow('failed');
		parser.shouldFail = false;
		expect(parser.parse('a').parseErrors).toHaveLength(1);
	});

	test('does not keep the depth that the failed parse was given', () => {
		const parser = new StatefulParser();
		parser.shouldFail = true;
		expect(() => parser.parse('a', { depth: 4 })).toThrow('failed');
		parser.shouldFail = false;
		expect(parser.parse('a').nodeList.map(node => node.depth)).toStrictEqual([0]);
	});

	test('does not keep the previous node of a walk that threw', () => {
		const parser = new StatefulParser();
		const nodes = parser.parse('a').nodeList as readonly MLASTNodeTreeItem[];
		expect(() =>
			parser.walk(nodes, () => {
				throw new Error('failed');
			}),
		).toThrow('failed');

		parser.parse('a');
		const previous: (MLASTNodeTreeItem | null)[] = [];
		parser.walk(nodes, (_node, prev) => previous.push(prev));
		expect(previous).toStrictEqual([null]);
	});
});

describe('Parser#parse called from within a parse of the same instance', () => {
	test('is refused', () => {
		class Reentrant extends StatefulParser {
			override tokenize() {
				this.parse('a');
				return super.tokenize();
			}
		}
		expect(() => new Reentrant().parse('a')).toThrow('Parser#parse was called while the same instance is parsing');
	});

	test('does not stop the next parse of the instance', () => {
		const parser = new StatefulParser();
		parser.shouldFail = true;
		expect(() => parser.parse('a')).toThrow('failed');
		parser.shouldFail = false;
		expect(parser.parse('a').nodeList).toHaveLength(1);
	});
});
