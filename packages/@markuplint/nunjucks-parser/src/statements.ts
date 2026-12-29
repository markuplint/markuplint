import type { StatementEvent } from '@markuplint/parser-utils';

/** The tags whose content is text */
const RAW: ReadonlySet<string> = new Set(['raw', 'verbatim', 'comment']);

/**
 * The tags without a branch that render their content where it is written, with nothing around it. A `block` does so in the
 * template that has it, and in the place of the one of the same name when the template extends another one.
 *
 * @see https://mozilla.github.io/nunjucks/templating.html#block
 * @see https://jinja.palletsprojects.com/en/stable/templates/#list-of-control-structures
 * @see https://twig.symfony.com/doc/3.x/tags/index.html
 * @see https://docs.djangoproject.com/en/stable/ref/templates/builtins/#built-in-tag-reference
 */
const IN_PLACE: ReadonlySet<string> = new Set([
	...RAW,
	'apply',
	'autoescape',
	'block',
	'blocktrans',
	'blocktranslate',
	'cache',
	'filter',
	'ifchanged',
	'ifequal',
	'ifnotequal',
	'language',
	'localize',
	'localtime',
	'sandbox',
	'spaceless',
	'timezone',
	'trans',
	'with',
]);

/** `{% set a = 1 %}`, which has no content and no end, unlike `{% set a %}…{% endset %}`. A `=` in a filter is not the one: `{% set a | b(c="d") %}` */
const ASSIGNMENT = /^[\w\s,.]*=/;

/**
 * Reads what a tag of Nunjucks does to the statements of the template. The tags of Jinja, Twig and Django that have the same
 * syntax are read as well, as their templates are written for this parser too.
 *
 * A tag that is not known may have an end or none, and an `else` in it is its own (`{% ifchanged %}` of Django). Its
 * content is not in the element around the tag, as far as is known: `call` gives it to a macro, `macro` and `set` (`capture`
 * in other engines) keep it for another place, `embed` puts it in another template, and a tag that a project adds may do any
 * of these.
 *
 * A `case` goes on in the next one only when it is empty, so two of them are never rendered together.
 *
 * @param code - The code between `{%` and `%}`
 * @returns What the tag does
 * @see https://mozilla.github.io/nunjucks/templating.html#tags
 * @see https://mozilla.github.io/nunjucks/templating.html#call
 * @see https://mozilla.github.io/nunjucks/templating.html#set
 * @see https://mozilla.github.io/nunjucks/api.html#custom-tags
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
	if (name === 'set' && ASSIGNMENT.test(expression)) {
		return [];
	}
	return name.startsWith('end') && name !== 'end'
		? [{ kind: 'close', name: name.slice('end'.length) }]
		: [
				{
					kind: 'open',
					name,
					mayHaveNoEnd: true,
					isRaw: RAW.has(name),
					givesContent: !IN_PLACE.has(name),
				},
			];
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
