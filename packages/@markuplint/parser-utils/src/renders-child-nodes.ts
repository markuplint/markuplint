import type { MLASTPreprocessorSpecificBlock } from '@markuplint/ml-ast';

type RendersChildNodes = MLASTPreprocessorSpecificBlock['rendersChildNodes'];

type ESTreeNode = { readonly type: string } & Readonly<Record<string, unknown>>;

/**
 * Which of the elements that are written in an expression it renders (`MLASTPreprocessorSpecificBlock#rendersChildNodes`),
 * for a language that writes them in JavaScript as JSX does.
 *
 * The code tells it of the elements that are next to each other in an array, and of those that one condition or one
 * callback of `map` renders. It does not of two that have a condition each, or that something else is done with.
 *
 * @param expression - The syntax tree of the expression, in which `JSXElement` and `JSXFragment` are the elements
 * @returns The value for the block that the expression is, `undefined` as well when no element is written in it
 */
export function rendersChildNodes(expression: unknown): RendersChildNodes {
	return read(expression) ?? undefined;
}

/**
 * Whether an expression renders nothing but the elements that are written in it, for a language that writes them in
 * JavaScript as JSX does. `null`, `undefined`, `false` and an empty string render nothing in each of them.
 *
 * What is before `&&` is rendered when it is falsy (`0`). It is before every element of its side, and is not looked at:
 * the answer is about what follows an element.
 *
 * @param expression - The syntax tree of the expression, in which `JSXElement` and `JSXFragment` are the elements
 * @returns `false` when it renders something else as well, or may
 */
export function rendersOnlyElements(expression: unknown): boolean {
	if (!isNode(expression)) {
		// A hole of an array
		return expression === null;
	}
	switch (expression.type) {
		case 'JSXElement':
		case 'JSXFragment': {
			return true;
		}
		case 'Literal': {
			return expression.raw === 'null' || expression.value === false || expression.value === '';
		}
		case 'Identifier': {
			return expression.name === 'undefined';
		}
		case 'ChainExpression':
		case 'ParenthesizedExpression':
		case 'TSAsExpression':
		case 'TSNonNullExpression':
		case 'TSSatisfiesExpression': {
			return rendersOnlyElements(expression.expression);
		}
		case 'ArrayExpression': {
			return Array.isArray(expression.elements) && expression.elements.every(rendersOnlyElements);
		}
		case 'ConditionalExpression': {
			return rendersOnlyElements(expression.consequent) && rendersOnlyElements(expression.alternate);
		}
		case 'LogicalExpression': {
			return (
				(expression.operator === '&&' || rendersOnlyElements(expression.left)) &&
				rendersOnlyElements(expression.right)
			);
		}
		case 'CallExpression': {
			const args = Array.isArray(expression.arguments) ? expression.arguments.map(unwrap) : [];
			const fn = isMap(expression.callee) ? args.find(isFunction) : unwrap(expression.callee);
			return isFunction(fn) && !fn.async && !fn.generator && getResults(fn).every(rendersOnlyElements);
		}
	}
	return false;
}

/** What a function gives: its body, or what its `return` statements have */
function getResults({ body }: ESTreeNode): readonly unknown[] {
	return isNode(body) && body.type === 'BlockStatement' ? findReturned(body) : [body];
}

function findReturned(value: unknown): readonly unknown[] {
	if (Array.isArray(value)) {
		return value.flatMap(findReturned);
	}
	if (typeof value !== 'object' || value === null) {
		return [];
	}
	if (isNode(value)) {
		if (value.type === 'ReturnStatement') {
			return [value.argument ?? null];
		}
		if (/Function|^Class/.test(value.type)) {
			return [];
		}
	}
	return Object.entries(value).flatMap(([key, child]) => (key === 'parent' ? [] : findReturned(child)));
}

function isFunction(node: unknown): node is ESTreeNode {
	return isNode(node) && (node.type === 'ArrowFunctionExpression' || node.type === 'FunctionExpression');
}

/** `null` is for code that no element is written in. */
function read(node: unknown): RendersChildNodes | null {
	if (!isNode(node)) {
		return null;
	}
	switch (node.type) {
		case 'JSXElement':
		case 'JSXFragment': {
			return 'always';
		}
		case 'ChainExpression':
		case 'ParenthesizedExpression':
		case 'TSAsExpression':
		case 'TSNonNullExpression':
		case 'TSSatisfiesExpression': {
			return read(node.expression);
		}
		case 'ArrayExpression': {
			const items = readAll(node.elements);
			if (items.length === 0) {
				return null;
			}
			return items.length > 1 && items.some(item => item !== 'always') ? undefined : items[0];
		}
		case 'ConditionalExpression': {
			return readBranches([node.consequent, node.alternate], node.test);
		}
		case 'LogicalExpression': {
			return node.operator === '&&'
				? readBranches([node.right], node.left)
				: readBranches([node.left, node.right]);
		}
		case 'CallExpression': {
			const { arguments: args } = node;
			const callee = unwrap(node.callee);
			if (isArrowFunction(callee) && !holdsElement(args)) {
				return read(callee.body);
			}
			if (isMap(callee) && Array.isArray(args)) {
				const callback = args.find(arg => isArrowFunction(arg));
				return readBranches([callback?.body], [callee, args.filter(arg => arg !== callback)]);
			}
			break;
		}
	}
	return holdsElement(node) ? undefined : null;
}

/** What each of the nodes renders, without the ones that no element is written in */
function readAll(nodes: unknown): readonly RendersChildNodes[] {
	return Array.isArray(nodes) ? nodes.map(read).filter(result => result !== null) : [];
}

/** What code renders that renders one of the branches, or none */
function readBranches(branches: readonly unknown[], condition?: unknown): RendersChildNodes | null {
	if (holdsElement(condition)) {
		return undefined;
	}
	const results = readAll(branches);
	if (results.length === 0) {
		return null;
	}
	return results.length === 1 && results[0] ? 'together' : undefined;
}

/** A function whose result is told by its code. A promise is an object that something else makes the nodes of */
function isArrowFunction(node: unknown): node is ESTreeNode {
	return (
		isNode(node) &&
		node.type === 'ArrowFunctionExpression' &&
		!node.async &&
		isNode(node.body) &&
		node.body.type !== 'BlockStatement'
	);
}

/**
 * `items.map`, `items.flatMap` or `React.Children.map`, whose callback is after the children. What a private method of the
 * name (`this.#map`) does with a callback is not told.
 */
function isMap(callee: unknown): boolean {
	return (
		isNode(callee) &&
		callee.type === 'MemberExpression' &&
		isNode(callee.property) &&
		callee.property.type === 'Identifier' &&
		(callee.property.name === 'map' || callee.property.name === 'flatMap')
	);
}

function holdsElement(value: unknown): boolean {
	if (Array.isArray(value)) {
		return value.some(holdsElement);
	}
	if (typeof value !== 'object' || value === null) {
		return false;
	}
	if (isNode(value) && (value.type === 'JSXElement' || value.type === 'JSXFragment')) {
		return true;
	}
	return Object.entries(value).some(([key, child]) => key !== 'parent' && holdsElement(child));
}

/** Some parsers keep the parentheses around an expression as a node (`(() => <b />)()`) */
function unwrap(node: unknown): unknown {
	return isNode(node) && node.type === 'ParenthesizedExpression' ? unwrap(node.expression) : node;
}

function isNode(value: unknown): value is ESTreeNode {
	return typeof value === 'object' && value !== null && 'type' in value && typeof value.type === 'string';
}
