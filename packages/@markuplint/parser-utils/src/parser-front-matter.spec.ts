import type { MLASTParentNode } from '@markuplint/ml-ast';

import { describe, expect, test } from 'vitest';

import { Parser } from './parser.js';

type Range = readonly [start: number, end?: number];

/** Gives the ranges of the source as texts. */
class TextParser extends Parser<Range> {
	readonly #ranges: readonly Range[];

	constructor(ranges: readonly Range[], leadingBom?: 'mask') {
		super({ leadingBom });
		this.#ranges = ranges;
	}

	tokenize() {
		return { ast: [...this.#ranges], isFragment: true };
	}

	nodeize(range: Range, parentNode: MLASTParentNode | null, depth: number) {
		return this.visitText({ ...this.sliceFragment(...range), depth, parentNode });
	}
}

function nodesOf(parser: TextParser, source: string) {
	return parser
		.parse(source, { ignoreFrontMatter: true })
		.nodeList.map(({ nodeName, raw, offset, line, col }) => [nodeName, raw, offset, line, col]);
}

const FRONT_MATTER = '---\nk: v\n---\n';

describe('a front matter', () => {
	test('renders nothing', () => {
		const { nodeList } = new TextParser([]).parse(FRONT_MATTER, { ignoreFrontMatter: true });
		expect(nodeList).toStrictEqual([expect.objectContaining({ nodeName: '#ps:front-matter', renderedText: [] })]);
	});

	test.each(['', '\n', '\n\t \n'])('has the white space after it: %j', space => {
		const source = `${FRONT_MATTER}${space}`;
		expect(nodesOf(new TextParser([[0]]), source)).toStrictEqual([['#ps:front-matter', source, 0, 1, 1]]);
	});

	test('is not in code that starts at an offset, which is not the head of a source', () => {
		const { nodeList } = new TextParser([[0]]).parse(`\n${FRONT_MATTER}`, {
			ignoreFrontMatter: true,
			offsetOffset: 5,
			offsetLine: 1,
			offsetColumn: 6,
		});
		expect(nodeList).toStrictEqual([
			expect.objectContaining({ nodeName: '#text', raw: `\n${FRONT_MATTER}`, offset: 5 }),
		]);
	});

	test.each(['a', '\n\ta\n', '\u3000', '\u00A0'])('does not have the text after it: %j', text => {
		expect(nodesOf(new TextParser([[0]]), `${FRONT_MATTER}${text}`)).toStrictEqual([
			['#ps:front-matter', FRONT_MATTER, 0, 1, 1],
			['#text', text, 13, 4, 1],
		]);
	});

	test.each(['a', 'a text that is longer than the front matter'])(
		'does not have the text of an element: %j',
		text => {
			const start = `${FRONT_MATTER}<template>`.length;
			const parser = new TextParser([[start, start + text.length]]);
			const [first, ...others] = nodesOf(parser, `${FRONT_MATTER}<template>${text}</template>`);
			expect(first).toStrictEqual(['#ps:front-matter', FRONT_MATTER, 0, 1, 1]);
			expect(others).toContainEqual(['#text', text, start, 4, 11]);
		},
	);

	test('has the BOM before it, and not the text after it', () => {
		expect(nodesOf(new TextParser([[0]], 'mask'), `\uFEFF${FRONT_MATTER}a`)).toStrictEqual([
			['#ps:front-matter', `\uFEFF${FRONT_MATTER}`, 0, 1, 1],
			['#text', 'a', 14, 4, 1],
		]);
	});
});
