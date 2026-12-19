import type { UnsupportedResult } from './compat-data.js';

import { createRule } from '@markuplint/ml-core';

import { createIgnoreFeaturesLookup } from '../helpers.js';
import { checkAttributeSupport, checkElementSupport } from './compat-data.js';
import meta from './meta.js';
import { clearBrowserslistCache, resolveTargetBrowsers } from './resolve-browsers.js';

/**
 * Options for the `no-unsupported-browser-features` rule.
 */
type Options = {
	/** A browserslist query to override project configuration. */
	readonly browserslist?: string | readonly string[];
	/** Explicit path to a browserslist configuration file. */
	readonly browserslistConfig?: string;
	/** Browserslist environment name (e.g., "production"). */
	readonly browserslistEnv?: string;
	/**
	 * Features to ignore: an element name ("dialog"), an attribute of an element ("input[list]") or a family
	 * of attribute names of an element ("p[msg-*]", which ignores every member of the family). The
	 * element name is compared as the document compares tag names, the attribute name as the DOM
	 * compares it with the attribute that is checked. A key that names no feature (a selector such as
	 * `input[type=text]`) is an error: see `IGNORE_FEATURE_PATTERN` of `../helpers.ts`.
	 */
	readonly ignoreFeatures?: readonly string[];
};

export default createRule<boolean, Options>({
	meta: meta,
	defaultSeverity: 'warning',
	defaultOptions: {},
	async verify({ document, report, t }) {
		const options = document.rule.options;
		const targetBrowsers = resolveTargetBrowsers(document.filename, {
			browserslist: options.browserslist,
			browserslistConfig: options.browserslistConfig,
			browserslistEnv: options.browserslistEnv,
		});

		// Without a browserslist configuration, there is nothing to check against.
		if (targetBrowsers == null || targetBrowsers.length === 0) {
			return;
		}

		const ignored = createIgnoreFeaturesLookup(document.tagNameCaseSensitive, options.ignoreFeatures);

		await document.walkOn('Element', async el => {
			// Web components and authored elements (JSX/Vue/Svelte) reach this rule
			// via `pretenders`: they masquerade as a known HTML element on `el.localName`,
			// so BCD lookups below resolve correctly. See #3740.
			if (
				el.namespaceURI !== 'http://www.w3.org/1999/xhtml' ||
				(el.elementType !== 'html' && el.pretenderContext?.type !== 'pretender')
			) {
				return;
			}

			const elName = el.localName;
			const elIgnoreFeatures = el.rule.options.ignoreFeatures;

			if (!ignored.isElementIgnored(elIgnoreFeatures, elName)) {
				const unsupported = await checkElementSupport(elName, targetBrowsers);
				if (unsupported.length > 0) {
					report({
						scope: el,
						message: __formatUnsupportedMessage(t, elName, 'element', unsupported),
					});
				}
			}

			for (const attr of el.attributes) {
				// A prop that the component may take for itself is not an attribute that the markup tells (`MLAttr#mayBeConsumed`)
				if (attr.mayBeConsumed) {
					continue;
				}
				if (attr.isDirective) {
					continue;
				}

				const attrName = attr.name;

				if (ignored.isAttrIgnored(elIgnoreFeatures, elName, attr)) {
					continue;
				}

				const unsupported = await checkAttributeSupport(elName, attrName, targetBrowsers, attr);
				if (unsupported.length > 0) {
					report({
						scope: attr,
						line: attr.nameNode?.startLine,
						col: attr.nameNode?.startCol,
						raw: attr.nameNode?.raw,
						message: __formatUnsupportedMessage(t, attrName, 'attribute', unsupported),
					});
				}
			}
		});

		clearBrowserslistCache();
	},
});

/**
 * Format an unsupported feature message listing affected browsers.
 *
 * The double-underscore prefix marks this as exposed only for testing: the browsers a feature
 * was removed from are not reachable through the data of the dependencies.
 */
export function __formatUnsupportedMessage(
	t: Parameters<Parameters<typeof createRule>[0]['verify']>[0]['t'],
	featureName: string,
	featureType: string,

	unsupported: readonly UnsupportedResult[],
): string {
	const browserDetails = unsupported
		.map(u => {
			if (u.addedVersion === false) {
				if (u.removedVersion) {
					return t('{0*} (removed in {1*})', u.displayName, u.removedVersion);
				}
				return t('{0*} (not supported)', u.displayName);
			}
			return t('{0*} (added in {1*}, target: {2*})', u.displayName, u.addedVersion, u.targetVersion);
		})
		.join(', ');

	return t('{0} is not supported in {1*}', t('the "{0*}" {1}', featureName, featureType), browserDetails);
}
