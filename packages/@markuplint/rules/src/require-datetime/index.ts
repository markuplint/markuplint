import type { Lang } from './types.js';

import { createRule } from '@markuplint/ml-core';
import { check } from '@markuplint/types';

import { getKnownTextContent } from '../helpers.js';
import { getReportScope, selectContentOwners } from '../rendered-children.js';

import meta from './meta.js';
import { getCandidateDatetimeString } from './utils.js';
import { trimAsciiWhitespace } from '@markuplint/shared';

/**
 * Configuration options for the require-datetime rule.
 */
type Options = {
	/** Languages to use when parsing natural language date/time text content. */
	langs?: Lang[];
};

export default createRule<boolean, Options>({
	meta: meta,
	defaultOptions: {
		langs: undefined,
	},
	verify({ document, report, t }) {
		for (const time of selectContentOwners(document, 'time:not([datetime])')) {
			// The text of the element is the text of its descendants, which a component may render
			const text = getKnownTextContent(time);
			if (text === null) {
				continue;
			}

			const content = trimAsciiWhitespace(text);
			const result = check(content, 'DateTime');

			if (result.matched) {
				continue;
			}

			const candidate = getCandidateDatetimeString(content, time.rule.options.langs);

			if (candidate) {
				report({
					scope: getReportScope(time),
					message: t('need {0*}', `datetime="${candidate}"`),
				});
				continue;
			}

			report({
				scope: getReportScope(time),
				message: t('need {0}', t('the "{0*}" {1}', 'datetime', 'attribute')),
			});
		}
	},
});
