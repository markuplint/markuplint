import { createRule, getAttrSpecs } from '@markuplint/ml-core';

import { findAttrSpec, namePatternOf } from '../helpers.js';

import meta from './meta.js';

/** The enforced letter case for attribute names. */
export type Value = 'lower' | 'upper';

export default createRule<Value>({
	meta: meta,
	defaultSeverity: 'warning',
	defaultValue: 'lower',
	async verify({ document, report, t }) {
		// JSX props (`onClick`, `suppressHydrationWarning`) are JavaScript identifiers,
		// not case-insensitive HTML attribute names; lowercasing them breaks the app.
		if (document.attrNameCaseSensitive) {
			return;
		}
		await document.walkOn('Attr', attr => {
			// A prop that the component may take for itself is not an attribute that the markup tells (`MLAttr#mayBeConsumed`)
			if (attr.mayBeConsumed) {
				return;
			}
			const el = attr.ownerElement;
			if (el.elementType !== 'html') {
				return;
			}

			const value = attr.rule.value;

			const ms = attr.rule.severity === 'error' ? 'must' : 'should';
			const deny = value === 'lower' ? /[A-Z]/ : /[a-z]/;
			const cases = value === 'lower' ? 'lower' : 'upper';
			const message = t(`{0} ${ms} be {1}`, t('{0} of {1}', 'attribute names', 'HTML elements'), `${cases}case`);
			const attrSpecs = getAttrSpecs(el, document.specs);

			/**
			 * Ignore when it has the potential name,
			 * it Interprets `tabIndex` to `tabindex` in JSX for example.
			 */
			if (attr.nameNode?.raw !== attr.name) {
				return;
			}

			const name = attr.name;

			const spec = attrSpecs ? findAttrSpec(attrSpecs, attr) : undefined;

			if (el.isForeignElement) {
				// What the browser has for the name is the spelling of the spec, whatever the option says. A family
				// of names (`data-*`) has no spelling to compare with: its members are told by `findAttrSpec`.
				if (spec && namePatternOf(spec) === null && spec.name !== name) {
					const nameNode = attr.nameNode;
					report({
						scope: attr,
						line: nameNode?.startLine,
						col: nameNode?.startCol,
						raw: nameNode?.raw,
						message: t(`{0} ${ms} be {1}`, t('the "{0*}" {1}', name, 'attribute'), `"${spec.name}"`),
						fix: nameNode ? fixer => fixer.replaceText(nameNode, spec.name) : undefined, // eslint-disable-line @typescript-eslint/strict-boolean-expressions
					});
				}
				return;
			}

			if (spec?.caseSensitive) {
				return;
			}

			if (deny.test(name)) {
				const nameNode = attr.nameNode;
				const fixedName = value === 'lower' ? name.toLowerCase() : name.toUpperCase();
				report({
					scope: attr,
					line: nameNode?.startLine,
					col: nameNode?.startCol,
					raw: nameNode?.raw,
					message,
					fix: nameNode ? fixer => fixer.replaceText(nameNode, fixedName) : undefined, // eslint-disable-line @typescript-eslint/strict-boolean-expressions
				});
			}
		});
	},
});
