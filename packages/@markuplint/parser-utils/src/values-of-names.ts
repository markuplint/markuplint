import type { ESTreeNode } from './estree.js';

import { isFragment, isMap, isNode, unwrapAll } from './estree.js';

/** What a variable may have at a place */
interface State {
	/** The expressions that give its value. None when they are not told */
	readonly values: readonly unknown[];
	/** Those of `values` that a condition has put into another one already (`if (a) { b = <li>{b}</li>; }`), when `a` is false */
	readonly leftByWrappers: readonly unknown[];
	/** Whether the values have the one before in them (`b = <li>{b}</li>`) */
	readonly isWrapper: boolean;
}

const NOTHING: State = { values: [], leftByWrappers: [], isWrapper: false };

interface Variable {
	state: State;
	/** What it has where its scope ends, which is what a function that is called later finds */
	last: State | null;
	/** The function that declares it */
	readonly owner: object;
}

interface Scope {
	readonly variables: Map<unknown, Variable>;
	readonly outer: Scope | null;
	readonly owner: object;
}

/** What a piece of code leaves in the variables that it writes */
type Written = ReadonlyMap<Variable, State>;

interface Run {
	readonly kind: 'branch' | 'function' | 'label' | 'loop' | 'switch';
	/** Those of a statement with a label, or of a loop that has some */
	readonly labels: readonly unknown[];
	/** What the variables that it has written had before */
	readonly before: Map<Variable, State>;
	/** What is there where a `break`, a `continue` or a `return` leaves it */
	readonly exits: Written[];
	readonly outer: Run | null;
}

/** No code that writes anything: the condition is false, or the loop has no turn */
const NOT_RUN: Written = new Map();

/**
 * Reads what the variables of a piece of code have where their names are, one statement after another as they run: a
 * condition may be true or false, and what `return` leaves does not go on. What is not told is left out, so that the answer
 * may lack a value, but has none that the variable does not have there. The exception is a function: it is taken to be called
 * where the variables have their last values.
 *
 * A method that changes an array, and an object that is changed by another name, are not looked for. A variable whose
 * property is written (`a.b = c`) is not told.
 *
 * @param code - The syntax tree
 * @returns What gives the expressions that an identifier of the code may stand for. One that takes a part of a value
 *   (`const { a } = b`) is a `MemberExpression` that is not in the tree
 */
export function readValuesOfNames(code: unknown): (identifier: ESTreeNode) => readonly unknown[] {
	const places = new NameReader().read(code);
	return identifier => {
		const found = places.get(identifier) ?? [];
		return [...new Set(found.flatMap(place => ('owner' in place ? (place.last ?? place.state) : place).values))];
	};
}

class NameReader {
	readonly #places = new Map<ESTreeNode, (State | Variable)[]>();
	#scope: Scope = { variables: new Map(), outer: null, owner: this };
	#run: Run = { kind: 'function', labels: [], before: new Map(), exits: [], outer: null };
	/** What a function that is called where it is written is given */
	readonly #args = new Map<unknown, readonly unknown[]>();
	/** All that the variables have had in the block of each `try` that the code is in, which may be left at any place */
	readonly #tries: Map<Variable, Set<State>>[] = [];
	/** The labels of the statement that is visited next */
	#labels: readonly unknown[] = [];
	/** Whether a `return` or the like is before the code */
	#isLeft = false;
	#isInLoop = false;

	read(code: unknown) {
		this.#visit(code);
		return this.#places;
	}

	#visit(value: unknown): void {
		if (Array.isArray(value)) {
			for (const item of value) {
				this.#visit(item);
			}
			return;
		}
		if (typeof value !== 'object' || value === null) {
			return;
		}
		if (!isNode(value) || !this.#visitNode(value)) {
			for (const [key, child] of Object.entries(value)) {
				if (key !== 'parent') {
					this.#visit(child);
				}
			}
		}
	}

	/** @returns `false` for a node that is nothing but what it holds */
	#visitNode(node: ESTreeNode): boolean {
		switch (node.type) {
			case 'ClassDeclaration':
			case 'ClassExpression': {
				return true;
			}
			case 'JSXElement': {
				return !isFragment(node);
			}
			case 'CallExpression': {
				this.#readArgs(node);
				return false;
			}
			case 'Identifier': {
				this.#refer(node);
				return true;
			}
			case 'ArrowFunctionExpression':
			case 'FunctionDeclaration':
			case 'FunctionExpression': {
				this.#visitFunction(node);
				return true;
			}
			case 'BlockStatement': {
				this.#inScope(node.body, () => this.#visit(node.body));
				return true;
			}
			case 'VariableDeclaration': {
				for (const declarator of Array.isArray(node.declarations) ? node.declarations : []) {
					this.#visit(declarator.init);
					// `var a;` does not change it
					if (declarator.init || node.kind !== 'var') {
						this.#bind(declarator.id, declarator.init ?? undefined);
					}
				}
				return true;
			}
			case 'AssignmentExpression': {
				this.#visitAssignment(node);
				return true;
			}
			case 'ConditionalExpression':
			case 'IfStatement': {
				this.#visit(node.test);
				this.#join([
					...this.#try(() => this.#visit(node.consequent)),
					...this.#try(() => this.#visit(node.alternate)),
				]);
				return true;
			}
			case 'LogicalExpression': {
				this.#visit(node.left);
				this.#join([...this.#try(() => this.#visit(node.right)), NOT_RUN]);
				return true;
			}
			case 'DoWhileStatement':
			case 'ForInStatement':
			case 'ForOfStatement':
			case 'ForStatement':
			case 'WhileStatement': {
				this.#visitLoop(node);
				return true;
			}
			case 'SwitchStatement': {
				this.#visitSwitch(node);
				return true;
			}
			case 'TryStatement': {
				this.#visitTry(node);
				return true;
			}
			case 'LabeledStatement': {
				const labels = [...this.#labels, isNode(node.label) ? node.label.name : null];
				this.#labels = labels;
				this.#join(this.#try(() => this.#visit(node.body), 'label', { labels }));
				this.#labels = [];
				return true;
			}
			case 'BreakStatement':
			case 'ContinueStatement': {
				const isBreak = node.type === 'BreakStatement';
				const label = isNode(node.label) ? node.label.name : null;
				this.#leave(run =>
					label === null
						? run.kind === 'loop' || (isBreak && run.kind === 'switch')
						: run.kind === (isBreak ? 'label' : 'loop') && run.labels.includes(label),
				);
				return true;
			}
			case 'ReturnStatement':
			case 'ThrowStatement': {
				this.#visit(node.argument);
				if (node.type === 'ReturnStatement') {
					this.#leave(run => run.kind === 'function');
				}
				this.#isLeft = true;
				return true;
			}
			default: {
				return false;
			}
		}
	}

	#visitFunction(fn: ESTreeNode) {
		// It may be called where it is written, or not at all
		const written = this.#try(() => {
			const isBlock = isNode(fn.body) && fn.body.type === 'BlockStatement';
			const statements = isBlock ? (fn.body as ESTreeNode).body : fn.body;
			this.#inScope(
				statements,
				() => {
					if (fn.type === 'FunctionExpression' && isNode(fn.id)) {
						this.#declare(fn.id.name, [fn]);
					}
					const args = this.#args.get(fn);
					for (const [i, param] of (Array.isArray(fn.params) ? fn.params : []).entries()) {
						this.#declareNamesOf(param);
						this.#bind(param, args?.[i]);
					}
					this.#visit(statements);
				},
				fn,
			);
		}, 'function');
		this.#join([...written, NOT_RUN]);
	}

	/** Finds what is given to a function that is written in a call: `<b />` for the `a` of `[<b />].map(a => a)` */
	#readArgs({ callee, arguments: args }: ESTreeNode) {
		const called = unwrapAll(callee);
		if (!isNode(called) || !Array.isArray(args)) {
			return;
		}
		if (isMap(called)) {
			const place = args.findIndex(arg => isFunction(unwrapAll(arg)));
			// `React.Children.map(children, callback)`
			this.#args.set(unwrapAll(args[place]), [takePart(place === 0 ? called.object : args[0], null)]);
		} else if (isFunction(called)) {
			const spread = args.findIndex(arg => isNode(arg) && arg.type === 'SpreadElement');
			this.#args.set(called, spread === -1 ? args : args.slice(0, spread));
		}
	}

	#visitAssignment({ left, operator, right }: ESTreeNode) {
		const target = unwrapAll(left);
		switch (operator) {
			// An element is not falsy, so `&&=` replaces it
			case '&&=':
			case '=': {
				this.#visit(right);
				this.#bind(target, right);
				return;
			}
			case '??=':
			case '||=': {
				this.#join([
					...this.#try(() => {
						this.#visit(right);
						this.#bind(target, right);
					}),
					NOT_RUN,
				]);
				return;
			}
			default: {
				this.#visit(right);
				this.#bind(target);
			}
		}
	}

	#visitLoop(node: ESTreeNode) {
		const labels = this.#labels;
		this.#labels = [];
		this.#inScope([node.init, node.left], () => {
			this.#visit(node.init);
			this.#visit(node.right);
			const turn = () => {
				if (node.type !== 'DoWhileStatement') {
					this.#visit(node.test);
				}
				if (isNode(node.left)) {
					const names =
						node.left.type === 'VariableDeclaration' && Array.isArray(node.left.declarations)
							? node.left.declarations[0]?.id
							: node.left;
					this.#bind(names, node.type === 'ForOfStatement' ? takePart(node.right, null) : undefined);
				}
				this.#visit(node.body);
				this.#visit(node.update);
				if (node.type === 'DoWhileStatement') {
					this.#visit(node.test);
				}
			};
			const isOutermost = !this.#isInLoop;
			this.#isInLoop = true;
			this.#join([
				...this.#try(turn, 'loop', { labels }),
				...(node.type === 'DoWhileStatement' ? [] : [NOT_RUN]),
			]);
			if (isOutermost) {
				// A name in it finds what the turn before has left as well. Twice is enough for that, and not for each loop in
				// another one, which would double the time with each of them
				for (const [variable, { values }] of this.#try(turn, 'loop', { labels }).flatMap(end => [...end])) {
					this.#write(variable, { ...variable.state, values: unite([variable.state.values, values]) });
				}
				this.#isInLoop = false;
			}
		});
	}

	#visitSwitch(node: ESTreeNode) {
		this.#visit(node.discriminant);
		const cases = (Array.isArray(node.cases) ? node.cases : []).filter(isNode);
		this.#inScope(
			cases.flatMap(({ consequent }) => consequent),
			() => {
				const ends: Written[] = [];
				let previous: readonly Written[] = [];
				for (const { test, consequent } of cases) {
					this.#visit(test);
					const exits: Written[] = [];
					// The case before goes on into this one when it has no `break`
					previous = this.#try(
						() => {
							this.#join([...previous, NOT_RUN]);
							this.#visit(consequent);
						},
						'switch',
						{ exits },
					);
					ends.push(...exits);
				}
				const hasDefault = cases.some(({ test }) => !test);
				this.#join([...ends, ...previous, ...(hasDefault ? [] : [NOT_RUN])]);
			},
		);
	}

	#visitTry({ block, handler, finalizer }: ESTreeNode) {
		const had = new Map<Variable, Set<State>>();
		this.#tries.push(had);
		const ends = this.#try(() => this.#visit(block));
		this.#tries.pop();
		if (isNode(handler)) {
			const { param, body } = handler;
			ends.push(
				...this.#try(() => {
					// What is thrown may leave the block anywhere
					this.#join([NOT_RUN, ...toWritten(had)]);
					this.#inScope([], () => {
						this.#declareNamesOf(param);
						this.#visit(body);
					});
				}),
			);
		}
		this.#join(ends);
		const isLeft = this.#isLeft;
		this.#visit(finalizer);
		this.#isLeft ||= isLeft;
	}

	/**
	 * Runs a piece of code, and puts the variables back.
	 *
	 * @param run - Visits the code
	 * @param kind - What ends in it
	 * @param options - The other properties of the run. `exits` gets what is there where the code leaves it, instead of the
	 *   result
	 * @returns What it leaves in the variables at each of its ends. None when it does not go on
	 */
	#try(
		run: () => void,
		kind: Run['kind'] = 'branch',
		{ exits, labels = [] }: Partial<Pick<Run, 'exits' | 'labels'>> = {},
	): Written[] {
		const wasLeft = this.#isLeft;
		const current: Run = { kind, labels, before: new Map(), exits: exits ?? [], outer: this.#run };
		this.#run = current;
		this.#isLeft = false;
		run();
		const ends = this.#isLeft ? [] : [readWritten(current)];
		for (const [variable, state] of current.before) {
			variable.state = state;
		}
		this.#run = current.outer!;
		this.#isLeft = wasLeft;
		return exits ? ends : [...ends, ...current.exits];
	}

	/** Goes on with what is there at any of the ends */
	#join(ends: readonly Written[]) {
		if (ends.length === 0) {
			this.#isLeft = true;
			return;
		}
		for (const variable of new Set(ends.flatMap(end => [...end.keys()]))) {
			const states = ends.map(end => end.get(variable) ?? variable.state);
			this.#write(variable, joinStates(variable.state, [...new Set(states)]));
		}
	}

	/** @param isEnd - Whether a run is the one that ends */
	#leave(isEnd: (run: Run) => boolean) {
		const left = new Map<Variable, State>();
		for (let run: Run | null = this.#run; run; run = run.outer) {
			for (const variable of run.before.keys()) {
				left.set(variable, variable.state);
			}
			if (isEnd(run)) {
				run.exits.push(left);
				break;
			}
			if (run.kind === 'function') {
				break;
			}
		}
		this.#isLeft = true;
	}

	#write(variable: Variable, state: State) {
		if (!this.#run.before.has(variable)) {
			this.#run.before.set(variable, variable.state);
		}
		variable.state = state;
		for (const had of this.#tries) {
			const states = had.get(variable) ?? new Set();
			had.set(variable, states.add(state));
		}
	}

	#inScope(statements: unknown, visit: () => void, owner = this.#scope.owner) {
		const outer = this.#scope;
		this.#scope = { variables: new Map(), outer, owner };
		for (const statement of Array.isArray(statements) ? statements : [statements]) {
			if (!isNode(statement)) {
				continue;
			}
			switch (statement.type) {
				case 'ClassDeclaration':
				case 'FunctionDeclaration': {
					if (isNode(statement.id)) {
						this.#declare(statement.id.name, [statement]);
					}
					break;
				}
				case 'VariableDeclaration': {
					if (statement.kind !== 'var') {
						for (const { id } of Array.isArray(statement.declarations) ? statement.declarations : []) {
							this.#declareNamesOf(id);
						}
					}
				}
			}
		}
		if (owner !== outer.owner) {
			this.#declareVars(statements);
		}
		visit();
		for (const variable of this.#scope.variables.values()) {
			variable.last = variable.state;
		}
		this.#scope = outer;
	}

	/** Declares what `var` declares anywhere in a function */
	#declareVars(value: unknown): void {
		if (Array.isArray(value)) {
			for (const item of value) {
				this.#declareVars(item);
			}
			return;
		}
		if (typeof value !== 'object' || value === null) {
			return;
		}
		if (isNode(value)) {
			if (/Function|^Class|^JSX/.test(value.type)) {
				return;
			}
			if (value.type === 'VariableDeclaration' && value.kind === 'var' && Array.isArray(value.declarations)) {
				for (const { id } of value.declarations) {
					this.#declareNamesOf(id);
				}
			}
		}
		for (const [key, child] of Object.entries(value)) {
			if (key !== 'parent') {
				this.#declareVars(child);
			}
		}
	}

	#declareNamesOf(pattern: unknown) {
		for (const { name } of namesOf(pattern)) {
			this.#declare(name, []);
		}
	}

	#declare(name: unknown, values: readonly unknown[]) {
		const { variables, owner } = this.#scope;
		if (!variables.has(name)) {
			variables.set(name, { state: { ...NOTHING, values }, last: null, owner });
		}
	}

	#find(name: unknown): Variable | null {
		for (let scope: Scope | null = this.#scope; scope; scope = scope.outer) {
			const variable = scope.variables.get(name);
			if (variable) {
				return variable;
			}
		}
		return null;
	}

	#refer(identifier: ESTreeNode) {
		const variable = this.#find(identifier.name);
		if (!variable) {
			return;
		}
		const places = this.#places.get(identifier) ?? [];
		this.#places.set(identifier, places);
		places.push(variable.owner === this.#scope.owner ? variable.state : variable);
	}

	/**
	 * Gives a value to the names of a pattern.
	 *
	 * @param target - What is on the left side
	 * @param value - The expression of the value, none when it is not told
	 */
	#bind(target: unknown, value?: unknown): void {
		if (!isNode(target)) {
			return;
		}
		switch (target.type) {
			case 'Identifier': {
				this.#set(target.name, value === undefined ? [] : [value]);
				return;
			}
			case 'AssignmentPattern': {
				this.#visit(target.right);
				if (isNode(target.left) && target.left.type === 'Identifier') {
					this.#set(target.left.name, value === undefined ? [target.right] : [value, target.right]);
				} else {
					this.#bind(target.left, value ?? target.right);
				}
				return;
			}
			case 'ArrayPattern': {
				for (const [i, item] of (Array.isArray(target.elements) ? target.elements : []).entries()) {
					this.#bind(item, value === undefined ? undefined : takePart(value, String(i)));
				}
				return;
			}
			case 'ObjectPattern': {
				for (const property of Array.isArray(target.properties) ? target.properties : []) {
					if (isNode(property) && property.type === 'Property') {
						const part = value === undefined ? undefined : takePart(value, getKey(property));
						this.#bind(property.value, part);
					} else {
						this.#bind(property);
					}
				}
				return;
			}
			case 'RestElement': {
				this.#bind(target.argument);
				return;
			}
			case 'MemberExpression': {
				let object = target.object;
				while (isNode(object) && object.type === 'MemberExpression') {
					object = object.object;
				}
				if (isNode(object) && object.type === 'Identifier') {
					this.#set(object.name, []);
				}
			}
		}
	}

	#set(name: unknown, values: readonly unknown[]) {
		const variable = this.#find(name);
		if (variable) {
			const isWrapper = values.some(value => hasName(value, name));
			this.#write(variable, { values, leftByWrappers: [], isWrapper });
		}
	}
}

/** Each of the states once, in as few pieces as the variable with the most of them has */
function toWritten(had: ReadonlyMap<Variable, ReadonlySet<State>>): readonly Written[] {
	const written: Map<Variable, State>[] = [];
	for (const [variable, states] of had) {
		for (const [i, state] of [...states].entries()) {
			written[i] ??= new Map();
			written[i].set(variable, state);
		}
	}
	return written;
}

/** What the variables that a run has written have now */
function readWritten({ before }: Run): Written {
	return new Map([...before.keys()].map(variable => [variable, variable.state] as const));
}

/**
 * @param before - What the variable has before the ends part
 * @param states - What it has at each of the ends
 */
function joinStates(before: State, states: readonly State[]): State {
	const [first, ...others] = states;
	if (first && others.length === 0) {
		return first;
	}
	const wrappers = states.filter(state => state !== before && state.isWrapper);
	const rest = states.filter(state => !wrappers.includes(state));
	if (wrappers.length === 0) {
		return {
			values: unite(rest.map(({ values }) => values)),
			leftByWrappers: unite(rest.map(({ leftByWrappers }) => leftByWrappers)),
			isWrapper: false,
		};
	}
	// `if (a) { row = <li>{row}</li>; }` leaves the value before it as it is when `a` is false, but with a second one, one of
	// the two may always be around it
	const left = unite(rest.map(({ values }) => values)).filter(value => !before.leftByWrappers.includes(value));
	return {
		values: unite([left, ...wrappers.map(({ values }) => values)]),
		leftByWrappers: left,
		isWrapper: rest.length === 0,
	};
}

function unite([first = [], ...others]: readonly (readonly unknown[])[]): readonly unknown[] {
	const more = others.flat().filter(value => !first.includes(value));
	return more.length === 0 ? first : [...first, ...new Set(more)];
}

/** `value[key]`, where `null` is a key that is not told */
function takePart(value: unknown, key: string | null): ESTreeNode {
	return {
		type: 'MemberExpression',
		object: value,
		computed: true,
		property: key === null ? { type: 'Identifier' } : { type: 'Literal', value: key },
	};
}

/**
 * The name of a property, for a property of an object or a pattern, or for `a.b` and `a[b]`.
 *
 * @param node - The node that has the name
 * @returns `null` when the code computes it
 */
export function getKey(node: ESTreeNode): string | null {
	const key = node.type === 'MemberExpression' ? node.property : node.key;
	if (!isNode(key)) {
		return null;
	}
	if (key.type === 'Literal') {
		return String(key.value);
	}
	return !node.computed && typeof key.name === 'string' ? key.name : null;
}

function isFunction(node: unknown): boolean {
	return isNode(node) && (node.type === 'ArrowFunctionExpression' || node.type === 'FunctionExpression');
}

function namesOf(pattern: unknown): readonly ESTreeNode[] {
	if (!isNode(pattern)) {
		return [];
	}
	switch (pattern.type) {
		case 'Identifier': {
			return [pattern];
		}
		case 'AssignmentPattern': {
			return namesOf(pattern.left);
		}
		case 'Property': {
			return namesOf(pattern.value);
		}
		case 'RestElement': {
			return namesOf(pattern.argument);
		}
		default: {
			const items = pattern.elements ?? pattern.properties;
			return Array.isArray(items) ? items.flatMap(item => namesOf(item)) : [];
		}
	}
}

function hasName(value: unknown, name: unknown): boolean {
	if (Array.isArray(value)) {
		return value.some(item => hasName(item, name));
	}
	if (typeof value !== 'object' || value === null) {
		return false;
	}
	if (isNode(value) && value.type === 'Identifier' && value.name === name) {
		return true;
	}
	return Object.entries(value).some(([key, child]) => key !== 'parent' && hasName(child, name));
}
