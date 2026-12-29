import type { StatementEvent } from '@markuplint/parser-utils';

/** The helpers of Handlebars that render their content once or not at all */
const CONDITIONALS: ReadonlySet<string> = new Set(['if', 'unless', 'with']);

/**
 * The names of helpers that projects have for a condition or a loop: `ifEquals`, `each-in`, `eq`. They render their content
 * where it is written.
 *
 * @see https://github.com/helpers/handlebars-helpers/blob/master/lib/comparison.js
 */
const NAME_OF_STATEMENT =
	/^(?:if|unless|each|with)(?![a-z])|^(?:and|compare|contains|eq|forEach|gte?|has|is|isFalsey|isTruthy|isnt|let|lte?|ne|neither|not|or)$/;

/**
 * Reads what a tag of Mustache or Handlebars does to the statements of the template.
 *
 * - `{{#a}}` is rendered for each item of `a`, and `{{^a}}` when there is none. They are the two branches of one statement
 *   when one comes right after the other, as Mustache has no `else`
 * - A block with arguments is one of a helper that the project has (`{{#link-to "a"}}`), which may do anything with its
 *   content, so the content is not in the element around it as far as is known. When it has an `else`, a helper renders one
 *   of the two (`options.fn` and `options.inverse`), as a condition does
 * - The content of a partial, of an inline partial and of a parent of Mustache (`{{#> a}}`, `{{#*inline "a"}}`, `{{<a}}`)
 *   is rendered in the place that the other template has for it, or not at all
 * - The content of a block of Mustache (`{{$a}}`) is rendered as if the tags were not there, unless another template has
 *   something else for it
 *
 * @param code - The code between `{{` and `}}`
 * @returns What the tag does
 * @see https://handlebarsjs.com/guide/builtin-helpers.html
 * @see https://handlebarsjs.com/guide/block-helpers.html#conditionals
 * @see https://handlebarsjs.com/guide/block-helpers.html#chaining-blocks-with-else
 * @see https://handlebarsjs.com/guide/partials.html#partial-blocks
 * @see https://handlebarsjs.com/guide/partials.html#inline-partials
 * @see https://mustache.github.io/mustache.5.html
 */
export function readStatements(code: string): readonly StatementEvent[] {
	const source = code.replace(/^~/, '').replace(/~$/, '').trim();
	const mark = /^(?:#>|#\s*\*|[#^/<$])/.exec(source)?.[0] ?? '';
	const [name, expression] = splitFirstWord(source.slice(mark.length).trim());
	switch (mark) {
		case '/': {
			return [{ kind: 'close', name }];
		}
		case '#': {
			if (CONDITIONALS.has(name)) {
				return [{ kind: 'open', name, type: 'if', expression: conditionOf(name, expression) }];
			}
			if (name === 'each') {
				return [{ kind: 'open', name, type: 'each', expression }];
			}
			return [
				expression === ''
					? { kind: 'open', name, type: 'each', expression: name, pair: name }
					: {
							kind: 'open',
							name,
							mayBranch: true,
							expression: `${name} ${expression}`,
							givesContent: !NAME_OF_STATEMENT.test(name),
						},
			];
		}
		case '^': {
			return [
				name === ''
					? { kind: 'next', type: 'else' }
					: { kind: 'open', name, type: 'if', expression: `^${name}`, pair: name },
			];
		}
		case '': {
			if (name !== 'else') {
				return [];
			}
			const [helper, condition] = splitFirstWord(expression);
			if (helper === '') {
				return [{ kind: 'next', type: 'else' }];
			}
			// The `else` after it is the one of the list, and not of the statement
			if (helper === 'each') {
				return [{ kind: 'unknown' }];
			}
			return [
				{
					kind: 'next',
					type: 'if:elseif',
					expression: CONDITIONALS.has(helper) ? conditionOf(helper, condition) : `${helper} ${condition}`,
				},
			];
		}
		default: {
			return [{ kind: 'open', name, givesContent: mark !== '$' }];
		}
	}
}

function conditionOf(helper: string, expression: string) {
	return helper === 'unless' ? `!(${expression})` : expression;
}

function splitFirstWord(code: string): readonly [word: string, rest: string] {
	const end = code.search(/\s/);
	return end === -1 ? [code, ''] : [code.slice(0, end), code.slice(end).trim()];
}
