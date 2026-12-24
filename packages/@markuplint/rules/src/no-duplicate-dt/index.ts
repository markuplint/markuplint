import type { Element } from '@markuplint/ml-core';

import { createRule } from '@markuplint/ml-core';
import { trimAsciiWhitespace } from '@markuplint/shared';

import { getKnownTextContent, getRepeatedElements, getReportScope, isTurnedOff } from '../helpers.js';
import { getReportedNode, selectContentOwners } from '../rendered-children.js';

import meta from './meta.js';

/**
 * The names of a `dl` are the `dt`s of its own groups, those that a component renders itself included. A name whose
 * text the markup does not tell is not compared, and neither are two of which the markup may render one or the other
 * (`areRenderedTogether` of `@markuplint/ml-core`).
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
				if (!dt.matches(':scope > dt, :scope > div > dt', dl) || isTurnedOff(dt)) {
					continue;
				}
				// Support for alternative text for images and accessible names for contained elements
				// is not yet implemented; currently only textContent is used for comparison.
				const name = trimAsciiWhitespace(getKnownTextContent(dt) ?? '');
				if (name) {
					dtsOfName.set(name, [...(dtsOfName.get(name) ?? []), dt]);
				}
			}

			for (const dt of [...dtsOfName.values()].flatMap(dts => getRepeatedElements(dts, true))) {
				const scope = getReportScope(getReportedNode(dt), dl);
				if (scope) {
					report({ ...scope, message: t('{0} {1:c}', t('The {0}', 'name'), 'duplicated') });
				}
			}
		}
	},
});
