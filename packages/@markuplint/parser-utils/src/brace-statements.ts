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
 * What starts and ends in the code is not told, as no markup is in it. A `case` goes on in the next one unless something
 * leaves it (`break`), which is told too.
 *
 * @param code - The code between the delimiters of the block
 * @param language - The language of the code
 * @returns What the code does, in its order. An `unknown` is after the part that is understood.
 * @see https://tc39.es/ecma262/#sec-ecmascript-language-statements-and-declarations
 * @see https://www.php.net/manual/en/control-structures.alternative-syntax.php
 */
export function readBraceStatements(code: string, language: Language): readonly StatementEvent[] {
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
	return events;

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

	/** The loop that a `{` starts which is the body of a function: `xs.forEach(x => {` */
	function readBeforeBrace(index: number): { readonly type: 'each'; readonly expression: string } | null {
		const callIndex = opened.at(-1)?.tokenIndex;
		if (language !== 'js' || callIndex === undefined || !isMark(callIndex, '(')) {
			return null;
		}
		const isFunction = isMark(index - 1, '=>') || wordAt(callIndex + 1) === 'function' || isFunctionBefore(index);
		const method = tokens[callIndex - 1];
		if (!isFunction || !method || !LOOP_METHODS.has(method.text) || !isMark(callIndex - 2, '.')) {
			return null;
		}
		let first = callIndex - 3;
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
		return { type: 'each', expression: slice(first + 1, callIndex - 3) };
	}

	/** Whether the `{` is after `function (…)` */
	function isFunctionBefore(index: number) {
		const paramsIndex = openOf.get(index - 1);
		return (
			paramsIndex !== undefined &&
			(wordAt(paramsIndex - 1) === 'function' || wordAt(paramsIndex - 2) === 'function')
		);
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
