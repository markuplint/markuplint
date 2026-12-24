import { Parser, isPotentialCustomElementName } from '@markuplint/parser-utils';

/**
 * ECMAScript `IdentifierStart`, as `JSXIdentifier` starts (https://react.github.io/jsx/#prod-JSXIdentifier).
 * `@markuplint/mdx-parser` has the same constant: keep the two in step.
 */
const JSX_IDENTIFIER_START = /^[\p{ID_Start}$_]/u;

/**
 * Which integration points React follows: it makes an element in the namespace of its parent, and one in `foreignObject` in
 * the HTML namespace.
 *
 * @see https://github.com/facebook/react/blob/main/packages/react-dom-bindings/src/client/ReactFiberConfigDOM.js#getChildHostContextProd
 */
export const INTEGRATION_POINTS = 'foreign-object';

/**
 * What JSX is to the parser, whichever implementation reads the source: the properties of the language, and what the name
 * of an element says of it.
 *
 * Unlike most framework parsers, this extends the base `Parser` class directly rather than `HtmlParser`: the source is
 * read as JavaScript, not by parse5, so the parse5-specific behaviors of `HtmlParser` (ghost elements, head/body
 * optimization, fragment detection) are not needed.
 *
 * @template Node - What the tokenizer of the implementation gives
 * @template State - The state that is kept while a source is parsed
 */
export abstract class JSXLanguageParser<Node extends {} = {}, State extends unknown = null> extends Parser<
	Node,
	State
> {
	/**
	 * @param defaultState - The state at the start of each source
	 */
	constructor(defaultState?: State) {
		super(
			{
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
				integrationPoints: INTEGRATION_POINTS,
				markupInCode: true,
			},
			defaultState,
		);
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
	 * A JSX element name starts with an ECMAScript `IdentifierStart`: `$`, `_` and a letter of any
	 * script, not only an ASCII letter. The tag scanner of `@markuplint/parser-utils` reads a tag
	 * only after this says so, so `<$Ui>`, `<_Ui>` and `<Éa>` are elements named as written.
	 *
	 * @see https://react.github.io/jsx/#prod-JSXIdentifier
	 */
	isTagNameStart(char: string): boolean {
		return JSX_IDENTIFIER_START.test(char);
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
}
