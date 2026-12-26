import type { StatementEvent } from '@markuplint/parser-utils';

/** The tags whose content is text */
const RAW: ReadonlySet<string> = new Set(['raw', 'verbatim', 'comment']);

/**
 * Reads what a tag of Nunjucks does to the statements of the template. The tags of Jinja, Twig and Django that have the same
 * syntax are read as well, as their templates are written for this parser too.
 *
 * A tag that is not known may have an end or none (`{% set a = 1 %}`, `{% set a %}…{% endset %}`), and an `else` in it
 * is its own (`{% ifchanged %}` of Django).
 *
 * A `case` goes on in the next one only when it is empty, so two of them are never rendered together.
 *
 * @param code - The code between `{%` and `%}`
 * @returns What the tag does
 * @see https://mozilla.github.io/nunjucks/templating.html#tags
 */
export function readStatements(code: string): readonly StatementEvent[] {
	const source = code
		.replace(/^[-~+]/, '')
		.replace(/[-~+]$/, '')
		.trim();
	const name = /^\w+/.exec(source)?.[0];
	const expression = source.slice(name?.length).trim();
	switch (name) {
		case undefined: {
			return [{ kind: 'unknown' }];
		}
		case 'if':
		case 'ifAsync': {
			return [{ kind: 'open', name: 'if', type: 'if', expression }];
		}
		case 'elif':
		case 'elseif': {
			return [{ kind: 'next', type: 'if:elseif', expression }];
		}
		case 'else': {
			return [{ kind: 'next', type: 'else' }];
		}
		case 'for': {
			return [{ kind: 'open', name: 'for', type: 'each', expression }];
		}
		case 'asyncEach': {
			return [{ kind: 'open', name: 'each', type: 'each', expression }];
		}
		case 'asyncAll': {
			return [{ kind: 'open', name: 'all', type: 'each', expression }];
		}
		case 'empty': {
			// The `else` of a `for` in Django
			return [{ kind: 'next', type: 'else', name: 'for' }];
		}
		case 'switch': {
			return [{ kind: 'open', name: 'switch', type: 'switch' }];
		}
		case 'case': {
			return [{ kind: 'next', type: 'switch:case', expression }];
		}
		case 'default': {
			return [{ kind: 'next', type: 'else' }];
		}
	}
	return name.startsWith('end') && name !== 'end'
		? [{ kind: 'close', name: name.slice('end'.length) }]
		: [{ kind: 'open', name, mayHaveNoEnd: true, isRaw: RAW.has(name) }];
}

/**
 * Whether a tag renders nothing: one that sets a variable (`{% set a = 1 %}`, not `{% set a %}…{% endset %}`), or that
 * brings in macros, tags or a template to extend.
 *
 * @param code - The code between `{%` and `%}`
 * @returns `true` when nothing comes from the tag
 */
export function rendersNothing(code: string): boolean {
	return /^[-~+]?\s*(?:set\s[^=]*=|(?:import|from|extends|load|do)\s)/.test(code);
}
