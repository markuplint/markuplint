import { createRule } from '@markuplint/ml-core';

import { getStrayTags } from '../stray-tags.js';
import meta from './meta.js';

/**
 * HTML LS "in body" insertion mode:
 *
 * > A start tag whose tag name is "body": Parse error. If the stack of open
 * > elements has only one node on it, or if the second element on the stack
 * > of open elements is not a body element, or if there is a template
 * > element on the stack of open elements, or if the parser's fragment parser
 * > abort requested is true, then ignore the token. […]
 * > Otherwise: Set the frameset-ok flag to "not ok" […]
 *
 * "in body" insertion mode, "Any other end tag":
 *
 * > Initialize node to be the current node (the bottommost node of the
 * > stack). Loop: If node is an HTML element with the same tag name as the
 * > token: […] Otherwise, if node is in the special category, then this is a
 * > parse error; ignore the token, and return.
 *
 * Neither of these fires by the presence of disallowed `<head>` content
 * itself (the "in head" insertion mode's own "Anything else" clause that
 * pops an implicitly-invalid element out of head carries no "parse error"
 * wording) — they fire only when the *source* still contains a literal
 * `</head>` or `<body>` token that arrives once the parser has moved on.
 * `@markuplint/html-parser` makes an invalid node (`MLASTInvalid`) of a tag
 * that the tree constructor discards. It is a bogus text in the document,
 * which is what this rule reads (`getStrayTags`).
 *
 * @see https://html.spec.whatwg.org/multipage/parsing.html#parsing-main-inbody
 */
export default createRule<boolean>({
	meta: meta,
	verify({ document, report, t }) {
		for (const { node, kind, name, isUnclosed, isUncertain } of getStrayTags(document)) {
			if (node.rule.disabled || isUnclosed || isUncertain) {
				continue;
			}

			if (kind === 'endtag' && name === 'head') {
				report({
					scope: node,
					message: t('{0} detected', t('a stray "{0*}" end tag', 'head')),
				});
			}

			if (kind === 'starttag' && name === 'body') {
				report({
					scope: node,
					message: t('{0} detected', t('a duplicate "{0*}" start tag', 'body')),
				});
			}
		}
	},
});
