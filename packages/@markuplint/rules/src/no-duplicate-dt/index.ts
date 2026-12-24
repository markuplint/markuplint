import type { Element } from '@markuplint/ml-core';

import { createRule } from '@markuplint/ml-core';
import { trimAsciiWhitespace } from '@markuplint/shared';

import { areRenderedTogether, getKnownTextContent } from '../helpers.js';
import { getReportScope, selectContentOwners } from '../rendered-children.js';

import meta from './meta.js';

/**
 * The names of a `dl` are the `dt`s of its own groups, those that a component renders itself included. A name whose
 * text the markup does not tell is not compared, and neither are two of which the markup may render one or the other
 * ({@link areRenderedTogether}).
 *
 * @see https://html.spec.whatwg.org/multipage/grouping-content.html#the-dl-element
 * > Within a single dl element, there should not be more than one dt element for each name.
 */
export default createRule({
	meta: meta,
	defaultSeverity: 'warning',
	verify({ document, report, t }) {
		for (const dl of selectContentOwners(document, 'dl')) {
			const dtsOfName = new Map<string, Element<any, any>[]>();
			for (const dt of dl.elementsInTreeOrder()) {
				if (!dt.matches(':scope > dt, :scope > div > dt', dl)) {
					continue;
				}
				// Support for alternative text for images and accessible names for contained elements
				// is not yet implemented; currently only textContent is used for comparison.
				const name = trimAsciiWhitespace(getKnownTextContent(dt) ?? '');
				if (!name) {
					continue;
				}
				const dts = dtsOfName.get(name) ?? [];
				if (dts.some(other => areRenderedTogether(other, dt))) {
					report({
						scope: getReportScope(dt),
						message: t('{0} {1:c}', t('The {0}', 'name'), 'duplicated'),
					});
				}
				dtsOfName.set(name, [...dts, dt]);
			}
		}
	},
});
