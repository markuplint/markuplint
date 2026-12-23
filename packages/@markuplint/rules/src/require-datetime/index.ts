import type { Lang } from './types.js';

import { createRule } from '@markuplint/ml-core';
import { check } from '@markuplint/types';

import meta from './meta.js';
import { getCandidateDatetimeString } from './utils.js';
import { trimAsciiWhitespace } from '@markuplint/shared';

/**
 * Configuration options for the require-datetime rule.
 */
type Options = {
	/** Languages to read the text with, for the value that the message suggests. */
	langs?: Lang[];
};

export default createRule<boolean, Options>({
	meta: meta,
	defaultOptions: {
		langs: undefined,
	},
	verify({ document, report, t }) {
		for (const time of document.deepQuerySelectorAll('time:not([datetime])')) {
			if (time.rule.disabled) {
				continue;
			}

			// The text of the element is the text of its descendants, which a component may render
			if (time.hasMutableChildren() || [...time.querySelectorAll('*')].some(el => el.isUnresolvedComponent())) {
				continue;
			}

			const content = trimAsciiWhitespace(time.textContent);
			const result = check(content, 'DateTime');

			if (result.matched) {
				continue;
			}

			const candidate = getCandidateDatetimeString(content, time.rule.options.langs);

			if (candidate) {
				report({
					scope: time,
					message: t('need {0*}', `datetime="${candidate}"`),
				});
				continue;
			}

			report({
				scope: time,
				message: t('need {0}', t('the "{0*}" {1}', 'datetime', 'attribute')),
			});
		}
	},
});
