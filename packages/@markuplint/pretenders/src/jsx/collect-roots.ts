import type {
	Expression,
	JsxChild,
	JsxOpeningElement,
	JsxSelfClosingElement,
	Node,
	SignatureDeclaration,
	SourceFile,
} from 'typescript/ast';

import * as ts from 'typescript/ast';

import { forEachChild } from '../ts-ast.js';

const {
	isArrowFunction,
	isAsExpression,
	isBinaryExpression,
	isBlock,
	isCallExpression,
	isClassDeclaration,
	isClassExpression,
	isClassLikeDeclaration: isClassLike,
	isConditionalExpression,
	isFunctionDeclaration,
	isFunctionExpression,
	isFunctionLike,
	isIdentifier,
	isJsxElement,
	isJsxExpression,
	isJsxFragment,
	isJsxSelfClosingElement,
	isJsxText,
	isMethodDeclaration,
	isNonNullExpression,
	isParenthesizedExpression,
	isPropertyAccessExpression,
	isPropertyDeclaration,
	isReturnStatement,
	isSatisfiesExpression,
	isStringLiteral,
	SyntaxKind,
} = ts;

/**
 * A place a component can render its root from.
 *
 * - `element`: a single root element.
 * - `fragment`: several roots (a fragment that has more than one significant child).
 */
export type Root =
	| {
			readonly type: 'element';
			readonly element: JsxOpeningElement | JsxSelfClosingElement;
	  }
	| {
			readonly type: 'fragment';
			readonly children: readonly JsxChild[];
	  };

/**
 * The names a React class component extends: `Component` and `PureComponent`, bare or as a member
 * of `React`. React still supports class components, and their `render` is what a function
 * component returns (https://react.dev/reference/react/Component).
 */
const REACT_COMPONENT_BASES: ReadonlySet<string> = new Set(['Component', 'PureComponent']);

/**
 * The `render` function of a React class component, or `undefined` for a class that is none.
 *
 * A class is one when it extends `Component` or `PureComponent` (`React.Component` too, with or
 * without type arguments) and has an instance `render`, a method or a property that holds a
 * function. That is decided by syntax alone, as the scanner does not type-check, and by the name
 * alone: the module that `Component` is imported from is not checked, so another library's
 * `Component` (`import { Component } from 'preact'`) is taken for React's, as a function of another
 * library called `lazy` is taken for a loader. A class that extends any other name (a base class of
 * the project, a member of another object such as `Preact.Component`, an alias such as
 * `import { Component as C }`) is none: the syntax cannot tell what its `render` is part of, and a
 * pretender made of a `render` that a base class wraps again would describe an element the
 * component does not render.
 *
 * @param node - A class declaration or a class expression
 * @returns The `render` method, or the function that the `render` property holds
 */
export function findClassRender(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: ts.ClassLikeDeclaration,
): SignatureDeclaration | undefined {
	const heritage = node.heritageClauses?.find(clause => clause.token === SyntaxKind.ExtendsKeyword)?.types[0];
	const base = heritage && ts.isExpressionWithTypeArguments(heritage) ? heritage.expression : undefined;
	const isReactComponent =
		!!base &&
		(isIdentifier(base)
			? REACT_COMPONENT_BASES.has(base.text)
			: isPropertyAccessExpression(base) &&
				isIdentifier(base.expression) &&
				base.expression.text === 'React' &&
				REACT_COMPONENT_BASES.has(base.name.text));
	if (!isReactComponent) {
		return undefined;
	}

	for (const member of node.members) {
		if (!isMethodDeclaration(member) && !isPropertyDeclaration(member)) {
			continue;
		}
		const isRender =
			(isIdentifier(member.name) || isStringLiteral(member.name)) &&
			member.name.text === 'render' &&
			!member.getModifiers()?.some(modifier => modifier.kind === SyntaxKind.StaticKeyword);
		if (!isRender) {
			continue;
		}
		if (isMethodDeclaration(member)) {
			// an overload signature or a `declare`d method has no body: the implementation follows it
			if (member.body) {
				return member;
			}
			continue;
		}
		if (isPropertyDeclaration(member) && member.initializer) {
			const initializer = skipWrappers(member.initializer);
			if (isFunctionExpression(initializer) || isArrowFunction(initializer)) {
				return initializer;
			}
		}
	}
	return undefined;
}

/**
 * The expression inside parentheses, `as`, `satisfies` and `!`.
 *
 * @param expression - The expression that the wrappers may surround
 * @returns The expression itself when it has none
 */
export function skipWrappers(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	expression: Expression,
): Expression {
	let current = expression;
	while (
		isParenthesizedExpression(current) ||
		isAsExpression(current) ||
		isSatisfiesExpression(current) ||
		isNonNullExpression(current)
	) {
		current = current.expression;
	}
	return current;
}

/**
 * Finds the function that renders the component, looking through the wrappers
 * that do not change what is rendered: parentheses, `as`, `satisfies`, `!`, and
 * calls such as `memo(fn)`, `forwardRef(fn)`, or `withTheme(options)(fn)`. The function
 * of a class component is its `render` ({@link findClassRender}).
 *
 * It never descends into other expressions (object literals, tagged templates),
 * so a function nested somewhere in them is not taken for the component.
 */
export function findComponentFunction(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: Node | undefined,
): SignatureDeclaration | undefined {
	if (!node) {
		return undefined;
	}
	if (isFunctionDeclaration(node) || isFunctionExpression(node) || isArrowFunction(node)) {
		return node;
	}
	if (isClassDeclaration(node) || isClassExpression(node)) {
		return findClassRender(node);
	}
	if (
		isParenthesizedExpression(node) ||
		isAsExpression(node) ||
		isSatisfiesExpression(node) ||
		isNonNullExpression(node)
	) {
		return findComponentFunction(node.expression);
	}
	if (isCallExpression(node)) {
		for (const arg of node.arguments) {
			const found = findComponentFunction(arg);
			if (found) {
				return found;
			}
		}
		return findComponentFunction(node.expression);
	}
	return undefined;
}

/**
 * The expressions the component returns: the body of a concise arrow function, or
 * every `return` of the function body. A nested function or class is skipped, so
 * `items.map(item => <li />)` or a `useCallback` render helper is not a return of
 * the component.
 */
export function collectReturnExpressions(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	fn: SignatureDeclaration,
): Expression[] {
	const { body } = fn as { readonly body?: Node };
	if (!body) {
		return [];
	}
	if (!isBlock(body)) {
		return [body as Expression];
	}

	const returns: Expression[] = [];
	const walk = (
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		node: Node,
	) => {
		if (isFunctionLike(node) || isClassLike(node)) {
			return;
		}
		if (isReturnStatement(node)) {
			if (node.expression) {
				returns.push(node.expression);
			}
			return;
		}
		forEachChild(node, walk);
	};
	forEachChild(body, walk);
	return returns;
}

/**
 * Resolves what a returned expression renders, as the roots it can render.
 *
 * Expressions whose result is not statically known (identifiers, calls,
 * `null`, `false`, ...) resolve to nothing: they are not a branch that decides
 * which element the component is.
 *
 * @param isFragmentTag - Whether a tag is transparent (`asFragment` providers)
 */
export function resolveRoots(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	expression: Node,
	sourceFile: SourceFile,
	isFragmentTag: (tag: string) => boolean,
): Root[] {
	if (
		isParenthesizedExpression(expression) ||
		isAsExpression(expression) ||
		isSatisfiesExpression(expression) ||
		isNonNullExpression(expression)
	) {
		return resolveRoots(expression.expression, sourceFile, isFragmentTag);
	}

	if (isConditionalExpression(expression)) {
		return [
			...resolveRoots(expression.whenTrue, sourceFile, isFragmentTag),
			...resolveRoots(expression.whenFalse, sourceFile, isFragmentTag),
		];
	}

	if (isBinaryExpression(expression)) {
		switch (expression.operatorToken.kind) {
			case SyntaxKind.AmpersandAmpersandToken: {
				return resolveRoots(expression.right, sourceFile, isFragmentTag);
			}
			case SyntaxKind.BarBarToken:
			case SyntaxKind.QuestionQuestionToken: {
				return [
					...resolveRoots(expression.left, sourceFile, isFragmentTag),
					...resolveRoots(expression.right, sourceFile, isFragmentTag),
				];
			}
			default: {
				return [];
			}
		}
	}

	if (isJsxSelfClosingElement(expression)) {
		return isFragmentTag(expression.tagName.getText(sourceFile)) ? [] : [{ type: 'element', element: expression }];
	}

	if (isJsxElement(expression)) {
		return isFragmentTag(expression.openingElement.tagName.getText(sourceFile))
			? resolveFragmentChildren(expression.children, sourceFile, isFragmentTag)
			: [{ type: 'element', element: expression.openingElement }];
	}

	if (isJsxFragment(expression)) {
		return resolveFragmentChildren(expression.children, sourceFile, isFragmentTag);
	}

	return [];
}

/**
 * The children of a fragment that matter: text and empty expressions such as
 * `{/* comment *\/}` are not roots. One child is the root itself; several
 * children are a `fragment` root.
 */
export function getSignificantChildren(children: readonly JsxChild[]): JsxChild[] {
	return children.filter(child => {
		if (isJsxText(child)) {
			return false;
		}
		if (isJsxExpression(child) && !child.expression) {
			return false;
		}
		return true;
	});
}

function resolveFragmentChildren(
	children: readonly JsxChild[],
	sourceFile: SourceFile,
	isFragmentTag: (tag: string) => boolean,
): Root[] {
	const significant = getSignificantChildren(children);
	const [only] = significant;
	if (significant.length === 0 || !only) {
		return [];
	}
	if (significant.length > 1) {
		return [{ type: 'fragment', children: significant }];
	}
	return isJsxExpression(only) && only.expression
		? resolveRoots(only.expression, sourceFile, isFragmentTag)
		: resolveRoots(only, sourceFile, isFragmentTag);
}
