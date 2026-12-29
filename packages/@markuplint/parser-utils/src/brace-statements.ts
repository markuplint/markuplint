import type { StatementEvent } from './types.js';

type Language = 'js' | 'php';

/** A word (a variable of PHP has its `$`), a mark, or what is a value by itself: a string, a property */
type CodeToken = {
	readonly kind: 'word' | 'mark' | 'value';
	readonly text: string;
	readonly start: number;
	readonly end: number;
};

const CLOSE_OF: Readonly<Record<string, string>> = { '(': ')', '[': ']', '{': '}' };
const OPEN_OF: Readonly<Record<string, string>> = { ')': '(', ']': '[', '}': '{' };

const LOOPS: ReadonlySet<string> = new Set(['for', 'while', 'foreach']);

/** The statements of PHP that have a form with a colon and an end of their own name */
const WITH_COLON: ReadonlySet<string> = new Set(['if', 'for', 'while', 'foreach', 'switch', 'declare']);

/** The methods that call the function given to them for each of the items, there and then */
const LOOP_METHODS: ReadonlySet<string> = new Set(['forEach', 'map', 'each']);

/**
 * The names, in lower case, of the other methods that call the function given to them there and then, and render nothing
 * around what it renders. They are the ones of an array of JavaScript, and of the collections that have the same names.
 *
 * @see https://tc39.es/ecma262/#sec-properties-of-the-array-prototype-object
 */
const METHODS_CALLING_IN_PLACE: ReadonlySet<string> = new Set([
	...[...LOOP_METHODS].map(name => name.toLowerCase()),
	'every',
	'filter',
	'find',
	'findindex',
	'findlast',
	'findlastindex',
	'flatmap',
	'reduce',
	'reduceright',
	'some',
	'sort',
	'times',
	'tosorted',
]);

/**
 * The functions of PHP that do the same
 *
 * @see https://www.php.net/manual/en/ref.array.php
 * @see https://www.php.net/manual/en/ref.funchand.php
 */
const FUNCTIONS_CALLING_IN_PLACE: ReadonlySet<string> = new Set([
	'array_all',
	'array_any',
	'array_filter',
	'array_find',
	'array_find_key',
	'array_map',
	'array_reduce',
	'array_walk',
	'array_walk_recursive',
	'call_user_func',
	'call_user_func_array',
	'iterator_apply',
	'uasort',
	'uksort',
	'usort',
]);

/** The marks before a `function` that make a call of it possible where it is written: `!function () {…}()` */
const BEFORE_CALLED_FUNCTION: readonly string[] = ['!', '+', '-', '~'];

/** The words that brackets and a `{` are after, the `{` being no body of a function */
const HEADS_OF_BLOCKS: ReadonlySet<string> = new Set(['if', 'for', 'while', 'switch', 'catch', 'with']);

/** The words of PHP that brackets are after and that call nothing */
const NO_CALLS: ReadonlySet<string> = new Set([
	...WITH_COLON,
	'elseif',
	'catch',
	'function',
	'fn',
	'array',
	'list',
	'isset',
	'empty',
	'unset',
	'and',
	'or',
	'xor',
	'case',
	'return',
	'throw',
]);

/** The words of JavaScript that brackets are after and that call nothing, or nothing of the template */
const NO_CALLS_OF_JS: ReadonlySet<string> = new Set([
	'if',
	'for',
	'while',
	'switch',
	'catch',
	'with',
	'function',
	'async',
	'await',
	'return',
	'throw',
	'typeof',
	'void',
	'delete',
	'in',
	'of',
	'instanceof',
	'case',
	'yield',
	'new',
	'import',
	'super',
	'Array',
	'BigInt',
	'Boolean',
	'Date',
	'Number',
	'Object',
	'String',
	'Symbol',
	'decodeURI',
	'decodeURIComponent',
	'encodeURI',
	'encodeURIComponent',
	'isFinite',
	'isNaN',
	'parseFloat',
	'parseInt',
	'require',
]);

/** The methods of the objects of JavaScript that do not call what is given to them */
const METHODS_THAT_CALL_NOTHING: ReadonlySet<string> = new Set([
	'add',
	'assign',
	'at',
	'concat',
	'delete',
	'endsWith',
	'entries',
	'error',
	'exec',
	'fill',
	'freeze',
	'get',
	'has',
	'includes',
	'indexOf',
	'info',
	'isArray',
	'join',
	'keys',
	'lastIndexOf',
	'log',
	'match',
	'max',
	'min',
	'parse',
	'push',
	'repeat',
	'round',
	'set',
	'slice',
	'splice',
	'split',
	'startsWith',
	'stringify',
	'test',
	'unshift',
	'values',
	'warn',
]);

/** What an argument is that is no name of a function */
const NO_FUNCTION = /^(?:\d.*|true|false|null|undefined|this)$/;

/** The types of PHP that a value is changed to: `(int) ($a)` */
const CASTS: ReadonlySet<string> = new Set([
	'int',
	'integer',
	'float',
	'double',
	'string',
	'bool',
	'boolean',
	'array',
	'object',
]);

/** The words of PHP that render something, as the call of a function may */
const OUTPUTS: ReadonlySet<string> = new Set(['echo', 'print', 'include', 'include_once', 'require', 'require_once']);

const LEAVES: Readonly<Record<Language, ReadonlySet<string>>> = {
	js: new Set(['break', 'return', 'continue', 'throw']),
	php: new Set(['break', 'return', 'continue', 'throw', 'exit', 'die']),
};

/** After one of these, a `/` starts a regular expression, as an operand is expected */
const BEFORE_OPERAND: ReadonlySet<string> = new Set([
	'return',
	'typeof',
	'case',
	'in',
	'of',
	'delete',
	'void',
	'instanceof',
	'new',
	'do',
	'else',
	'throw',
	'await',
	'yield',
]);

/**
 * Reads what a code of JavaScript or PHP does to the statements that go on after the code, from the brackets in it:
 * `if (a) {`, `} else {`, `xs.forEach(x => {`, `})`, and `if ($a):`, `else:`, `endif` of PHP.
 *
 * The code is one block of a template, so it is a part of a program and not parsed as one. What starts in it is told by what is
 * before the bracket. Every bracket is told, one of a function or of an object as well, so that its end is not
 * taken for the end of a statement.
 *
 * The markup in a function is rendered where the function is called. That is where it is written for the callback of a loop
 * and for a function that is called there. A function that is given to another one (`item(() => {`), or that is kept
 * (`function item() {`, `{ item() {`), may be called inside of any element, or never, so its body is one that
 * {@link StatementEvent | givesContent}.
 *
 * What starts and ends in the code is not told, as no markup is in it. A `case` goes on in the next one unless something
 * leaves it (`break`), which is told too.
 *
 * @param code - The code between the delimiters of the block
 * @param language - The language of the code
 * @returns What the code does, in its order. An `unknown` is after the part that is understood.
 * @see https://tc39.es/ecma262/#sec-ecmascript-language-statements-and-declarations
 * @see https://www.php.net/manual/en/control-structures.alternative-syntax.php
 * @see https://www.php.net/manual/en/functions.anonymous.php
 */
export function readBraceStatements(code: string, language: Language): readonly StatementEvent[] {
	return readBraces(code, language).events;
}

/**
 * Whether a code of JavaScript or PHP renders nothing and has no part in a statement around it: `$a = 1;`. A function that
 * it calls may render something ({@link mayCallFunctionOfTemplate}).
 *
 * @param code - The code between the delimiters of the block
 * @param language - The language of the code
 * @returns `true` when nothing comes from the code
 */
export function braceCodeRendersNothing(code: string, language: Language): boolean {
	const { events, mayOutput } = readBraces(code, language);
	return events.length === 0 && !mayOutput && !mayCallFunctionOfTemplate(code, language);
}

/**
 * Whether a code calls a function that may render something in its place. In PHP any function may (`the_title()`). In
 * JavaScript it is one that the template defines around markup (`<% function item() { %><li></li><% } %>` of EJS,
 * `- function item()` with a block of Pug). Its name is one of the template, so it is not the method of an object
 * (`xs.push(a)`), but it may be given to one, which calls it (`xs.forEach(item)`), or be kept in an object or an array
 * (`items["a"]()`).
 *
 * @param code - The code between the delimiters of the block
 * @param language - The language of the code
 * @returns `true` when something may come from a function that is called
 */
export function mayCallFunctionOfTemplate(code: string, language: Language): boolean {
	const { tokens } = tokenize(code, language);
	const closeOf = pairBrackets(tokens);
	const openOf = new Map([...closeOf].map(([open, close]) => [close, open]));
	return tokens.some(({ kind, text }, index) => {
		const callee = tokens[index - 1];
		if (kind !== 'mark' || text !== '(' || !callee) {
			return false;
		}
		if (callee.kind === 'mark') {
			return callee.text === '?.' || (callee.text in OPEN_OF && !isBeforeOperand(index - 1));
		}
		const before = tokens[index - 2];
		if (before?.kind === 'word' && before.text === 'function') {
			return false;
		}
		if (language === 'php') {
			return !(callee.kind === 'word' && NO_CALLS.has(callee.text));
		}
		if (isAssigned(index - 1)) {
			return false;
		}
		if (callee.kind === 'word') {
			return !NO_CALLS_OF_JS.has(callee.text) && !(before?.kind === 'word' && before.text === 'new');
		}
		return (
			['call', 'apply', 'bind'].includes(callee.text) ||
			(!METHODS_THAT_CALL_NOTHING.has(callee.text) && isGivenName(index))
		);
	});

	/** Whether a variable gets what the call returns (`a = b.c(d)`): a function around markup returns nothing */
	function isAssigned(calleeIndex: number) {
		let first = calleeIndex;
		while (isMarkOf(tokens[first - 1], ['.', '?.'])) {
			first -= 2;
			// `a(b).c`, `a[b].c`, `a(b)[c].d`
			for (let open = openOf.get(first); open !== undefined; open = openOf.get(first)) {
				first = tokens[open - 1] && !isMarkOf(tokens[open - 1], ['=']) ? open - 1 : open;
			}
		}
		if (tokens[first - 1]?.kind === 'word' && tokens[first - 1]!.text === 'await') {
			first--;
		}
		return isMarkOf(tokens[first - 1], ['=']) && !isMarkOf(tokens[first - 2], ['=', '!', '<', '>']);
	}

	/** Whether the bracket ends the head of a statement (`if (a) (b)`), or a cast of PHP (`(int) ($a)`) */
	function isBeforeOperand(closeIndex: number) {
		const openIndex = openOf.get(closeIndex);
		if (openIndex === undefined || tokens[closeIndex]!.text !== ')') {
			return false;
		}
		const head = tokens[openIndex - 1];
		return (
			(head?.kind === 'word' && ['if', 'elseif', 'for', 'foreach', 'while', 'switch'].includes(head.text)) ||
			(language === 'php' && closeIndex === openIndex + 2 && CASTS.has(tokens[openIndex + 1]!.text))
		);
	}

	/** Whether one of the arguments is a name alone */
	function isGivenName(openIndex: number) {
		const closeIndex = closeOf.get(openIndex) ?? tokens.length;
		for (let index = openIndex + 1; index < closeIndex; index++) {
			const { kind, text } = tokens[index]!;
			if (kind === 'mark' && text in CLOSE_OF) {
				index = closeOf.get(index) ?? closeIndex;
				continue;
			}
			const next = tokens[index + 1];
			if (
				kind === 'word' &&
				!NO_FUNCTION.test(text) &&
				isMarkOf(tokens[index - 1], ['(', ',']) &&
				(!next || isMarkOf(next, [')', ',']))
			) {
				return true;
			}
		}
		return false;
	}
}

function isMarkOf(token: CodeToken | undefined, marks: readonly string[]) {
	return token?.kind === 'mark' && marks.includes(token.text);
}

function readBraces(
	code: string,
	language: Language,
): { readonly events: readonly StatementEvent[]; readonly mayOutput: boolean } {
	const { tokens, isComplete } = tokenize(code, language);
	const events: StatementEvent[] = [];
	/** What is open in the code: a bracket, or a statement of PHP with a colon (`name` is `if`) */
	const opened: { readonly name: string; readonly tokenIndex: number; readonly eventIndex: number }[] = [];
	/** The index of the bracket that each closing one belongs to */
	const openOf = new Map<number, number>();
	const closeOf = pairBrackets(tokens);
	/** The indexes of the colons that a statement is after: `case 1:`, `else:` */
	const colonsOfStatements = new Set<number>();
	/** The indexes of the last tokens of the heads that have no braces: `if (a) break;` */
	const headsWithoutBrace = new Set<number>();
	let mayOutput = false;

	const isMark = (index: number, text: string) => tokens[index]?.kind === 'mark' && tokens[index].text === text;
	const wordAt = (index: number) => (tokens[index]?.kind === 'word' ? tokens[index].text : null);
	const slice = (from: number, to: number) => {
		const first = tokens[from];
		const last = tokens[to];
		return first && last && from <= to ? code.slice(first.start, last.end) : '';
	};

	/**
	 * Reads `if (…)`, `else if (…)`, `elseif (…)` and `else`, which start at the index.
	 *
	 * @returns The condition (`null` for `else`) and the index after it, or `null` when the tokens are none of them
	 */
	const readHead = (index: number): { readonly condition: string | null; readonly next: number } | null => {
		const isElse = wordAt(index) === 'else';
		const isElseIf = isElse && wordAt(index + 1) === 'if';
		if (isElse && !isElseIf) {
			return { condition: null, next: index + 1 };
		}
		if (!isElseIf && !(language === 'php' && wordAt(index) === 'elseif')) {
			return null;
		}
		const openIndex = index + (isElseIf ? 2 : 1);
		const closeIndex = isMark(openIndex, '(') ? closeOf.get(openIndex) : undefined;
		return closeIndex === undefined
			? null
			: { condition: slice(openIndex + 1, closeIndex - 1), next: closeIndex + 1 };
	};

	const open = (event: StatementEvent & { readonly kind: 'open' }, tokenIndex: number) => {
		opened.push({ name: event.name, tokenIndex, eventIndex: events.length });
		events.push(event);
	};

	const close = (name: string) => {
		const start = opened.pop();
		if (start?.name === name) {
			events.length = start.eventIndex;
		} else {
			opened.length = 0;
			events.push({ kind: 'close', name });
		}
		return start;
	};

	const next = (condition: string | null, name: string): StatementEvent =>
		condition === null
			? { kind: 'next', type: 'else', name }
			: { kind: 'next', type: 'if:elseif', expression: condition, name };

	for (let index = 0; index < tokens.length; index++) {
		const token = tokens[index]!;

		if (token.kind === 'mark' && token.text in OPEN_OF) {
			const head = token.text === '}' ? readHead(index + 1) : null;
			if (head && isMark(head.next, '{')) {
				events.push(next(head.condition, '{'));
				index = head.next;
				continue;
			}
			const start = close(OPEN_OF[token.text]!);
			if (start) {
				openOf.set(index, start.tokenIndex);
			}
			continue;
		}

		if (token.kind === 'mark' && token.text in CLOSE_OF) {
			const statement = token.text === '{' ? readBeforeBrace(index) : { isInCode: true };
			open({ kind: 'open', name: token.text, ...statement }, index);
			continue;
		}

		if (token.kind === 'word' && LEAVES[language].has(token.text)) {
			// `exit("a")` renders its argument
			mayOutput ||= isCall(index);
			if (isAlwaysRun(index)) {
				events.push({ kind: 'leave' });
			}
			continue;
		}

		// A scriptlet of JavaScript renders nothing
		if (language === 'php' && ((token.kind === 'word' && OUTPUTS.has(token.text)) || isCall(index))) {
			mayOutput = true;
			continue;
		}

		if (token.kind !== 'word') {
			continue;
		}

		// The head of a statement: the brackets of the condition are in it
		if (token.text === 'if' || token.text === 'switch' || token.text === 'declare' || LOOPS.has(token.text)) {
			const openIndex = index + (wordAt(index + 1) === 'await' ? 2 : 1);
			const closeIndex = isMark(openIndex, '(') ? closeOf.get(openIndex) : undefined;
			if (closeIndex === undefined) {
				continue;
			}
			const hasColon = language === 'php' && WITH_COLON.has(token.text) && isMark(closeIndex + 1, ':');
			if (hasColon) {
				colonsOfStatements.add(closeIndex + 1);
			}
			if (hasColon || isMark(closeIndex + 1, '{')) {
				const name = hasColon ? token.text : '{';
				const expression = slice(openIndex + 1, closeIndex - 1);
				open(
					token.text === 'switch'
						? { kind: 'open', name, type: 'switch' }
						: token.text === 'declare'
							? { kind: 'open', name }
							: { kind: 'open', name, type: token.text === 'if' ? 'if' : 'each', expression },
					closeIndex + 1,
				);
				index = closeIndex + 1;
			} else {
				// It has no braces: nothing goes on after the code
				headsWithoutBrace.add(closeIndex);
				index = closeIndex;
			}
			continue;
		}

		if (token.text === 'case' || token.text === 'default') {
			const colon = findColon(index + 1);
			if (colon !== null && (token.text === 'case' || colon === index + 1)) {
				events.push({
					kind: 'next',
					...(token.text === 'case'
						? { type: 'switch:case', expression: slice(index + 1, colon - 1) }
						: { type: 'else' }),
					mayFallInto: true,
				});
				colonsOfStatements.add(colon);
				index = colon;
			} else if (token.text === 'case') {
				events.push({ kind: 'unknown' });
			}
			continue;
		}

		if (language === 'php') {
			const head = readHead(index);
			if (head && isMark(head.next, ':')) {
				events.push(next(head.condition, 'if'));
				colonsOfStatements.add(head.next);
				index = head.next;
				continue;
			}
			const ended = /^end(?<name>\w+)$/.exec(token.text)?.groups?.name;
			if (ended && WITH_COLON.has(ended)) {
				close(ended);
			}
		}
	}

	if (language === 'php' && mayOutput && events.length > 0) {
		events.push({ kind: 'output' });
	}
	if (!isComplete) {
		events.push({ kind: 'unknown' });
	}
	return { events, mayOutput };

	/**
	 * Whether a word starts a statement that is on no condition of its own, as against `if (a) break;`, `else break;` and
	 * `$a or exit;`
	 */
	function isAlwaysRun(index: number) {
		const previous = tokens[index - 1];
		if (!previous || (previous.kind === 'mark' && [';', '{', '}'].includes(previous.text))) {
			return true;
		}
		if (isMark(index - 1, ':')) {
			return colonsOfStatements.has(index - 1);
		}
		return (
			language === 'js' &&
			// A `;` that is left out
			code.slice(previous.end, tokens[index]!.start).includes('\n') &&
			(previous.kind !== 'mark' || [')', ']'].includes(previous.text)) &&
			!(previous.kind === 'word' && BEFORE_OPERAND.has(previous.text)) &&
			!headsWithoutBrace.has(index - 1)
		);
	}

	function isCall(index: number) {
		return (
			isMark(index + 1, '(') &&
			tokens[index]!.kind !== 'mark' &&
			wordAt(index - 1) !== 'function' &&
			!(tokens[index]!.kind === 'word' && NO_CALLS.has(tokens[index]!.text))
		);
	}

	/** What a `{` starts which is the body of a function: a loop (`xs.forEach(x => {`), or what is given to some code */
	function readBeforeBrace(index: number): Partial<StatementEvent & { readonly kind: 'open' }> | null {
		const functionIndex = findFunction(index);
		if (functionIndex === null) {
			return null;
		}
		const callIndex = opened.at(-1)?.tokenIndex;
		if (callIndex === undefined || !isMark(callIndex, '(')) {
			return isMarkOf(tokens[functionIndex - 1], BEFORE_CALLED_FUNCTION) || wordAt(functionIndex - 1) === 'void'
				? null
				: { givesContent: true };
		}
		if (!isCalledFunction(callIndex)) {
			// `(() => {…})()`
			return null;
		}
		const method = tokens[callIndex - 1]!;
		if (language === 'js' && LOOP_METHODS.has(method.text) && isMark(callIndex - 2, '.')) {
			return { type: 'each', expression: slice(findStartOfObject(callIndex - 3), callIndex - 3) };
		}
		return callsInPlace(callIndex) ? null : { givesContent: true };
	}

	/** Whether the bracket is one of a call, as against `(() => {` and `return (() => {` */
	function isCalledFunction(openIndex: number) {
		const callee = tokens[openIndex - 1];
		if (!callee) {
			return false;
		}
		if (callee.kind === 'mark') {
			return callee.text in OPEN_OF || callee.text === '?.';
		}
		return !(
			callee.kind === 'word' &&
			(BEFORE_OPERAND.has(callee.text) ||
				(language === 'php' && (NO_CALLS.has(callee.text) || OUTPUTS.has(callee.text))))
		);
	}

	/** Whether what is called calls the function given to it there and then, and renders nothing around it */
	function callsInPlace(callIndex: number) {
		const { kind, text } = tokens[callIndex - 1]!;
		if (language === 'php' && kind === 'word') {
			return FUNCTIONS_CALLING_IN_PLACE.has(text);
		}
		return (
			kind === 'value' &&
			isMarkOf(tokens[callIndex - 2], ['.', '?.', '->', '?->', '::']) &&
			(METHODS_CALLING_IN_PLACE.has(text.toLowerCase()) || (text === 'from' && wordAt(callIndex - 3) === 'Array'))
		);
	}

	/** The index of the first token of the object that a method is of, from the one of its last token */
	function findStartOfObject(lastIndex: number) {
		let first = lastIndex;
		while (first >= 0) {
			const openIndex = openOf.get(first);
			if (openIndex !== undefined) {
				first = openIndex - 1;
			} else if (tokens[first]!.kind === 'mark') {
				break;
			} else if (isMark(first - 1, '.')) {
				first -= 2;
			} else {
				first--;
				break;
			}
		}
		return first + 1;
	}

	/**
	 * Finds the function whose body a `{` starts: `x => {`, `function (…) {`, `function a(…) {`, `a(…) {` in an object, and
	 * `function (…) use (…): a {` of PHP.
	 *
	 * @returns The index of the first token of the function, or `null` when the `{` is not of one
	 */
	function findFunction(braceIndex: number): number | null {
		let closeIndex = braceIndex - 1;
		if (language === 'js' && isMark(closeIndex, '=>')) {
			return startOfAsync(openOf.get(closeIndex - 1) ?? closeIndex - 1);
		}
		if (language === 'php') {
			// The type of what is returned
			while (
				tokens[closeIndex]?.kind === 'word' ||
				isMarkOf(tokens[closeIndex], [':', '?', '|', '&', '\\', '?:'])
			) {
				closeIndex--;
			}
		}
		let openIndex = openOf.get(closeIndex);
		if (openIndex !== undefined && language === 'php' && wordAt(openIndex - 1) === 'use') {
			openIndex = openOf.get(openIndex - 2);
		}
		if (openIndex === undefined || !isMark(openIndex, '(')) {
			return null;
		}
		const isMarked = (index: number) => isMark(index, language === 'js' ? '*' : '&');
		for (const nameIndex of [openIndex, openIndex - 1]) {
			const wordIndex = isMarked(nameIndex - 1) ? nameIndex - 2 : nameIndex - 1;
			if (wordAt(wordIndex) === 'function') {
				return startOfAsync(wordIndex);
			}
		}
		const name = tokens[openIndex - 1];
		const isMethod =
			language === 'js' &&
			!!name &&
			(name.kind === 'mark' ? name.text === ']' : !(name.kind === 'word' && HEADS_OF_BLOCKS.has(name.text)));
		return isMethod ? openIndex - 1 : null;
	}

	function startOfAsync(index: number) {
		return wordAt(index - 1) === 'async' || wordAt(index - 1) === 'static' ? index - 1 : index;
	}

	/**
	 * The colon that ends `case …`: not one of a `?:` or in brackets. In PHP it may be a semicolon, or the end of the code, which
	 * stands for one.
	 *
	 * @see https://www.php.net/manual/en/control-structures.switch.php
	 */
	function findColon(from: number) {
		let questions = 0;
		for (let index = from; index < tokens.length; index++) {
			const { kind, text } = tokens[index]!;
			if (kind !== 'mark') {
				continue;
			}
			if (text in CLOSE_OF) {
				const closeIndex = closeOf.get(index);
				if (closeIndex === undefined) {
					return null;
				}
				index = closeIndex;
			} else if (text === ';') {
				return language === 'php' ? index : null;
			} else if (text in OPEN_OF) {
				return null;
			} else if (text === '?') {
				questions++;
			} else if (text === ':' && questions-- === 0) {
				return index;
			}
		}
		return language === 'php' ? tokens.length : null;
	}
}

/** The index of the bracket that closes each bracket, for those that are closed in the code */
function pairBrackets(tokens: readonly CodeToken[]): ReadonlyMap<number, number> {
	const pairs = new Map<number, number>();
	const open: number[] = [];
	for (const [index, { kind, text }] of tokens.entries()) {
		if (kind !== 'mark') {
			continue;
		}
		if (text in CLOSE_OF) {
			open.push(index);
		} else if (text in OPEN_OF) {
			const openIndex = open.pop();
			if (openIndex !== undefined && tokens[openIndex]!.text === OPEN_OF[text]) {
				pairs.set(openIndex, index);
			} else {
				open.length = 0;
			}
		}
	}
	return pairs;
}

/** White space, and a comment, whose end is the end of the code at the latest (`//`) or has to be there */
const SKIPPED: Readonly<Record<Language, Readonly<RegExp>>> = {
	js: /\s+|\/\/[^\n]*|\/\*[\s\S]*?\*\//y,
	php: /\s+|(?:\/\/|#(?!\[))[^\n]*|\/\*[\s\S]*?\*\//y,
};

/** What is a value by itself: a string whose end is in the code */
const STRING: Readonly<Record<Language, Readonly<RegExp>>> = {
	js: /(["'])(?:\\[\s\S]|(?!\1)[^\\\n])*\1/y,
	php: /(["'`])(?:\\[\s\S]|(?!\1)[^\\])*\1|<<<[\t ]*(["']?)(\w+)\2\r?\n(?:[\s\S]*?\n)??[\t ]*\3\b/y,
};

/** The start of a comment or a string that has no end in the code, as {@link SKIPPED} and {@link STRING} have not matched */
const WITHOUT_END: Readonly<Record<Language, Readonly<RegExp>>> = {
	js: /["'`]|\/\*/y,
	php: /["'`]|\/\*|<<<[\t ]*["']?\w/y,
};

const REGULAR_EXPRESSION = /\/(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/[\\\n])+\/[a-z]*/y;

/** A word is after a `.` or a `->` when it is a property. A number is a word that is no keyword. */
const WORD = /[\w$\u0080-\uFFFF]+/y;

const MARK = /=>|\?->|->|::|\?\.(?!\d)|\?\?|\?:|[^\s\w]/y;

/** The marks that a property is after */
const BEFORE_PROPERTY: ReadonlySet<string> = new Set(['.', '->', '?->', '?.', '::']);

/**
 * @returns The tokens, and whether they are all: a string or a comment that has no end in the code hides what is
 *   after it
 */
function tokenize(
	code: string,
	language: Language,
): { readonly tokens: readonly CodeToken[]; readonly isComplete: boolean } {
	const tokens: CodeToken[] = [];
	let offset = 0;
	const match = (pattern: Readonly<RegExp>) => {
		const sticky = pattern as RegExp;
		sticky.lastIndex = offset;
		return sticky.exec(code)?.[0] ?? null;
	};
	const push = (kind: CodeToken['kind'], raw: string, text = raw) => {
		tokens.push({ kind, text, start: offset, end: offset + raw.length });
		offset += raw.length;
	};
	while (offset < code.length) {
		const skipped = match(SKIPPED[language]);
		if (skipped) {
			offset += skipped.length;
			continue;
		}
		const string = match(STRING[language]);
		if (string) {
			push('value', string);
			continue;
		}
		if (language === 'js' && code[offset] === '`') {
			const end = findEndOfTemplate(code, offset);
			if (end === null) {
				return { tokens, isComplete: false };
			}
			push('value', code.slice(offset, end));
			continue;
		}
		if (match(WITHOUT_END[language])) {
			return { tokens, isComplete: false };
		}
		if (language === 'js' && code[offset] === '/' && isOperandNext(tokens.at(-1))) {
			const expression = match(REGULAR_EXPRESSION);
			if (!expression) {
				return { tokens, isComplete: false };
			}
			push('value', expression);
			continue;
		}
		const word = match(WORD);
		if (word) {
			const previous = tokens.at(-1);
			const isProperty =
				previous?.kind === 'mark' &&
				BEFORE_PROPERTY.has(previous.text) &&
				!(language === 'php' && previous.text === '.');
			// The keywords of PHP can be in upper case, and no name of a variable is one
			push(isProperty ? 'value' : 'word', word, language === 'php' ? word.toLowerCase() : word);
			continue;
		}
		push('mark', match(MARK) ?? code[offset]!);
	}
	return { tokens, isComplete: true };
}

function isOperandNext(previous: CodeToken | undefined) {
	return (
		!previous ||
		(previous.kind === 'mark' && !(previous.text in OPEN_OF)) ||
		(previous.kind === 'word' && BEFORE_OPERAND.has(previous.text))
	);
}

/**
 * @param code - A code of JavaScript
 * @param start - The offset of a `` ` ``
 * @returns The offset after the `` ` `` that ends the template literal, or `null` when it has no end in the code
 */
function findEndOfTemplate(code: string, start: number): number | null {
	/** What the scan is in, from the outside: a template (`` ` ``) or the code in one (`{`) */
	const open = ['`'];
	let offset = start + 1;
	while (offset < code.length) {
		const char = code[offset]!;
		if (open.at(-1) === '`') {
			if (char === '\\') {
				offset++;
			} else if (char === '`') {
				open.pop();
				if (open.length === 0) {
					return offset + 1;
				}
			} else if (char === '$' && code[offset + 1] === '{') {
				open.push('{');
				offset++;
			}
		} else if (char === '`' || char === '{') {
			open.push(char);
		} else if (char === '}') {
			open.pop();
		} else if (char === '"' || char === "'") {
			const pattern = STRING.js as RegExp;
			pattern.lastIndex = offset;
			const string = pattern.exec(code)?.[0];
			if (!string) {
				return null;
			}
			offset += string.length - 1;
		}
		offset++;
	}
	return null;
}
