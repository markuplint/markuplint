import type { StatementEvent } from '@markuplint/parser-utils';

/** The tags whose content is text, or is not rendered */
const RAW: ReadonlySet<string> = new Set(['raw', 'comment', 'doc']);

/**
 * Reads what a tag of Liquid does to the statements of the template.
 *
 * A tag that is not known may have an end or none (`{% form 'a' %}…{% endform %}`, `{% section 'a' %}`), and an `else`
 * in it is its own. `tablerow` is one of them: it renders the `tr` and the `td` around its content.
 *
 * @param code - The code between `{%` and `%}`
 * @returns What the tag does
 * @see https://shopify.github.io/liquid/tags/control-flow/
 * @see https://shopify.github.io/liquid/tags/iteration/
 */
export function readStatements(code: string): readonly StatementEvent[] {
	const source = code.replace(/^-/, '').replace(/-$/, '').trim();
	const name = /^\w+/.exec(source)?.[0];
	const expression = source.slice(name?.length).trim();
	switch (name) {
		case undefined: {
			// `{% # a comment %}`
			return source.startsWith('#') ? [] : [{ kind: 'unknown' }];
		}
		case 'if': {
			return [{ kind: 'open', name, type: 'if', expression }];
		}
		case 'unless': {
			return [{ kind: 'open', name, type: 'if', expression: `!(${expression})` }];
		}
		case 'elsif': {
			return [{ kind: 'next', type: 'if:elseif', expression }];
		}
		case 'else': {
			return [{ kind: 'next', type: 'else' }];
		}
		case 'for': {
			return [{ kind: 'open', name, type: 'each', expression }];
		}
		case 'case': {
			return [{ kind: 'open', name, type: 'switch' }];
		}
		case 'when': {
			return [{ kind: 'next', type: 'switch:case', expression }];
		}
	}
	return name.startsWith('end') && name !== 'end'
		? [{ kind: 'close', name: name.slice('end'.length) }]
		: [{ kind: 'open', name, mayHaveNoEnd: true, isRaw: RAW.has(name) }];
}

/**
 * Whether a tag renders nothing: `{% assign a = 1 %}`, `{% layout 'a' %}` and `{% # a comment %}`.
 *
 * @param code - The code between `{%` and `%}`
 * @returns `true` when nothing comes from the tag
 */
export function rendersNothing(code: string): boolean {
	return /^-?\s*(?:#|(?:assign|layout)\s)/.test(code);
}
