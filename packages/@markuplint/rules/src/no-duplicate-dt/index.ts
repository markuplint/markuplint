import { createRule } from '@markuplint/ml-core';

import { getChildElementsOfEveryBranch, getRepeatedElements, getReportScope, isTurnedOff } from '../helpers.js';

import meta from './meta.js';
import { trimAsciiWhitespace } from '@markuplint/shared';

export default createRule({
	meta: meta,
	defaultSeverity: 'warning',
	verify({ document, report, t }) {
		const dlList = [...document.deepQuerySelectorAll('dl')];
		for (const dl of dlList) {
			const dtList = getChildElementsOfEveryBranch(dl).flatMap(child =>
				child.matches('div') ? getChildElementsOfEveryBranch(child) : [child],
			);

			const groups = new Map<string, typeof dtList>();
			for (const dt of dtList) {
				if (!dt.matches('dt') || isTurnedOff(dt)) {
					continue;
				}
				// Support for alternative text for images and accessible names for contained elements
				// is not yet implemented; currently only textContent is used for comparison.
				const name = trimAsciiWhitespace(dt.textContent ?? '');
				if (name) {
					groups.set(name, [...(groups.get(name) ?? []), dt]);
				}
			}

			for (const dt of [...groups.values()].flatMap(group => getRepeatedElements(group))) {
				const scope = getReportScope(dt, dl);
				if (scope) {
					report({ ...scope, message: t('{0} {1:c}', t('The {0}', 'name'), 'duplicated') });
				}
			}
		}
	},
});
