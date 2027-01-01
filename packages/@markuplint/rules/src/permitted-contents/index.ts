import type { ChildNode, Mode, Options, TagRule } from './types.js';
import type { Translator } from '@markuplint/i18n';

import { createRule } from '@markuplint/ml-core';

import { getTextOfEveryRender, isTurnedOff, scopeAt } from '../helpers.js';
import { getReportedNode } from '../rendered-children.js';

import { validateAroundGiven } from './around-given.js';
import { contentModel, findTagRule, hasSpec, hasTagRule } from './content-model.js';
import { normalizeTagRules } from './normalize-tag-rules.js';
import meta from './meta.js';
import { clearTransparentMode, transparentMode } from './represent-transparent-nodes.js';
import { getWrittenName } from './utils.js';
import { getContentOwner, hasMutableChildNodes, isContentMutable } from './slot-content.js';

export default createRule<TagRule[], Options>({
	meta: meta,
	defaultValue: [],
	defaultOptions: {
		ignoreHasMutableChildren: true,
		evaluateConditionalChildNodes: false,
	},
	async verify({ document, report, t }) {
		await document.walkOn('Element', el => {
			// Build the mode list. `'pretended'` always runs.
			// `'tag-rule'` additionally fires when the user has declared a content model for an element that the
			// specification has: the setting limits the content model of the specification and does not replace it, so each
			// is checked on its own. What both tell of a node is reported once, as `report` leaves out a repeated message.
			// `'origin'` additionally fires when the element is pretending and
			// the user has declared a content model keyed on its original AST name, so
			// that user-defined custom-tag rules are not silently bypassed by pretending
			// (see issue #3739).
			const tagRules = normalizeTagRules(el.rule.value);
			const modes: Mode[] = ['pretended'];
			const owner = getContentOwner(el, 'pretended');
			if (hasSpec(owner) && findTagRule(owner, tagRules)) {
				modes.push('tag-rule');
			}
			if (el.pretenderContext?.type === 'pretender' && tagRules.some(r => hasTagRule(el, r))) {
				modes.push('origin');
			}

			/**
			 * The setting is that of the node, then that of the element whose contents are checked. A node that is turned off
			 * is reported all the same: that says nothing but that its own contents are not checked.
			 */
			// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
			const scopeOf = (node: ChildNode) => {
				const scope = getReportedNode(node);
				return isTurnedOff(scope) || (el.selectedRule && !scope.selectedRule) ? scopeAt(scope, el) : { scope };
			};

			for (const mode of modes) {
				const results = [
					...contentModel(el, tagRules, el.rule.options, mode),
					...(mode === 'pretended' ? validateAroundGiven(el, tagRules, el.rule.options) : []),
				];
				for (const { type, scope, query, hint } of results) {
					let message = '';
					// A hint of another pattern than the one that `query` is of says nothing about it
					const need = hint.alternatives?.includes(query) ? hint.alternatives.join(', ') : query;

					if (hint.max != null) {
						message =
							t('there is more content than it needs') +
							t('. ') +
							t('the max number of elements required is {0}', `${hint.max}`);
					}

					switch (type) {
						case 'MATCHED':
						case 'MATCHED_ZERO': {
							break;
						}
						case 'MISSING_NODE_ONE_OR_MORE': {
							if (
								el.rule.options.ignoreHasMutableChildren &&
								(!scope.is(scope.ELEMENT_NODE) ||
									hasMutableChildNodes(scope, mode, query) ||
									isContentMutable(el, mode))
							) {
								break;
							}

							message =
								message ||
								t('Require {0}', t('one or more elements')) +
									t('. ') +
									'(' +
									t('Need "{0*}"', need) +
									')';

							report({
								...scopeOf(scope),
								message,
							});
							break;
						}
						case 'MISSING_NODE_REQUIRED': {
							if (
								el.rule.options.ignoreHasMutableChildren &&
								(!scope.is(scope.ELEMENT_NODE) ||
									hasMutableChildNodes(scope, mode, query) ||
									isContentMutable(el, mode))
							) {
								break;
							}

							message =
								message ||
								t('Require {0}', t('an {0}', 'element')) + t('. ') + '(' + t('Need "{0*}"', need) + ')';

							report({
								...scopeOf(scope),
								message,
							});
							break;
						}
						case 'UNEXPECTED_EXTRA_NODE': {
							const not = hint.not ?? scope;
							const owner = hint.owner ?? getContentOwner(el, mode);

							message =
								message ||
								(transparentMode.has(scope) && !hint.owner
									? t(
											'{0} is not allowed in {1} through the transparent model in this context',
											name(not, t, mode),
											name(owner, t, mode),
										)
									: t(
											'{0} is not allowed in {1} in this context',
											name(not, t, mode),
											name(owner, t, mode),
										));

							report({
								...scopeOf(not),
								message,
							});
							break;
						}
						case 'TRANSPARENT_MODEL_DISALLOWS': {
							const not = hint.not ?? scope;
							const tp = hint.transparent ?? el;

							report({
								...scopeOf(not),
								message: t(
									'{0} is {1} but {2}',
									name(tp, t, mode),
									t('a {0}', 'transparent model'),
									t('also disallows {0} in this context', name(not, t, mode)),
								),
							});
							break;
						}
						case 'NOTHING': {
							report({
								scope: el,
								message: t('{0} disallows {1}', t('the {0}', 'element'), 'contents'),
							});
							break;
						}
						default: {
							throw new Error('Unreachable code');
						}
					}
				}

				// Clear the per-element transparent-model tracker between passes so that
				// errors reported in one mode do not carry the "through the transparent
				// model" phrasing into the other mode's diagnostics.
				clearTransparentMode();
			}
		});
	},
});

/**
 * Generates a localized, human-readable name for a child node based on its type.
 * Used in error messages to describe the offending node (e.g., 'the "div" element',
 * 'the text node', 'the doctype', 'the code block'). Code whose text is told (`{'a'}`) is a text node. A comment is not
 * named: it is ignored when a content model is evaluated.
 *
 * In `'origin'` mode, uses {@link getWrittenName} so that the diagnostic refers
 * to the original AST identity (e.g. the component name `"Breadcrumbs"`) rather
 * than the pretender target (`"nav"`). The other modes print the visible `localName`.
 *
 * @param scope - The child node to generate a name for.
 * @param t - The translator function for localized message formatting.
 * @param mode - Which identity to surface in the message.
 * @returns A localized string describing the node.
 */
function name(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	scope: ChildNode,
	t: Translator,
	mode: Mode,
) {
	if (scope.is(scope.ELEMENT_NODE)) {
		const displayName = mode === 'origin' || scope.renamedFrom ? getWrittenName(scope) : scope.localName;
		return t('the "{0*}" {1}', displayName, 'element');
	}
	if (getTextOfEveryRender(scope) !== null) {
		return t('the {0}', 'text node');
	}
	if (scope.is(scope.DOCUMENT_TYPE_NODE)) {
		return t('the {0}', 'doctype');
	}
	if (scope.is(scope.MARKUPLINT_PREPROCESSOR_BLOCK)) {
		return t('the {0}', 'code block');
	}
	return t('the {0}', 'node');
}
