import type { StatementEvent } from '@markuplint/parser-utils';

/** The loops, and the tag of each that starts the branch for when there is nothing to loop over */
const ELSE_OF_LOOP: Readonly<Record<string, string>> = {
	foreachelse: 'foreach',
	forelse: 'for',
	sectionelse: 'section',
};

const LOOPS: ReadonlySet<string> = new Set([...Object.values(ELSE_OF_LOOP), 'while']);

/**
 * Reads what a tag of Smarty does to the statements of the template.
 *
 * A `{` that white space follows starts no tag, so a function of JavaScript is none (`auto_literal`). A tag that is not
 * known may have an end or none (`{block name="a"}…{/block}`, `{include file="a"}`).
 *
 * @param code - The code between `{` and `}`
 * @returns What the tag does
 * @see https://smarty-php.github.io/smarty/stable/designers/language-builtin-functions/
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
	return loop ? [{ kind: 'next', type: 'else', name: loop }] : [{ kind: 'open', name, mayHaveNoEnd: true }];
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
