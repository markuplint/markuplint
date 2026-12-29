import type { StatementEvent } from '@markuplint/parser-utils';

/** The tags whose content is text, or is not rendered */
const RAW: ReadonlySet<string> = new Set(['raw', 'comment', 'doc']);

/**
 * The tags without a branch that render their content where it is written, with nothing around it
 *
 * @see https://shopify.dev/docs/api/liquid/tags/paginate
 * @see https://github.com/Shopify/liquid/blob/main/lib/liquid/tags/ifchanged.rb
 */
const IN_PLACE: ReadonlySet<string> = new Set([...RAW, 'ifchanged', 'paginate']);

/**
 * Reads what a tag of Liquid does to the statements of the template.
 *
 * A tag that is not known may have an end or none (`{% form 'a' %}…{% endform %}`, `{% section 'a' %}`), and an `else`
 * in it is its own. Its content is not in the element around the tag, as far as is known: `tablerow` renders the `tr` and
 * the `td` around it, `form` the `form`, `capture` keeps it in a variable, and a tag that a site adds may do any of these
 * (`{% highlight %}` of Jekyll).
 *
 * @param code - The code between `{%` and `%}`
 * @returns What the tag does
 * @see https://shopify.github.io/liquid/tags/control-flow/
 * @see https://shopify.github.io/liquid/tags/iteration/
 * @see https://shopify.github.io/liquid/tags/variable/
 * @see https://shopify.dev/docs/api/liquid/tags/form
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
		: [{ kind: 'open', name, mayHaveNoEnd: true, isRaw: RAW.has(name), givesContent: !IN_PLACE.has(name) }];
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
