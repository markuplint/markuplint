import type { Expression, Node, SignatureDeclaration } from 'typescript';

import ts from 'typescript';

import { skipWrappers } from './collect-roots.js';

const {
	forEachChild,
	isArrowFunction,
	isBindingElement,
	isBlock,
	isCaseBlock,
	isClassDeclaration,
	isClassExpression,
	isClassLike,
	isFunctionDeclaration,
	isFunctionExpression,
	isForInStatement,
	isForOfStatement,
	isForStatement,
	isFunctionLike,
	isIdentifier,
	isMethodDeclaration,
	isObjectBindingPattern,
	isParameter,
	isParenthesizedExpression,
	isPropertyAccessExpression,
	isPropertyDeclaration,
	isStringLiteral,
	isVariableDeclaration,
	SyntaxKind,
} = ts;

/**
 * Returns the name of the prop that an attribute value forwards as it is, or `undefined`
 * when it is anything else (see {@link createPropResolver}).
 */
export type PropResolver = (expression: Expression | undefined) => string | undefined;

/**
 * Creates the function that tells whether the value of a JSX attribute
 * (`aria-label={label}`) is just a prop of the component, which makes the attribute
 * the one the usage site writes: `<IconButton label="Save" />`.
 *
 * A prop is what the first parameter of the component function names:
 *
 * - A destructured property (`({ label })`, `({ label: text })`) is the prop of the
 *   original name. One with a default value (`({ type = 'button' })`) is not trusted:
 *   the usage site may omit it, and the attribute is then still there. Neither is
 *   the rest (`...rest`) or a nested pattern.
 * - A property of the first parameter when it is an identifier (`props.label`).
 *
 * The expression must be only that (parentheses, `as`, `satisfies` and `!` are looked
 * through); `label ?? 'x'` or `` `a-${label}` `` is not the value of the prop.
 * `children` is the content of the element, not an attribute, so it is never a prop here.
 *
 * It is decided by syntax alone, as the scanner does not type-check (a `ts.TypeChecker`
 * has to bind every file of the program, which the scanner avoids for speed). So a name
 * that the body of the component declares again anywhere (a variable,
 * a parameter of a nested function, a function or class) is not trusted to be the prop,
 * rather than resolving which scope it is in: the attribute stays dynamic.
 *
 * The first parameter of a wrapped function is the props as well (`forwardRef(({ label }, ref) => ...)`);
 * a `this` parameter is not a parameter of the call.
 *
 * The `render` of a class component has no parameter: its props are `this.props.label` and a name
 * that `const { label } = this.props` declares (with the same limits as above). Such a name is
 * trusted only when `render` declares it once and the use is inside the scope of that declaration.
 */
export function createPropResolver(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	fn: SignatureDeclaration,
): PropResolver {
	if (isClassRender(fn)) {
		return createClassPropResolver(fn);
	}
	const [first, second] = fn.parameters;
	const props = first && isIdentifier(first.name) && first.name.text === 'this' ? second : first;
	const body = (fn as { readonly body?: Node }).body;
	if (!props || !body) {
		return () => {};
	}

	const declared = collectDeclaredNames(body);
	const destructured = new Map<string, string>();
	let propsName: string | undefined;

	if (isIdentifier(props.name)) {
		propsName = props.name.text;
	} else if (isObjectBindingPattern(props.name)) {
		for (const element of props.name.elements) {
			if (element.dotDotDotToken || element.initializer || !isIdentifier(element.name)) {
				continue;
			}
			const { propertyName } = element;
			if (propertyName && !isIdentifier(propertyName) && !isStringLiteral(propertyName)) {
				continue;
			}
			destructured.set(element.name.text, propertyName ? propertyName.text : element.name.text);
		}
	}

	return expression => {
		const target = unwrap(expression);
		if (!target) {
			return;
		}

		let prop: string | undefined;
		if (isIdentifier(target)) {
			prop = declared.has(target.text) ? undefined : destructured.get(target.text);
		} else if (
			isPropertyAccessExpression(target) &&
			isIdentifier(target.expression) &&
			target.expression.text === propsName &&
			!declared.has(propsName) &&
			isIdentifier(target.name)
		) {
			prop = target.name.text;
		}

		return prop === 'children' ? undefined : prop;
	};
}

/**
 * Whether the function is the `render` of a class: a method of a class, or the function that a
 * property of a class holds (`render = () => …`, which parentheses may surround).
 */
function isClassRender(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	fn: SignatureDeclaration,
): boolean {
	if (isMethodDeclaration(fn)) {
		return isClassLike(fn.parent);
	}
	let holder: Node | undefined = fn.parent;
	while (holder && isParenthesizedExpression(holder)) {
		holder = holder.parent;
	}
	return !!holder && isPropertyDeclaration(holder) && isClassLike(holder.parent);
}

/**
 * Whether the expression is `this.props` of the class that `render` belongs to: a `this` inside a
 * function of its own (`function () {}`, a method of an object, a nested class) is something else.
 * An arrow function has no `this` of its own.
 */
function isThisProps(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	expression: Expression,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	render: SignatureDeclaration,
): boolean {
	const target = unwrap(expression);
	if (
		!target ||
		!isPropertyAccessExpression(target) ||
		target.expression.kind !== SyntaxKind.ThisKeyword ||
		target.name.text !== 'props'
	) {
		return false;
	}
	for (let current = target.parent; current && current !== render; current = current.parent) {
		if ((isFunctionLike(current) && !isArrowFunction(current)) || isClassLike(current)) {
			return false;
		}
	}
	return true;
}

/**
 * The resolver for the `render` of a class component (see {@link createPropResolver}). A name that
 * `const { label } = this.props` declares is the prop `label` when nothing else in `render`
 * declares that name and the use is inside the scope of that declaration (a block for `const` and
 * `let`, the function for `var`): a use outside it names something else, such as a constant of the
 * module. One with a default value, a rest and a nested pattern are not trusted.
 */
function createClassPropResolver(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	fn: SignatureDeclaration,
): PropResolver {
	const body = (fn as { readonly body?: Node }).body;
	if (!body) {
		return () => {};
	}

	const declared = collectDeclaredNames(body);
	const destructured = new Map<string, { readonly prop: string; readonly scope: Node }>();
	const walk = (
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		node: Node,
	) => {
		if (
			isVariableDeclaration(node) &&
			isObjectBindingPattern(node.name) &&
			node.initializer &&
			isThisProps(node.initializer, fn)
		) {
			for (const element of node.name.elements) {
				if (element.dotDotDotToken || element.initializer || !isIdentifier(element.name)) {
					continue;
				}
				const { propertyName } = element;
				if (propertyName && !isIdentifier(propertyName) && !isStringLiteral(propertyName)) {
					continue;
				}
				destructured.set(element.name.text, {
					prop: propertyName ? propertyName.text : element.name.text,
					scope: scopeOfDeclaration(node, fn),
				});
			}
		}
		forEachChild(node, walk);
	};
	walk(body);

	return expression => {
		const target = unwrap(expression);
		if (!target) {
			return;
		}

		let prop: string | undefined;
		if (isIdentifier(target)) {
			const entry = destructured.get(target.text);
			prop = declared.get(target.text) === 1 && entry && isInside(target, entry.scope) ? entry.prop : undefined;
		} else if (
			isPropertyAccessExpression(target) &&
			isThisProps(target.expression, fn) &&
			isIdentifier(target.name)
		) {
			prop = target.name.text;
		}

		return prop === 'children' ? undefined : prop;
	};
}

/**
 * The node whose inside a variable declaration is visible from: the nearest block (or `for`
 * statement, whose head the loop owns) for `const` and `let`, the nearest function for `var`.
 */
function scopeOfDeclaration(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	declaration: ts.VariableDeclaration,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	fn: SignatureDeclaration,
): Node {
	const blockScoped = !!(declaration.parent.flags & ts.NodeFlags.BlockScoped);
	for (let current: Node | undefined = declaration.parent; current; current = current.parent) {
		if (current === fn || isFunctionLike(current)) {
			return current;
		}
		if (
			blockScoped &&
			(isBlock(current) ||
				isCaseBlock(current) ||
				isForStatement(current) ||
				isForInStatement(current) ||
				isForOfStatement(current))
		) {
			return current;
		}
	}
	return fn;
}

/** Whether `node` is inside `scope`. */
function isInside(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: Node,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	scope: Node,
): boolean {
	for (let current: Node | undefined = node.parent; current; current = current.parent) {
		if (current === scope) {
			return true;
		}
	}
	return false;
}

function unwrap(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	expression: Expression | undefined,
): Expression | undefined {
	return expression && skipWrappers(expression);
}

/**
 * Every name that something inside `node` declares, with the number of declarations of it:
 * variables, parameters (also of nested functions), destructured bindings, functions, and classes.
 */
function collectDeclaredNames(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: Node,
): Map<string, number> {
	const names = new Map<string, number>();
	const walk = (
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		child: Node,
	) => {
		if (
			(isVariableDeclaration(child) ||
				isParameter(child) ||
				isBindingElement(child) ||
				isFunctionDeclaration(child) ||
				isFunctionExpression(child) ||
				isClassDeclaration(child) ||
				isClassExpression(child)) &&
			child.name &&
			isIdentifier(child.name)
		) {
			names.set(child.name.text, (names.get(child.name.text) ?? 0) + 1);
		}
		forEachChild(child, walk);
	};
	walk(node);
	return names;
}
