import type { JsxNodes, ParseJsx } from '@markuplint/js-native';
import type { MLASTChildNode, MLASTNodeTreeItem } from '@markuplint/ml-ast';

import { Parser, ParserError, PositionFinder, isPotentialCustomElementName } from '@markuplint/parser-utils';
import { NativeCodeError, parseJsx as parseJsxInRust } from '@markuplint/js-native';

import { ELEMENT_TYPES, toNodeList } from './nodes.js';

/**
 * ECMAScript `IdentifierStart`, as `JSXIdentifier` starts (https://react.github.io/jsx/#prod-JSXIdentifier).
 * `@markuplint/mdx-parser` has the same constant: keep the two in step.
 */
const JSX_IDENTIFIER_START = /^[\p{ID_Start}$_]/u;

/**
 * The parser of JSX, which is written in Rust (`crates/markuplint-jsx-parser`): this class says what the language is, and
 * makes the MLAST of what that gives.
 *
 * Unlike most framework parsers, this extends the base `Parser` class directly rather than `HtmlParser`: the source is
 * read as JavaScript, not by parse5, so the parse5-specific behaviors of `HtmlParser` (ghost elements, head/body
 * optimization, fragment detection) are not needed.
 *
 * `afterTraverse`, `flattenNodes` and `afterFlattenNodes` return the list as it is, since that of the Rust parser is final.
 * The base class sorts it, walks through all that is in each node, and corrects what a tokenizer missed. The first two would
 * give the same list, only later: the time to walk grows with the square of the depth. The front matter and the offset of an
 * embedded source are left to the base class, and its tag scanner is not used.
 */
export class JSXParser extends Parser<JsxNodes> {
	readonly #parseJsx: ParseJsx;

	/**
	 * @param parseJsx - The Rust parser, or what gives nodes in its place
	 */
	constructor(parseJsx = parseJsxInRust) {
		super({
			endTagType: 'xml',
			spaceInSelfClosing: true,
			booleanish: true,
			// A value in `{…}` is JavaScript
			attrExpressionLanguage: 'javascript',
			tagNameCaseSensitive: true,
			attrNameCaseSensitive: true,
			attrNameRoute: 'dom-api',
			// The attributes are the props object of the element, where a later key replaces an earlier one
			duplicateAttrPrecedence: 'last',
			// A string attribute is decoded by the rules of JSX
			attrValueDecoding: 'jsx',
			textReading: 'jsx',
			// React makes an element in the namespace of its parent, and one in `foreignObject` in the HTML namespace
			// @see https://github.com/facebook/react/blob/main/packages/react-dom-bindings/src/client/ReactFiberConfigDOM.js#getChildHostContextProd
			integrationPoints: 'foreign-object',
			markupInCode: true,
			hasChildrenProp: true,
		});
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
		if (error instanceof NativeCodeError) {
			// The installation is at fault, and not the source. A configuration can turn `parse-error` off, and then no JSX
			// would be linted, and nobody would be told
			throw error;
		}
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

	/**
	 * > We recommend naming components with a capital letter.
	 * > If you do have a component that starts with a lowercase letter,
	 * > assign it to a capitalized variable before using it in JSX.
	 *
	 * A name is a component's by `isComponentName` below, which also takes `$`, `_` and a non-ASCII
	 * initial, and not a name with a `-`.
	 *
	 * @see https://reactjs.org/docs/jsx-in-depth.html#user-defined-components-must-be-capitalized
	 */
	detectElementType(nodeName: string) {
		return super.detectElementType(nodeName, (name: string) => this.isComponentName(name));
	}

	/**
	 * A JSX element name is a component, a reference to a variable, unless it starts with a lowercase
	 * ASCII letter or has a `-`; a `.` makes it a member expression. That is what the JSX compilers
	 * decide (`isIntrinsicJsxName` of TypeScript is `ch >= 'a' && ch <= 'z' || name.includes('-')`), so
	 * `_Layout`, `$Ui` and `Ärger` are components, and `detectElementType` above asks this method, so
	 * the element type of a tag and the binding of an import of the same name agree.
	 *
	 * A name of a custom element (`my-widget.v2`) and the name of a fragment (`#jsx-fragment`) are not.
	 *
	 * Kept in step with `@markuplint/mdx-parser`, which has the same rule.
	 *
	 * @see https://www.typescriptlang.org/docs/handbook/jsx.html#intrinsic-elements
	 * @see https://react.github.io/jsx/#prod-JSXIdentifier
	 */
	isComponentName(name: string): boolean {
		if (isPotentialCustomElementName(name)) {
			return false;
		}
		return name.includes('.') || (JSX_IDENTIFIER_START.test(name) && !/^[a-z]/.test(name) && !name.includes('-'));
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
			// The user's function (`authoredElementName`) can throw what is no `Error`, which the native code does not give back
			throw thrown ? thrown.value : error;
		}
	}
}

/** The singleton JSX parser. */
export const parser = new JSXParser();
