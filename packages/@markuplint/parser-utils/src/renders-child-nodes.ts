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

/**
 * Which of the elements that are written in an expression are given to code that may render something around them, or
 * render them in another place, for a language that writes them in JavaScript as JSX does: that of `wrap(<b />)`, of
 * `t("a", { b: x => <b>{x}</b> })` and of a tagged template.
 *
 * A call that is known to have them in its result as they are gives them to none: `map` and the like for what the callback
 * makes, a function that is called where it is written, and a method of an array that only chooses or orders its items.
 *
 * An element in another one is not looked at, as the other one is around it whatever the code does.
 *
 * @param expression - The syntax tree of the expression, in which `JSXElement` and `JSXFragment` are the elements
 * @returns The nodes of the elements
 */
export function findGivenElements(expression: unknown): ReadonlySet<unknown> {
	const found = new Set<unknown>();
	findGiven(expression, false, found);
	return found;
}

function findGiven(value: unknown, isGiven: boolean, found: Set<unknown>): void {
	if (Array.isArray(value)) {
		for (const item of value) {
			findGiven(item, isGiven, found);
		}
		return;
	}
	if (typeof value !== 'object' || value === null) {
		return;
	}
	if (isNode(value)) {
		switch (value.type) {
			case 'JSXElement':
			case 'JSXFragment': {
				if (isGiven) {
					found.add(value);
				}
				return;
			}
			case 'NewExpression': {
				findGiven(value.arguments, true, found);
				return;
			}
			case 'TaggedTemplateExpression': {
				findGiven(value.tag, isGiven, found);
				findGiven(value.quasi, true, found);
				return;
			}
			case 'CallExpression': {
				const callee = unwrapAll(value.callee);
				const args = Array.isArray(value.arguments) ? value.arguments : [];
				const inPlace = getArgsInPlace(callee, args);
				if (isNode(callee) && callee.type === 'MemberExpression') {
					findGiven(callee.object, isGiven || !keepsItems(callee), found);
					findGiven(callee.property, isGiven, found);
				} else {
					findGiven(callee, isGiven, found);
				}
				for (const arg of args) {
					findGiven(arg, isGiven || !inPlace.includes(arg), found);
				}
				return;
			}
		}
	}
	for (const [key, child] of Object.entries(value)) {
		if (key !== 'parent') {
			findGiven(child, isGiven, found);
		}
	}
}

/**
 * The arguments of a call that the result has as they are, or has what they return.
 *
 * The callback of `map` is the first argument, or the second one (`React.Children.map(children, callback)`). An element in
 * the callback of `filter` is rendered nowhere, and is taken for one of `map`, as it is where the block is read
 * (`detectBlockBehavior` of `@markuplint/astro-parser`).
 *
 * `calls.rs` of the crate `markuplint-jsx-parser` reads the same for JSX, but for `filter`, and with the functions of React.
 */
function getArgsInPlace(callee: unknown, args: readonly unknown[]): readonly unknown[] {
	switch (getMethodName(callee)) {
		case 'filter':
		case 'flatMap':
		case 'map': {
			return [args.slice(0, 2).find(arg => isCallback(arg))];
		}
		case 'concat': {
			return args;
		}
		case 'fill': {
			// `Array(3).fill(<br />)`
			return args.slice(0, 1);
		}
		case 'all': {
			// For the items of a list that each have to be waited for: `items.map(async item => <li />)`
			return isObjectOf(callee, 'Promise') ? args : [];
		}
		case 'of': {
			return isObjectOf(callee, 'Array') ? args : [];
		}
		case 'reduce':
		case 'reduceRight': {
			// The second one is what the list starts from, whatever the callback is
			return args.slice(isCallback(args[0]) ? 0 : 1, 2);
		}
		case 'from': {
			if (!isObjectOf(callee, 'Array')) {
				return [];
			}
			// Without a callback, the result has the items of the first one
			return args.length === 1 ? args : args.slice(1, 2).filter(arg => isCallback(arg));
		}
		default: {
			return [];
		}
	}
}

/** Whether what is called is a method of the object of that name: `Promise.all` */
function isObjectOf(callee: unknown, name: string): boolean {
	const object = isNode(callee) ? callee.object : null;
	return isNode(object) && object.type === 'Identifier' && object.name === name;
}

/** The methods of an array whose result has the items as they are, or is one of them */
const METHODS_KEEPING_ITEMS: ReadonlySet<string> = new Set([
	'at',
	'concat',
	'fill',
	'filter',
	'find',
	'findLast',
	'flat',
	'reverse',
	'slice',
	'sort',
	'toReversed',
	'toSorted',
]);

/**
 * Whether what is written before the name of a method is rendered as it is when the method is called: the items of a list,
 * or a function in an object that is written there (`{ a: () => <b /> }[key]()`).
 */
function keepsItems(callee: ESTreeNode): boolean {
	const method = getMethodName(callee);
	const object = unwrapAll(callee.object);
	return (
		(method !== null && METHODS_KEEPING_ITEMS.has(method)) || (isNode(object) && object.type === 'ObjectExpression')
	);
}

/** The name of the method that is called. What a private method (`this.#map`) or `a[map]` is is not told. */
function getMethodName(callee: unknown): string | null {
	return isNode(callee) &&
		callee.type === 'MemberExpression' &&
		callee.computed !== true &&
		isNode(callee.property) &&
		callee.property.type === 'Identifier' &&
		typeof callee.property.name === 'string'
		? callee.property.name
		: null;
}

/** Whether an argument is a function that is written there, or one of two (`a ? b => <b /> : c => <i />`) */
function isCallback(arg: unknown): boolean {
	const node = unwrapAll(arg);
	return (
		isFunction(node) ||
		(isNode(node) &&
			node.type === 'ConditionalExpression' &&
			isCallback(node.consequent) &&
			isCallback(node.alternate))
	);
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
	return (
		isNode(node) &&
		(node.type === 'ArrowFunctionExpression' || (node.type === 'FunctionExpression' && node.generator !== true))
	);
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
 * name (`this.#map`), or `items[map]`, does with a callback is not told.
 */
function isMap(callee: unknown): boolean {
	return (
		isNode(callee) &&
		callee.type === 'MemberExpression' &&
		callee.computed !== true &&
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

/** An expression without the parentheses around it, and without what only TypeScript, or `?.`, has a node for */
function unwrapAll(node: unknown): unknown {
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

function isNode(value: unknown): value is ESTreeNode {
	return typeof value === 'object' && value !== null && 'type' in value && typeof value.type === 'string';
}
