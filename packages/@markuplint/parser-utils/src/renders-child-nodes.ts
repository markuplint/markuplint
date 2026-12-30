import type { ESTreeNode } from './estree.js';
import type { MLASTPreprocessorSpecificBlock } from '@markuplint/ml-ast';

import { getMethodName, isFragment, isMap, isNode, unwrapAll } from './estree.js';
import { getKey, readValuesOfNames } from './values-of-names.js';

type RendersChildNodes = MLASTPreprocessorSpecificBlock['rendersChildNodes'];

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
 * A promise is taken for what it gives, as a language that reads this waits for it (`items.map(async item => <b />)`). What
 * is before `&&` is rendered when it is falsy (`0`). It is before every element of its side, and is not looked at:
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
		case 'AwaitExpression': {
			return rendersOnlyElements(expression.argument);
		}
		case 'CallExpression': {
			const list = getListOfCall(expression);
			if (list) {
				return rendersOnlyElements(list);
			}
			const fn = getFunctionOfCall(expression);
			return isFunction(fn) && getResults(fn).every(rendersOnlyElements);
		}
	}
	return false;
}

/**
 * Whether the elements that an expression renders are those that a callback of `map` makes for each item of a list, so that
 * a render has any number of them. Of an expression that chooses, the first branch that an element is written in tells it.
 *
 * @param expression - The syntax tree of the expression, in which `JSXElement` and `JSXFragment` are the elements
 * @returns `true` for `items.map(item => <li />)`, and for one in a condition, or that is waited for, filtered or sorted
 */
export function rendersLoop(expression: unknown): boolean {
	const node = unwrapAll(expression);
	if (!isNode(node)) {
		return false;
	}
	const isFirstLoop = (branches: unknown) =>
		rendersLoop(Array.isArray(branches) ? branches.find(branch => holdsElement(branch)) : null);
	switch (node.type) {
		case 'ArrayExpression': {
			return isFirstLoop(node.elements);
		}
		case 'AwaitExpression': {
			return rendersLoop(node.argument);
		}
		case 'ConditionalExpression': {
			return isFirstLoop([node.consequent, node.alternate]);
		}
		case 'LogicalExpression': {
			return node.operator === '&&' ? rendersLoop(node.right) : isFirstLoop([node.left, node.right]);
		}
		case 'CallExpression': {
			const list = getListOfCall(node);
			if (list) {
				return rendersLoop(list);
			}
			const fn = getFunctionOfCall(node);
			return isFunction(fn) && holdsElement(fn) && (isMap(unwrapAll(node.callee)) || isFirstLoop(getResults(fn)));
		}
	}
	return false;
}

/**
 * The list whose items a call gives and nothing else: `items` of `items.filter(Boolean)`, and of `Promise.all(items)`.
 *
 * @returns `null` for a call that may give anything else
 */
function getListOfCall({ callee, arguments: args }: ESTreeNode): unknown {
	const method = unwrapAll(callee);
	const name = getMethodName(method);
	if (!isNode(method) || name === null) {
		return null;
	}
	if (name === 'all' && isObjectOf(method, 'Promise')) {
		return Array.isArray(args) ? args[0] : null;
	}
	// These two put other items in it
	return METHODS_KEEPING_ITEMS.has(name) && name !== 'concat' && name !== 'fill' ? method.object : null;
}

/** The function whose results a call gives: the callback of `map`, or one that is called where it is written */
function getFunctionOfCall({ callee, arguments: args }: ESTreeNode): unknown {
	const called = unwrapAll(callee);
	return isMap(called) && Array.isArray(args) ? args.map(unwrapAll).find(isFunction) : called;
}

/**
 * Which of the elements that are written in an expression are not known to be rendered where the expression is, for a
 * language that writes them in JavaScript as JSX does:
 *
 * - Those that are given to code that may render something around them, or render them in another place: that of
 *   `wrap(<b />)`, of `t("a", { b: x => <b>{x}</b> })` and of a tagged template.
 * - Those that are not given to anything, and are written where the expression renders nothing, so that another part of it
 *   may render them in an element of its own, or none does: in the default of a parameter (`({ icon = <b /> }) => <li>{icon}</li>`), in a computed key, in a class,
 *   and in the statements of a function but for what it returns or yields.
 *
 * A call that is known to have them in its result as they are gives them to none: `map` and the like for what the callback
 * makes, a function that is called where it is written, and a method of an array that only chooses or orders its items.
 *
 * An element that the expression renders by a name is one that it renders, whether the name is that of a variable
 * (`const row = <b />; return row;`), of a parameter or of a function (`return row()`, `items.map(row)`).
 *
 * An element in another one is not looked at, as the other one is around it whatever the code does.
 *
 * @param expression - The syntax tree of the expression, in which `JSXElement` and `JSXFragment` are the elements
 * @returns The nodes of the elements
 */
export function findGivenElements(expression: unknown): ReadonlySet<unknown> {
	const found = new Set<unknown>();
	findGiven(expression, false, false, found);
	if (found.size > 0) {
		for (const element of findElementsByName(expression)) {
			found.delete(element);
		}
	}
	return found;
}

/**
 * @param value - A node, a list of nodes, or anything else that a node has
 * @param isGiven - Whether the elements in it are not known to be rendered in place
 * @param isResultGiven - `isGiven` of what the function around it returns
 * @param found - Gets the elements that are not
 */
function findGiven(value: unknown, isGiven: boolean, isResultGiven: boolean, found: Set<unknown>): void {
	if (Array.isArray(value)) {
		for (const item of value) {
			findGiven(item, isGiven, isResultGiven, found);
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
			case 'ArrowFunctionExpression':
			case 'FunctionDeclaration':
			case 'FunctionExpression': {
				findGiven(value.params, true, true, found);
				// The statements of it render nothing
				findGiven(value.body, isGiven || isBlock(value.body), isGiven, found);
				return;
			}
			case 'ReturnStatement':
			case 'YieldExpression': {
				findGiven(value.argument, isResultGiven, isResultGiven, found);
				return;
			}
			case 'ClassDeclaration':
			case 'ClassExpression': {
				findGiven(value.body, true, true, found);
				return;
			}
			case 'Property': {
				findGiven(value.key, true, isResultGiven, found);
				findGiven(value.value, isGiven, isResultGiven, found);
				return;
			}
			case 'NewExpression': {
				findGiven(value.arguments, true, isResultGiven, found);
				return;
			}
			case 'TaggedTemplateExpression': {
				findGiven(value.tag, isGiven, isResultGiven, found);
				findGiven(value.quasi, true, isResultGiven, found);
				return;
			}
			case 'CallExpression': {
				const callee = unwrapAll(value.callee);
				const args = Array.isArray(value.arguments) ? value.arguments : [];
				const inPlace = getArgsInPlace(callee, args);
				if (isNode(callee) && callee.type === 'MemberExpression') {
					findGiven(callee.object, isGiven || !keepsItems(callee), isResultGiven, found);
					findGiven(callee.property, isGiven, isResultGiven, found);
				} else {
					findGiven(callee, isGiven, isResultGiven, found);
				}
				for (const arg of args) {
					findGiven(arg, isGiven || !inPlace.includes(arg), isResultGiven, found);
				}
				return;
			}
		}
	}
	for (const [key, child] of Object.entries(value)) {
		if (key !== 'parent') {
			findGiven(child, isGiven, isResultGiven, found);
		}
	}
}

/** How many parts of parts are taken (`a.b.c[0]`). A name that is a part of itself (`a = a.b`) has no end */
const MAX_PARTS = 8;

/** How many different parts of one value are taken: a name that is several parts of itself (`a = a.b || a.c`) has any number */
const MAX_PARTS_OF_A_VALUE = 16;

/**
 * The elements that an expression renders, those that it renders by the name of a variable or of a function included
 * ({@link readValuesOfNames}). What is not told is left out: an element that is given to code, and what is in an object that
 * is changed.
 */
function findElementsByName(expression: unknown): ReadonlySet<unknown> {
	const elements = new Set<unknown>();
	const read = new Map<unknown, Set<string>>();
	const valuesOf = readValuesOfNames(expression);
	const isNameOfFunction = (value: unknown) =>
		isNode(value) &&
		value.type === 'Identifier' &&
		valuesOf(value).some(fn => isFunction(fn) || (isNode(fn) && fn.type === 'FunctionDeclaration'));

	// What a name has can be another name, any number of times, so this is no recursion. The keys are of the part that is taken
	// of the value, the outermost first: `null` is one that is not told
	const pending: (readonly [value: unknown, keys: readonly (string | null)[]])[] = [[expression, []]];
	const visit = (values: unknown, keys: readonly (string | null)[]) => {
		for (const value of Array.isArray(values) ? values : [values]) {
			pending.push([value, keys]);
		}
	};

	for (let next = pending.pop(); next; next = pending.pop()) {
		const [value, keys] = next;
		const node = unwrapAll(value);
		if (!isNode(node)) {
			continue;
		}
		// A name can be in its own value (`a = b; b = a`)
		const readKeys = read.get(node) ?? new Set();
		const keysAsText = JSON.stringify(keys);
		if (readKeys.has(keysAsText) || readKeys.size >= MAX_PARTS_OF_A_VALUE) {
			continue;
		}
		read.set(node, readKeys.add(keysAsText));
		const [key, ...restOfKeys] = keys;
		switch (node.type) {
			case 'JSXElement':
			case 'JSXFragment': {
				if (key === undefined) {
					elements.add(node);
					if (isFragment(node)) {
						visit(node.children, []);
					}
				}
				break;
			}
			case 'JSXExpressionContainer': {
				visit(node.expression, []);
				break;
			}
			case 'Identifier': {
				visit(valuesOf(node), keys);
				break;
			}
			case 'ArrowFunctionExpression':
			case 'FunctionDeclaration':
			case 'FunctionExpression': {
				visit([...getResults(node), ...(node.generator ? findYielded(node.body) : [])], keys);
				break;
			}
			case 'ArrayExpression': {
				const items = Array.isArray(node.elements) ? node.elements : [];
				const spread = items.findIndex(item => isNode(item) && item.type === 'SpreadElement');
				if (key === undefined) {
					visit(items, []);
				} else if (key !== null && /^\d+$/.test(key) && (spread === -1 || Number(key) < spread)) {
					visit(items[Number(key)], restOfKeys);
				} else if (key === null || /^\d+$/.test(key)) {
					for (const item of items) {
						visit(item, isNode(item) && item.type === 'SpreadElement' ? [null, ...restOfKeys] : restOfKeys);
					}
				}
				break;
			}
			case 'ObjectExpression': {
				for (const property of Array.isArray(node.properties) ? node.properties : []) {
					if (key === undefined || !isNode(property)) {
						continue;
					}
					if (property.type === 'SpreadElement') {
						visit(property, keys);
					} else if (key === null || [key, null].includes(getKey(property))) {
						visit(property.value, restOfKeys);
					}
				}
				break;
			}
			case 'MemberExpression': {
				if (keys.length < MAX_PARTS) {
					visit(node.object, [getKey(node), ...keys]);
				}
				break;
			}
			case 'AwaitExpression':
			case 'SpreadElement': {
				visit(node.argument, keys);
				break;
			}
			case 'AssignmentExpression': {
				visit(node.right, keys);
				break;
			}
			case 'SequenceExpression': {
				visit(Array.isArray(node.expressions) ? node.expressions.at(-1) : null, keys);
				break;
			}
			case 'ConditionalExpression': {
				visit([node.consequent, node.alternate], keys);
				break;
			}
			case 'LogicalExpression': {
				// An element is not falsy
				visit(node.operator === '&&' ? node.right : [node.left, node.right], keys);
				break;
			}
			case 'CallExpression': {
				const callee = unwrapAll(node.callee);
				if (!isNode(callee)) {
					break;
				}
				// A function of an object is found as a part of it (`a.b()`), and a method of an array is none
				visit(callee, keys);
				if (callee.type !== 'MemberExpression') {
					break;
				}
				const args = Array.isArray(node.arguments) ? node.arguments : [];
				const inPlace = getArgsInPlace(callee, args, arg => isCallback(arg) || isNameOfFunction(arg));
				const method = getMethodName(callee);
				if (key === undefined) {
					visit(METHODS_KEEPING_ITEMS.has(method ?? '') ? [callee.object, ...inPlace] : inPlace, []);
					break;
				}
				if (method === 'reduce' || method === 'reduceRight') {
					visit(inPlace, keys);
					break;
				}
				if (METHODS_GIVING_AN_ITEM.has(method ?? '')) {
					visit(callee.object, [null, ...keys]);
					break;
				}
				if (key !== null && !/^\d+$/.test(key)) {
					// The `length` of a list, or a method of it
					break;
				}
				if (METHODS_KEEPING_ITEMS.has(method ?? '')) {
					visit(callee.object, [null, ...restOfKeys]);
				}
				// What is given is an item, or is a list whose items are those of the result
				if (method !== 'all') {
					visit(inPlace, restOfKeys);
				}
				if (method !== 'map') {
					visit(inPlace, [null, ...restOfKeys]);
				}
				break;
			}
		}
	}
	return elements;
}

/**
 * The arguments of a call that the result has as they are, or has what they return.
 *
 * The callback of `map` is the first argument, or the second one (`React.Children.map(children, callback)`).
 *
 * `isFunctionOfCall` tells which arguments are functions, for a reader that knows what the names stand for.
 *
 * `calls.rs` of the crate `markuplint-jsx-parser` reads the same for JSX, with the functions of React as well.
 */
function getArgsInPlace(
	callee: unknown,
	args: readonly unknown[],
	isFunctionOfCall: (arg: unknown) => boolean = isCallback,
): readonly unknown[] {
	switch (getMethodName(callee)) {
		case 'flatMap':
		case 'map': {
			return [args.slice(0, 2).find(arg => isFunctionOfCall(arg))];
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
			return args.slice(isFunctionOfCall(args[0]) ? 0 : 1, 2);
		}
		case 'from': {
			if (!isObjectOf(callee, 'Array')) {
				return [];
			}
			// Without a callback, the result has the items of the first one
			return args.length === 1 ? args : args.slice(1, 2).filter(arg => isFunctionOfCall(arg));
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

/** Those of {@link METHODS_KEEPING_ITEMS} whose result is one of the items */
const METHODS_GIVING_AN_ITEM: ReadonlySet<string> = new Set(['at', 'find', 'findLast']);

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
	return isBlock(body) ? findReturned(body) : [body];
}

function isBlock(node: unknown): boolean {
	return isNode(node) && node.type === 'BlockStatement';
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

/** What the `yield` of a function give, but for those of a function in it */
function findYielded(value: unknown): readonly unknown[] {
	if (Array.isArray(value)) {
		return value.flatMap(findYielded);
	}
	if (typeof value !== 'object' || value === null || (isNode(value) && /Function|^Class|^JSX/.test(value.type))) {
		return [];
	}
	return [
		...(isNode(value) && value.type === 'YieldExpression' ? [value.argument] : []),
		...Object.entries(value).flatMap(([key, child]) => (key === 'parent' ? [] : findYielded(child))),
	];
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
