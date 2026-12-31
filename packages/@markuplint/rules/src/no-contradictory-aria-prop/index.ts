import type { Options } from '../wai-aria/types.js';

import { createRule, ariaSpecs, getAttrSpecs, getSpec } from '@markuplint/ml-core';
import { ARIA_RECOMMENDED_VERSION, getComputedRole } from '@markuplint/ml-spec';

import { checkingContradictoryAriaProp } from '../wai-aria/checkings/contradictory-aria-prop.js';
import { defaultOptions } from '../wai-aria/default-options.js';
import { getAriaAttrs } from '../helpers.js';
import meta from './meta.js';

/**
 * Split from the former `wai-aria-implicit-props` rule (#3989): the
 * "contradictory" half. See `checkingContradictoryAriaProp`'s JSDoc for the
 * full spec citation. Must-level (ARIA in HTML §4.2 conformance), so this rule
 * uses the default `error` severity — contrast `no-redundant-aria-prop`'s
 * should-level `warning`, which the former combined rule used uniformly.
 */
export default createRule<boolean, Options>({
	meta,
	defaultOptions,
	async verify({ document, report }) {
		await document.walkOn('Element', el => {
			const elSpec = getSpec(el, document.specs.specs);
			// An element without a spec (a custom element) has the ARIA attributes, as every HTML element has
			if (elSpec && !elSpec.globalAttrs['#ARIAAttrs']) return;
			const propAttrs = getAriaAttrs(el);
			if (propAttrs.length === 0) return;
			const ariaVersion =
				el.rule.options?.version ?? document.ruleCommonSettings?.ariaVersion ?? ARIA_RECOMMENDED_VERSION;
			const { props: propSpecs } = ariaSpecs(document.specs, ariaVersion);
			const attrSpecs = getAttrSpecs(el, document.specs);
			const role = getComputedRole(document.specs, el, ariaVersion).role?.name;
			for (const attr of propAttrs) {
				report(checkingContradictoryAriaProp({ attr, propSpecs, attrSpecs, role }));
			}
		});
	},
});
