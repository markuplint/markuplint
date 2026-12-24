import type { JsxNodes, JsxSyntaxError } from './nodes.js';
import type { MLASTChildNode, MLASTNodeTreeItem } from '@markuplint/ml-ast';

import { ParserError, PositionFinder } from '@markuplint/parser-utils';

import { JSXLanguageParser } from './jsx-language-parser.js';
import { ELEMENT_TYPES, toNodeList } from './nodes.js';

/**
 * The parser of `crates/markuplint-jsx-parser`, as `crates/markuplint-js-bindings` gives it.
 *
 * @param source - The source
 * @param elementTypeOf - Gives the index in {@link ELEMENT_TYPES} for the name of an element, which is empty for `<>`. It
 *   is called while the source is parsed, once for each name.
 * @returns The nodes, or the first syntax error
 */
export type ParseJsx = (source: string, elementTypeOf: (nodeName: string) => number) => JsxNodes | JsxSyntaxError;

/**
 * The parser of JSX on the Rust parser. `@markuplint/jsx-parser` does not export it, because the addon that it needs is
 * not published. `vitest.rust-jsx.config.ts` holds it to the specs of the exported one.
 *
 * `afterTraverse`, `flattenNodes` and `afterFlattenNodes` return the list as it is: the base class uses them to correct
 * what a tokenizer missed, and the list of the Rust parser is final. The front matter and the offset of an embedded source
 * are left to the base class.
 */
export class NativeJSXParser extends JSXLanguageParser<JsxNodes> {
	readonly #parseJsx: ParseJsx;

	/**
	 * @param parseJsx - The Rust parser
	 */
	constructor(parseJsx: ParseJsx) {
		super();
		this.#parseJsx = parseJsx;
	}

	tokenize() {
		const result = this.#read();
		if ('message' in result) {
			throw new ParserError(result.message, new PositionFinder(this.rawCode).at(result.offset));
		}
		return { ast: [result], isFragment: true };
	}

	parseError(error: any) {
		return error instanceof ParserError ? error : super.parseError(error);
	}

	traverse(nodes: readonly JsxNodes[], _: null, depth: number) {
		const childNodes: MLASTChildNode[] = nodes.flatMap(node =>
			toNodeList(node, this.rawCode, depth, token => this.createToken(token)),
		);
		return { childNodes, siblings: [] };
	}

	afterTraverse(nodeList: readonly MLASTNodeTreeItem[]) {
		return nodeList;
	}

	flattenNodes(nodeList: readonly MLASTNodeTreeItem[]) {
		return nodeList;
	}

	afterFlattenNodes(nodeList: readonly MLASTNodeTreeItem[]) {
		return nodeList;
	}

	#read() {
		let thrown: { readonly value: unknown } | undefined;
		try {
			return this.#parseJsx(this.rawCode, nodeName => {
				try {
					return ELEMENT_TYPES.indexOf(this.detectElementType(nodeName));
				} catch (error) {
					thrown = { value: error };
					throw error;
				}
			});
		} catch (error) {
			// The user's function (`authoredElementName`) can throw what is no `Error`, which the addon does not give back
			throw thrown ? thrown.value : error;
		}
	}
}
