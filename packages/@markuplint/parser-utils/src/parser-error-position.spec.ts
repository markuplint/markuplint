import type { Token } from './types.js';
import type { MLASTParentNode } from '@markuplint/ml-ast';

import { describe, expect, test } from 'vitest';

import { ParserError } from './parser-error.js';
import { Parser } from './parser.js';

class FailingParser extends Parser {
	readonly #fail: () => never;

	constructor(fail: () => never) {
		super();
		this.#fail = fail;
	}

	tokenize() {
		return this.#fail();
	}
}

/** Reads a document as a single tag. */
class TagParser extends Parser<string> {
	tokenize() {
		return { ast: [this.rawCode], isFragment: true };
	}

	nodeize(_: string, parentNode: MLASTParentNode | null, depth: number) {
		return this.visitElement({ ...this.sliceFragment(0), nodeName: 'a', depth, parentNode });
	}
}

/**
 * Gives the error of a parser that fails. Meanwhile, `Error.prepareStackTrace` is not set: Vitest sets it, and Bun then writes
 * `0` for most positions in the code, which must not be taken for one in the document.
 */
function errorOf(fail: () => never) {
	const { prepareStackTrace } = Error;
	Object.assign(Error, { prepareStackTrace: undefined });
	try {
		new FailingParser(fail).parse('<a>');
	} catch (error) {
		return error;
	} finally {
		Object.assign(Error, { prepareStackTrace });
	}
}

describe('the error that a parser throws', () => {
	const withoutPosition = () => {
		throw new RangeError('a');
	};

	const withPosition = () => {
		throw Object.assign(new RangeError('a'), { lineNumber: 1, column: 3 });
	};

	test('is at `0:0` when its cause has no position in the document', () => {
		const error = errorOf(withoutPosition);
		expect(error).toBeInstanceOf(ParserError);
		expect(error).toMatchObject({ message: 'RangeError: a', line: 0, col: 0, raw: '' });
	});

	test('is at the position that a library has written on its cause', () => {
		const error = errorOf(withPosition);
		expect(error).toBeInstanceOf(ParserError);
		expect(error).toMatchObject({ message: 'RangeError: a', line: 1, col: 3, raw: '' });
	});

	test('has the text that a library has written on its cause', () => {
		const error = errorOf(() => {
			throw Object.assign(new RangeError('a'), { line: 1, column: 2, raw: 'a' });
		});
		expect(error).toMatchObject({ line: 1, col: 2, raw: 'a' });
	});

	test('has the `stack` of its cause', () => {
		const cause = new RangeError('a');
		const error = errorOf(() => {
			throw cause;
		});
		expect(error).toBeInstanceOf(ParserError);
		expect(error).toHaveProperty('stack', cause.stack);
	});

	test.each([
		['at `0:0`', withoutPosition, { line: 0, col: 0 }],
		['at a position', withPosition, { line: 1, col: 3 }],
	])('is where the error of another parser is, when that is its cause: %s', (_, fail, position) => {
		const error = errorOf(() => {
			throw errorOf(fail);
		});
		expect(error).toBeInstanceOf(ParserError);
		expect(error).toMatchObject({ message: 'ParserError: RangeError: a', ...position });
	});

	test.each([
		['the document ends in its name', '\n <a', { message: 'ParserError: Invalid tag syntax: "<a"', raw: '<a' }],
		['it has no name', '\n <!a>', { message: 'ParserError: No tag name: "<!a>"', raw: '<!a>' }],
	])('is at the start of a tag that cannot be read: %s', (_, code, expected) => {
		expect(() => new TagParser().parse(code)).toThrow(expect.objectContaining({ line: 2, col: 2, ...expected }));
	});

	test.each(['<a', '<!a>'])('is at the start of a tag that cannot be read when a BOM is before it: %s', tag => {
		class BomParser extends TagParser {
			constructor() {
				super({ leadingBom: 'strip' });
			}
		}
		expect(() => new BomParser().parse(`\uFEFF${tag}`)).toThrow(
			expect.objectContaining({ line: 1, col: 2, raw: tag }),
		);
	});

	test('is right after the name of the tag when a parser reads none of its attributes', () => {
		class IdleParser extends TagParser {
			visitAttr(token: Token) {
				return { ...super.visitAttr(token), __rightText: token.raw };
			}
		}
		const expected = { message: 'SyntaxError: Invalid attribute syntax:  b c>', line: 2, col: 4, raw: ' b c>' };
		expect(() => new IdleParser().parse('\n <a b c>')).toThrow(expect.objectContaining(expected));
	});
});
