import type { StatementEvent } from '@markuplint/parser-utils';

/** The loops, and the tag of each that starts the branch for when there is nothing to loop over */
const ELSE_OF_LOOP: Readonly<Record<string, string>> = {
	foreachelse: 'foreach',
	forelse: 'for',
	sectionelse: 'section',
};

const LOOPS: ReadonlySet<string> = new Set([...Object.values(ELSE_OF_LOOP), 'while']);

/**
 * The tags without a branch that render their content where it is written, with nothing around it. A `block` does so in the
 * template that has it, and in the place of the one of the same name when the template extends another one.
 *
 * @see https://smarty-php.github.io/smarty/stable/designers/language-builtin-functions/language-function-block/
 * @see https://smarty-php.github.io/smarty/stable/designers/language-custom-functions/language-function-textformat/
 */
const IN_PLACE: ReadonlySet<string> = new Set(['block', 'literal', 'nocache', 'setfilter', 'strip', 'textformat']);

/**
 * Reads what a tag of Smarty does to the statements of the template.
 *
 * A `{` that white space follows starts no tag, so a function of JavaScript is none (`auto_literal`). A tag that is not
 * known may have an end or none (`{block name="a"}…{/block}`, `{include file="a"}`). Its content is not in the element
 * around the tag, as far as is known: `capture` keeps it in a variable, as each tag with an `assign` does, `function` is
 * rendered where it is called, and the function of a block tag that a project adds gets what the content renders, and
 * returns what it likes.
 *
 * @param code - The code between `{` and `}`
 * @returns What the tag does
 * @see https://smarty-php.github.io/smarty/stable/designers/language-builtin-functions/
 * @see https://smarty-php.github.io/smarty/stable/designers/language-builtin-functions/language-function-capture/
 * @see https://smarty-php.github.io/smarty/stable/designers/language-builtin-functions/language-function-function/
 * @see https://smarty-php.github.io/smarty/stable/api/extending/block-tags/
 * @see https://smarty-php.github.io/smarty/stable/designers/language-basic-syntax/language-escaping/
 */
export function readStatements(code: string): readonly StatementEvent[] {
	const isEnd = code.startsWith('/');
	const source = isEnd ? code.slice(1) : code;
	const name = /^[a-z_]\w*/i.exec(source)?.[0];
	if (name === undefined) {
		return [];
	}
	if (isEnd) {
		return [{ kind: 'close', name }];
	}
	const expression = source.slice(name.length).trim();
	if (LOOPS.has(name)) {
		return [{ kind: 'open', name, type: 'each', expression }];
	}
	switch (name) {
		case 'if': {
			return [{ kind: 'open', name, type: 'if', expression }];
		}
		case 'elseif': {
			return [{ kind: 'next', type: 'if:elseif', expression, name: 'if' }];
		}
		case 'else': {
			return [
				/^if\b/.test(expression)
					? { kind: 'next', type: 'if:elseif', expression: expression.slice('if'.length).trim(), name: 'if' }
					: { kind: 'next', type: 'else', name: 'if' },
			];
		}
	}
	const loop = ELSE_OF_LOOP[name];
	if (loop) {
		return [{ kind: 'next', type: 'else', name: loop }];
	}
	const givesContent = !IN_PLACE.has(name) || /(?:^|\s)assign\s*=/.test(expression);
	return [{ kind: 'open', name, mayHaveNoEnd: true, givesContent }];
}

/**
 * Whether a tag renders nothing: one that sets a variable (`{$a = 1}`, `{assign var="a" value=1}`), or that brings in
 * settings or a template to extend.
 *
 * @param code - The code between `{` and `}`
 * @returns `true` when nothing comes from the tag
 */
export function rendersNothing(code: string): boolean {
	return /^(?:\$\w+(?:(?:\.\$?|->)\w+|\[(?:[^[\]]|\[[^[\]]*\])*\])*\s*=(?![=>])|(?:assign|append|config_load|extends)\s)/.test(
		code,
	);
}
