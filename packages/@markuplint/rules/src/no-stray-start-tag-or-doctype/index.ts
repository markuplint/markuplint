import { createRule } from '@markuplint/ml-core';

import { getStrayTags } from '../stray-tags.js';
import meta from './meta.js';

/**
 * Reports what the author wrote as an element or a doctype and the parser ignores, so that it is not in the document: a
 * start tag that is not allowed where it is (`<td>` in a `div`, a `form` in a `form`), a doctype that is not at the start,
 * and a start tag that the file ends in. Its attributes are not in the document either, but those of a second `<html>`
 * that the first one does not have, which the parser adds to the first one.
 *
 * No other rule sees them, as those read the elements that the document has. A `body` start tag is reported by
 * `no-stray-head-or-body-tag`, unless the file ends in it.
 *
 * There is no fix: to remove the tag does not change the document, but it drops what the author meant to write.
 *
 * `mirrorsParseErrorCodes` is not declared, as the rule leaves alone what depends on a template language (`getStrayTags`), and
 * the parser reports its error there.
 *
 * @see https://html.spec.whatwg.org/multipage/parsing.html#parse-errors
 * @see https://html.spec.whatwg.org/multipage/parsing.html#parsing-main-inbody
 */
export default createRule<boolean>({
	meta: meta,
	verify({ document, report, t }) {
		for (const { node, kind, name, isUnclosed, isUncertain } of getStrayTags(document)) {
			if (node.rule.disabled || kind === 'endtag' || isUncertain || (name === 'body' && !isUnclosed)) {
				continue;
			}
			report({
				scope: node,
				message: t(
					'{0} detected',
					kind === 'doctype'
						? t('a stray doctype')
						: isUnclosed
							? t('an unclosed "{0*}" start tag', name)
							: t('a stray "{0*}" start tag', name),
				),
			});
		}
	},
});
