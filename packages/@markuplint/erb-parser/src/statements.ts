import type { StatementEvent } from '@markuplint/parser-utils';

type RubyToken = {
	/** A `value` ends an operand: an `if` after it is a modifier. A `newline` is a `;` as well. */
	readonly kind: 'word' | 'value' | 'mark' | 'newline';
	readonly text: string;
	readonly start: number;
};

const CLOSE_OF: Readonly<Record<string, string>> = { '(': ')', '[': ']', '{': '}' };
const OPEN_OF: Readonly<Record<string, string>> = { ')': '(', ']': '[', '}': '{' };

/** The keywords that an expression can follow, or a statement starts after. After any other word an `if` is a modifier. */
const BEFORE_EXPRESSION: ReadonlySet<string> = new Set([
	'and',
	'begin',
	'case',
	'do',
	'else',
	'elsif',
	'ensure',
	'if',
	'in',
	'not',
	'or',
	'then',
	'unless',
	'until',
	'when',
	'while',
]);

/** The methods that call the block given to them for each of the items */
const LOOP_METHOD =
	/^(?:(?:reverse_|find_)?each(?:_(?:with_index|with_object|index|slice|cons|pair|key|value|entry|char|byte|line|child))?|with_index|with_object|times|upto|downto|step|map|flat_map|filter_map|collect|cycle|find_in_batches|in_batches|loop)$/;

/**
 * The methods that render the block given to them where the call is, with no element around it: `yield`, or `capture` and
 * nothing more, in the source of Rails. `link_to_if` and the like do it where they make no link.
 *
 * Not `content_for`, `provide` and `capture`, which keep what the block renders for another place.
 *
 * @see https://api.rubyonrails.org/classes/ActionView/Helpers/CacheHelper.html
 * @see https://api.rubyonrails.org/classes/ActionView/Helpers/FormHelper.html#method-i-fields_for
 * @see https://api.rubyonrails.org/classes/ActionView/Helpers/UrlHelper.html#method-i-link_to_if
 * @see https://api.rubyonrails.org/classes/ActiveSupport/Benchmarkable.html
 * @see https://api.rubyonrails.org/classes/Array.html#method-i-in_groups_of
 * @see https://api.rubyonrails.org/classes/Object.html#method-i-with_options
 * @see https://docs.ruby-lang.org/en/master/Kernel.html#method-i-tap
 */
const IN_PLACE_METHOD =
	/^(?:benchmark|cache(?:_if|_unless)?|fields(?:_for)?|in_groups(?:_of)?|link_to_(?:if|unless(?:_current)?)|tap|then|with_options)$/;

/** A call that has a receiver: `.each`, `&.each`, `::each` */
const MEMBER = /^(?:&?\.|::)/;

/**
 * Reads what a code of Ruby in an ERB template does to the statements that go on after the code, from the keywords that
 * an `end` closes and the brackets: `if a`, `else`, `end`, `xs.each do |x|`.
 *
 * The code is one block of a template, so it is a part of a program and not parsed as one. An `if` after an expression is a
 * modifier (`return if a`) and starts nothing. What starts and ends in the code is not told, as no markup is in it.
 *
 * A `when` and an `in` do not go on in the next one, so two of them are never rendered together.
 *
 * @param code - The code between the delimiters of the block
 * @returns What the code does, in its order. An `unknown` is after the part that is understood.
 * @see https://docs.ruby-lang.org/en/master/syntax/control_expressions_rdoc.html
 */
export function readStatements(code: string): readonly StatementEvent[] {
	const { tokens, isComplete } = tokenize(code.replaceAll(/^-|-$/g, ' '));
	const events: StatementEvent[] = [];
	const opened: { readonly name: string; readonly eventIndex: number }[] = [];
	/** How many brackets and statements are open where the head of a loop is read, whose `do` starts nothing */
	let loopHeadAt: number | null = null;

	const open = (event: StatementEvent & { readonly kind: 'open' }) => {
		opened.push({ name: event.name, eventIndex: events.length });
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
	};
	/** The code up to the end of the statement, or to its `then` */
	const expressionAfter = (index: number) => {
		let end = index + 1;
		while (end < tokens.length && !isEndOfHead(tokens[end]!)) {
			end++;
		}
		const start = tokens[index]!.start + tokens[index]!.text.length;
		return code.slice(start, tokens[end]?.start).replace(/-$/, '').trim();
	};

	for (const [index, { kind, text }] of tokens.entries()) {
		if (kind === 'newline') {
			if (loopHeadAt === opened.length) {
				loopHeadAt = null;
			}
			continue;
		}
		if (kind === 'mark') {
			if (text in CLOSE_OF) {
				open({ kind: 'open', name: text, ...(text === '{' && isBlockAt(index) ? readBlock(index) : null) });
			} else if (text in OPEN_OF) {
				close(OPEN_OF[text]!);
			}
			continue;
		}
		if (kind === 'value') {
			continue;
		}
		const isAtStart = !isOperand(tokens[index - 1]);
		switch (text) {
			case 'if':
			case 'unless': {
				if (isAtStart) {
					const condition = expressionAfter(index);
					open({
						kind: 'open',
						name: 'end',
						type: 'if',
						expression: text === 'if' ? condition : `!(${condition})`,
					});
				}
				break;
			}
			case 'while':
			case 'until':
			case 'for': {
				if (isAtStart) {
					open({ kind: 'open', name: 'end', type: 'each', expression: expressionAfter(index) });
					loopHeadAt = opened.length;
				}
				break;
			}
			case 'case': {
				open({ kind: 'open', name: 'end', type: 'switch' });
				break;
			}
			case 'begin':
			case 'class':
			case 'module': {
				open({ kind: 'open', name: 'end' });
				break;
			}
			case 'do': {
				if (loopHeadAt === opened.length) {
					loopHeadAt = null;
				} else {
					open({ kind: 'open', name: 'end', ...readBlock(index) });
				}
				break;
			}
			case 'elsif': {
				events.push({ kind: 'next', type: 'if:elseif', expression: expressionAfter(index), name: 'end' });
				break;
			}
			case 'else': {
				events.push({ kind: 'next', type: 'else', name: 'end' });
				break;
			}
			case 'when': {
				events.push({ kind: 'next', type: 'switch:case', expression: expressionAfter(index), name: 'end' });
				break;
			}
			case 'in': {
				if (isAtStart) {
					events.push({ kind: 'next', type: 'switch:case', expression: expressionAfter(index), name: 'end' });
				}
				break;
			}
			case 'end': {
				close('end');
				break;
			}
			case 'def': {
				if (!isEndlessMethod(index)) {
					// What is in it is rendered where the method is called
					open({ kind: 'open', name: 'end', givesContent: true });
				}
				break;
			}
		}
	}

	if (!isComplete) {
		events.push({ kind: 'unknown' });
	}
	return events;

	/**
	 * What the method does with the block that starts at the token: it is the body of a loop (`xs.each do |x|`), is rendered
	 * in place, or is given to code that is not known (`content_tag(:li) do`).
	 */
	function readBlock(
		index: number,
	): { readonly type: 'each'; readonly expression: string } | { readonly givesContent: true } | null {
		let first = index;
		while (first > 0 && tokens[first - 1]!.kind !== 'newline') {
			first--;
		}
		const method = (tokens[index]!.text === 'do' && findCommand(first, index)) || findCallBefore(index);
		const name = method?.text.replace(/^\W+/, '') ?? '';
		if (method && LOOP_METHOD.test(name)) {
			return {
				type: 'each',
				expression: code.slice(tokens[first]!.start, method.start).trim(),
			};
		}
		return IN_PLACE_METHOD.test(name) ? null : { givesContent: true };
	}

	/**
	 * Whether the method that a `def` defines is an expression after a `=`, and has no `end`: `def a(b) = b`
	 *
	 * @see https://docs.ruby-lang.org/en/master/syntax/methods_rdoc.html
	 */
	function isEndlessMethod(index: number): boolean {
		let next = index + 2;
		while (tokens[next]?.kind === 'value' && MEMBER.test(tokens[next]!.text)) {
			next++;
		}
		if (tokens[next]?.text === '(') {
			let depth = 0;
			for (; next < tokens.length; next++) {
				const { kind, text } = tokens[next]!;
				if (kind === 'mark' && text in CLOSE_OF) {
					depth++;
				} else if (kind === 'mark' && text in OPEN_OF && --depth === 0) {
					next++;
					break;
				}
			}
		}
		const mark = tokens[next];
		// `def a=(b)` defines what sets `a`, and has an `end`
		return mark?.text === '=' && code[mark.start + 1] !== '(';
	}

	/** Whether a `{` starts a block of a method or a lambda, and not a hash (`a = {`) */
	function isBlockAt(index: number): boolean {
		const before = tokens[index - 1];
		return isOperand(before) || (before?.text === '>' && tokens[index - 2]?.text === '-');
	}

	/** The method that is called right before the token, with its arguments in parentheses or with none */
	function findCallBefore(index: number): RubyToken | null {
		let last = index - 1;
		if (tokens[last]?.kind === 'mark' && tokens[last]!.text === ')') {
			let depth = 0;
			for (; last >= 0; last--) {
				const { kind, text } = tokens[last]!;
				if (kind === 'mark' && text in OPEN_OF) {
					depth++;
				} else if (kind === 'mark' && text in CLOSE_OF && --depth === 0) {
					last--;
					break;
				}
			}
		}
		const method = tokens[last];
		// A name has the mark that it is after: `.each`
		return method && method.kind !== 'mark' ? method : null;
	}

	/**
	 * The method that is called with arguments that are not in parentheses, whose block a `do` starts, whatever is called in
	 * the arguments: `link_to` of `link_to a, b.c do`. It is the first one of the innermost brackets that the `do` is in.
	 */
	function findCommand(first: number, index: number): RubyToken | null {
		const found: (RubyToken | null)[] = [null];
		for (let i = first; i < index; i++) {
			const token = tokens[i]!;
			if (token.kind === 'mark' && token.text in CLOSE_OF) {
				found.push(null);
			} else if (token.kind === 'mark' && token.text in OPEN_OF) {
				found.pop();
			} else if (token.kind === 'word' && BEFORE_EXPRESSION.has(token.text)) {
				found[found.length - 1] = null;
			} else if (
				(token.kind === 'word' || (token.kind === 'value' && MEMBER.test(token.text))) &&
				isArgument(token, tokens[i + 1]!)
			) {
				found[found.length - 1] ??= token;
			}
		}
		return found.at(-1) ?? null;
	}

	/** Whether the token starts an argument of the method before it, which has no parentheses */
	function isArgument(method: RubyToken, { kind, text, start }: RubyToken): boolean {
		if (start === method.start + method.text.length) {
			return false;
		}
		switch (kind) {
			case 'word': {
				return !BEFORE_EXPRESSION.has(text);
			}
			case 'value': {
				return !MEMBER.test(text);
			}
			case 'mark': {
				// `a [b]`, `a b: c`, `a -b` as against `a - b` and `a && b`
				return (
					text === '[' ||
					text === '(' ||
					/^\w/.test(text) ||
					/^(?:[-*:]|&(?!&)|\*\*)\S/.test(code.slice(start, start + 3))
				);
			}
			default: {
				return false;
			}
		}
	}
}

/** Whether the condition of a statement is before the token */
function isEndOfHead({ kind, text }: RubyToken) {
	return kind === 'newline' || (kind === 'word' && (text === 'then' || text === 'do'));
}

function isOperand(token: RubyToken | undefined) {
	switch (token?.kind) {
		case 'value': {
			return true;
		}
		case 'word': {
			return !BEFORE_EXPRESSION.has(token.text);
		}
		case 'mark': {
			return token.text in OPEN_OF;
		}
		default: {
			return false;
		}
	}
}

const SKIPPED = /[\t\v\f\r ]+|\\\r?\n|#[^\n]*/y;

/** A word that is no keyword: a property, a symbol, the key of a hash, a variable with its mark */
const NAME = /(?:&?\.|::)\s*\w+[!?]?|:\w+[!=?]?|[$@]+\w+|\w+[!?]?:(?!:)/y;

/** A `!` and a `?` are a part of the name of a method */
const WORD = /[\w\u0080-\uFFFF]+(?:[!?](?![=~]))?/y;

const HEREDOC = /<<[-~]?["'`]?[A-Z_]/iy;

/** `%w[a b]`, `%(a)` */
const PERCENT = /%[QWiqrswxI]?([^\s\w])/y;

/**
 * @returns The tokens, and whether they are all: a string that has no end in the code hides what is after it
 */
function tokenize(code: string): { readonly tokens: readonly RubyToken[]; readonly isComplete: boolean } {
	const tokens: RubyToken[] = [];
	let offset = 0;
	const match = (pattern: Readonly<RegExp>) => {
		const sticky = pattern as RegExp;
		sticky.lastIndex = offset;
		return sticky.exec(code);
	};
	const push = (kind: RubyToken['kind'], length: number) => {
		tokens.push({ kind, text: code.slice(offset, offset + length), start: offset });
		offset += length;
	};
	while (offset < code.length) {
		const skipped = match(SKIPPED)?.[0];
		if (skipped) {
			offset += skipped.length;
			continue;
		}
		const char = code[offset]!;
		if (char === '\n' || char === ';') {
			push('newline', 1);
			continue;
		}
		const isOperandNext = !isOperand(tokens.at(-1));
		const quote = /["'`]/.test(char)
			? offset
			: char === ':' && /["']/.test(code[offset + 1] ?? '')
				? offset + 1
				: char === '/' && (isOperandNext || isArgumentAt(offset))
					? offset
					: null;
		if (quote !== null) {
			const end = findEndOfString(code, quote, code[quote]!);
			if (end === null) {
				return { tokens, isComplete: false };
			}
			push('value', end - offset);
			continue;
		}
		const percent = char === '%' && (isOperandNext || isArgumentAt(offset)) ? match(PERCENT) : null;
		if (percent) {
			const end = findEndOfString(code, offset + percent[0].length - 1, percent[1]!);
			if (end === null) {
				return { tokens, isComplete: false };
			}
			push('value', end - offset);
			continue;
		}
		if (match(HEREDOC) && (isOperandNext || isArgumentAt(offset))) {
			return { tokens, isComplete: false };
		}
		// `a ? b : c` has a space after its `:`, and `a ?b :c` has a symbol for it, which is a value either way
		const name = match(NAME)?.[0];
		if (name) {
			// An expression follows the key of a hash
			push(name.endsWith(':') ? 'mark' : 'value', name.length);
			continue;
		}
		const word = match(WORD)?.[0];
		if (word) {
			push(/^\d/.test(word) ? 'value' : 'word', word.length);
			continue;
		}
		push('mark', 1);
	}
	return { tokens, isComplete: true };

	/** Whether a mark starts an argument of a method that is called without parentheses: `a /b/` as against `a / b` */
	function isArgumentAt(offset: number) {
		return tokens.at(-1)?.kind === 'word' && /\s/.test(code[offset - 1] ?? '') && /\S/.test(code[offset + 1] ?? '');
	}
}

/**
 * @param code - A code of Ruby
 * @param start - The offset of the mark that the string starts with
 * @param mark - The mark
 * @returns The offset after the string, or `null` when it has no end in the code
 */
function findEndOfString(code: string, start: number, mark: string): number | null {
	const end = CLOSE_OF[mark] ?? (mark === '<' ? '>' : mark);
	let depth = 0;
	for (let offset = start + 1; offset < code.length; offset++) {
		const char = code[offset]!;
		if (char === '\\') {
			offset++;
		} else if (mark !== "'" && char === '#' && code[offset + 1] === '{') {
			const endOfCode = findEndOfInterpolation(code, offset + 1);
			if (endOfCode === null) {
				return null;
			}
			offset = endOfCode - 1;
		} else if (char === end) {
			if (depth === 0) {
				return offset + 1;
			}
			depth--;
		} else if (char === mark) {
			depth++;
		}
	}
	return null;
}

/** The offset after the `}` of a `#{…}`, whose code may have a string in it */
function findEndOfInterpolation(code: string, start: number): number | null {
	let depth = 0;
	for (let offset = start; offset < code.length; offset++) {
		const char = code[offset]!;
		if (char === '{') {
			depth++;
		} else if (char === '}') {
			depth--;
			if (depth === 0) {
				return offset + 1;
			}
		} else if (char === '"' || char === "'" || char === '`') {
			const end = findEndOfString(code, offset, char);
			if (end === null) {
				return null;
			}
			offset = end - 1;
		}
	}
	return null;
}

/** A statement that sets a variable, or that gives a text to another place */
const RENDERS_NOTHING =
	/^(?:(?:@{0,2}|\$)[a-z_][\w.]*(?:\[[^\]]*\])*(?:\s*,\s*@{0,2}[a-z_]\w*)*\s*(?:\|\||&&|[-+*/])?=(?![=~>])|(?:provide|content_for)[ (]+:\w+\s*,)/i;

/**
 * Whether a code of Ruby renders nothing: every statement of it sets a variable (`<% a = 1 %>`), or gives a text to another
 * place (`<% provide :title, 'a' %>`, `<% content_for :title, 'a' %>`). Any other method may write to the output, as
 * `concat` does.
 *
 * @param code - The code between the delimiters of the block
 * @returns `true` when nothing comes from the code
 */
export function rendersNothing(code: string): boolean {
	const statements = splitStatements(code.replaceAll(/^-|-$/g, ' '));
	return (
		!!statements &&
		statements.length > 0 &&
		statements.every(statement => RENDERS_NOTHING.test(statement)) &&
		!/\b(?:concat|safe_concat|output_buffer|_erbout|puts|print|yield)\b/.test(code) &&
		readStatements(code).length === 0
	);
}

/** @returns The source of each statement, or `null` when they are not told */
function splitStatements(code: string): readonly string[] | null {
	const { tokens, isComplete } = tokenize(code);
	if (!isComplete) {
		return null;
	}
	const starts: number[] = [];
	let depth = 0;
	let isAtStart = true;
	for (const [index, { kind, text, start }] of tokens.entries()) {
		if (kind === 'newline') {
			const previous = tokens[index - 1];
			const next = tokens[index + 1];
			// The statement goes on after an operator, and before a method that is called on what is before it
			const goesOn =
				text !== ';' &&
				((previous?.kind === 'mark' && !(previous.text in OPEN_OF)) ||
					(next?.kind === 'value' && /^&?\./.test(next.text)));
			isAtStart ||= depth === 0 && !goesOn;
			continue;
		}
		// `a = b or c` sets a variable and then calls `c`
		if (kind === 'word' && (text === 'and' || text === 'or')) {
			return null;
		}
		if (isAtStart) {
			starts.push(start);
			isAtStart = false;
		}
		if (kind === 'mark') {
			depth += text in CLOSE_OF ? 1 : text in OPEN_OF ? -1 : 0;
		}
	}
	return starts.map((start, index) => code.slice(start, starts[index + 1]).trim());
}
