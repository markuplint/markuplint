/** A node of a syntax tree of JavaScript, as every parser of it has them */
export type ESTreeNode = { readonly type: string } & Readonly<Record<string, unknown>>;

/**
 * @param value - Anything that a node has
 * @returns Whether it is a node
 */
export function isNode(value: unknown): value is ESTreeNode {
	return typeof value === 'object' && value !== null && 'type' in value && typeof value.type === 'string';
}

/**
 * @param node - An expression
 * @returns The expression without the parentheses around it, and without what only TypeScript, or `?.`, has a node for
 */
export function unwrapAll(node: unknown): unknown {
	if (!isNode(node)) {
		return node;
	}
	switch (node.type) {
		case 'ChainExpression':
		case 'ParenthesizedExpression':
		case 'TSAsExpression':
		case 'TSNonNullExpression':
		case 'TSSatisfiesExpression':
		case 'TSTypeAssertion': {
			return unwrapAll(node.expression);
		}
		default: {
			return node;
		}
	}
}

/** The name of the method that is called. What a private method (`this.#map`) or `a[map]` is is not told. */
export function getMethodName(callee: unknown): string | null {
	return isNode(callee) &&
		callee.type === 'MemberExpression' &&
		callee.computed !== true &&
		isNode(callee.property) &&
		callee.property.type === 'Identifier' &&
		typeof callee.property.name === 'string'
		? callee.property.name
		: null;
}

/**
 * `items.map`, `items.flatMap` or `React.Children.map`, whose callback is after the children. What a private method of the
 * name (`this.#map`), or `items[map]`, does with a callback is not told.
 */
export function isMap(callee: unknown): boolean {
	return (
		isNode(callee) &&
		callee.type === 'MemberExpression' &&
		callee.computed !== true &&
		isNode(callee.property) &&
		callee.property.type === 'Identifier' &&
		(callee.property.name === 'map' || callee.property.name === 'flatMap')
	);
}

/**
 * @param node - A node that `JSXElement` or `JSXFragment` is the type of, or any other one
 * @returns Whether it is a fragment, which is no element of the output: `<>`, or the `<Fragment>` of Astro
 */
export function isFragment(node: ESTreeNode): boolean {
	if (node.type === 'JSXFragment') {
		return true;
	}
	const name = node.type === 'JSXElement' && isNode(node.openingElement) ? node.openingElement.name : null;
	return isNode(name) && name.type === 'JSXIdentifier' && name.name === 'Fragment';
}
