import type { ChildNode } from '@markuplint/ml-core';

import { createRule, isPretenderDeclaredElement, isRenderedByAnotherPart } from '@markuplint/ml-core';
import { ARIA_RECOMMENDED_VERSION, mayBeFocusable } from '@markuplint/ml-spec';

import { getReportScope, isAttrUnknown } from '../helpers.js';

import meta from './meta.js';
import { hasText } from '@markuplint/shared';

/**
 * Command values from the Invoker Commands API that relate to popover behavior.
 * Comparison is case-insensitive per the HTML spec.
 */
const POPOVER_COMMANDS = new Set(['toggle-popover', 'show-popover', 'hide-popover']);

/**
 * A popover that a component renders by itself (`isPretenderDeclaredElement` of `@markuplint/ml-core`) is not
 * judged: it is in no list of the nodes that follow the trigger, which are those of the markup.
 */
export default createRule({
	meta: meta,
	defaultSeverity: 'warning',
	verify({ document, report, t }) {
		const ariaVersion = document.ruleCommonSettings?.ariaVersion ?? ARIA_RECOMMENDED_VERSION;

		// The target is looked for in the tree of the trigger, so the triggers of every tree are checked
		const triggers = document.deepQuerySelectorAll('[popovertarget], [commandfor]');
		Triggers: for (const trigger of triggers) {
			let targetId: string | null = null;

			// A prop that the component may take for itself, or a value that a spread after it may override, does not
			// tell which element is the target (`isAttrUnknown`)
			const isUnknown = (name: string) => {
				const attr = trigger.getAttributeNode(name);
				return attr != null && isAttrUnknown(attr);
			};
			if (isUnknown('popovertarget')) {
				continue;
			}
			const popovertarget = trigger.getAttribute('popovertarget');
			if (popovertarget) {
				targetId = popovertarget;
			} else {
				// A `popovertarget` that code may set would name the target in place of `commandfor`
				if (popovertarget == null && trigger.attributeMayBeSetByCode('popovertarget')) {
					continue;
				}
				if (isUnknown('command') || isUnknown('commandfor')) {
					continue;
				}
				const command = trigger.getAttribute('command');
				if (command && POPOVER_COMMANDS.has(command.toLowerCase())) {
					targetId = trigger.getAttribute('commandfor');
				}
			}

			if (!targetId) {
				continue;
			}
			const target = trigger.getReferencedElement(targetId);
			// What a component renders by itself is in no list of subsequent nodes, so adjacency is not decided against it
			if (!target || isPretenderDeclaredElement(target)) {
				continue;
			}
			if (!target.hasAttribute('popover')) {
				continue;
			}
			// A target whose id or `popover` is not known may not be the popover that the trigger names
			const targetIdAttr = target.getAttributeNode('id');
			const popoverAttr = target.getAttributeNode('popover');
			if ((targetIdAttr && isAttrUnknown(targetIdAttr)) || (popoverAttr && isAttrUnknown(popoverAttr))) {
				continue;
			}

			const subsequentNodes = trigger.findSubsequentNodes();
			// What is between the two is not known when one of them is rendered in another place than the one where it is written
			if (!subsequentNodes.includes(target) && (target.isRenderedElsewhere || trigger.isRenderedElsewhere)) {
				continue;
			}

			for (const node of subsequentNodes) {
				if (node === target) {
					continue Triggers;
				}
				if (
					(node.is(node.ELEMENT_NODE) &&
						// Element has accessible name. As written is enough: a name in a branch of a conditional
						// block comes from text or an element in the branch, and that node is itself found among the
						// subsequent nodes.
						(node.getAccessibleName(ariaVersion) ||
							// Element is focusable
							mayBeFocusable(node, node.ownerMLDocument.specs))) ||
					(node.is(node.TEXT_NODE) &&
						// A tag that the HTML parser ignores (`</i>` that closes nothing) renders nothing
						!node.isBogus &&
						// Text node has characters other than ASCII white space (a no-break space is one)
						hasText(node.nodeValue))
				) {
					const scope = getReportScope(node, trigger);
					if (!scope || !isOrderTold(node, trigger) || !isOrderTold(node, target)) {
						continue;
					}
					report({
						...scope,
						message: t(
							'Detected {0} between {1} and {2}',
							t('perceptible nodes'),
							t('the {0}', 'trigger'),
							t('corresponding {0}', 'target'),
						),
					});
					continue Triggers;
				}
			}
		}
	},
});

/**
 * Whether the order in which two nodes are written is the one in which they are rendered, as far as the code of an
 * expression tells. It is not told of one that another part of the expression renders (`isRenderedByAnotherPart`) and one
 * in the rest of the expression: `<b />` of Astro's `{(() => { const c = <b />; return <p><i />{c}</p>; })()}` is
 * written before the `i`. What is outside the expression is before or after both.
 */
function isOrderTold(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	a: ChildNode<any, any>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	b: ChildNode<any, any>,
): boolean {
	const [pathOfA, pathOfB] = [getWrittenPath(a), getWrittenPath(b)];
	const isMoved = (path: readonly WrittenNode[], other: readonly WrittenNode[]) =>
		path.some(
			(node, i) =>
				!other.includes(node) &&
				other.includes(path[i + 1]!) &&
				!node.is(node.DOCUMENT_NODE) &&
				!node.is(node.DOCUMENT_FRAGMENT_NODE) &&
				isRenderedByAnotherPart(node),
		);
	return !isMoved(pathOfA, pathOfB) && !isMoved(pathOfB, pathOfA);
}

/** A node, and those that it is written in, from the innermost to the document */
function getWrittenPath(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: ChildNode<any, any>,
): readonly WrittenNode[] {
	const path: WrittenNode[] = [];
	for (let current: WrittenNode | null = node; current;) {
		path.push(current);
		current = current.is(current.DOCUMENT_NODE) ? null : current.syntacticalParentNode;
	}
	return path;
}

type WrittenNode = ChildNode<any, any> | NonNullable<ChildNode<any, any>['syntacticalParentNode']>;
