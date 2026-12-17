import { createRule } from '@markuplint/ml-core';
import { regexParser } from '@markuplint/shared';

import { match } from '../helpers.js';

import meta from './meta.js';

/** Configuration options for the `no-event-handler-attr` rule. */
type Options = {
	/** Attribute name pattern(s) to exclude from the check. */
	ignore?: string | string[];
};

/**
 * Extracts the event name from an attribute name by stripping the `on` prefix
 * and lowercasing. Returns `null` if the attribute is not an event handler.
 */
function extractEventName(attrName: string): string | null {
	const m = /^on(.+)/i.exec(attrName);
	return m?.[1] ? m[1].toLowerCase() : null;
}

/**
 * Tests whether an event name matches a pattern. The pattern is either a plain
 * string (compared case-insensitively) or a regex literal (`/pattern/flags`).
 */
function matchEventName(eventName: string, pattern: string): boolean {
	const re = regexParser(pattern);
	return re ? re.test(eventName) : eventName === pattern.toLowerCase();
}

export default createRule<boolean | readonly string[], Options>({
	meta: meta,
	defaultSeverity: 'warning',
	defaultOptions: {},
	async verify({ document, report, t }) {
		await document.walkOn('Attr', attr => {
			// A prop that the component may take for itself is not an attribute that the markup tells (`MLAttr#mayBeConsumed`)
			if (attr.mayBeConsumed) {
				return;
			}
			if (attr.ownerElement.elementType !== 'html') {
				return;
			}

			// Framework directives that resolve to an `onXxx` name (Vue `@click`, Alpine
			// `x-on:click`, htmx `hx-on:click`, Svelte `on:click`) are excluded: they never
			// reach the DOM as a literal inline-handler attribute, and each framework
			// documents them as its recommended event-binding idiom.
			if (attr.isDirective) {
				return;
			}

			const ignoreList = Array.isArray(attr.rule.options.ignore)
				? attr.rule.options.ignore
				: attr.rule.options.ignore
					? [attr.rule.options.ignore]
					: [];

			const name = attr.name;

			for (const ignore of ignoreList) {
				if (match(name, ignore)) {
					return;
				}
			}

			const eventName = extractEventName(name);
			if (eventName == null) {
				return;
			}

			const { value } = attr.rule;

			if (value === true) {
				report({
					scope: attr,
					raw: attr.raw,
					line: attr.startLine,
					col: attr.startCol,
					message: t('{0} is disallowed', t('the "{0*}" {1}', name, 'attribute')),
				});
				return;
			}

			if (Array.isArray(value)) {
				for (const pattern of value) {
					if (matchEventName(eventName, pattern)) {
						report({
							scope: attr,
							raw: attr.raw,
							line: attr.startLine,
							col: attr.startCol,
							message: t('{0} is disallowed', t('the "{0*}" {1}', name, 'attribute')),
						});
						return;
					}
				}
			}
		});
	},
});
