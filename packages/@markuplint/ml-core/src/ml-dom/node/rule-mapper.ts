import type { MLDocument } from './document.js';
import type { MLElement } from './element.js';
import type { MLNode } from './node.js';
import type { AnyRule } from '@markuplint/ml-config';
import type { Specificity } from '@markuplint/selector';

import { compareSpecificity } from '@markuplint/selector';

import { log as coreLog } from '../../debug.js';
import { isUnknownWrapper } from '../helper/slot-content.js';

const ruleMapperLog = coreLog.extend('rule-mapper');
const ruleMapperNodeLog = ruleMapperLog.extend('node');
const ruleMapperNodeRuleLog = ruleMapperNodeLog.extend('rule');

type RuleType = 'rules' | 'nodeRules' | 'childNodeRules';

type MappingLayer = {
	readonly from: RuleType;
	readonly specificity: Specificity;
	readonly rule: AnyRule;
	/**
	 * The element whose `childNodeRules` set the layer.
	 */
	readonly parent?: MLNode<any, any>;
};

type Layers = Readonly<Record<string, MappingLayer>>;

/**
 * Accumulates rule-to-node mappings and applies them to each node's `rules`
 * record. Conflicts for the same rule on the same node are resolved by CSS
 * selector specificity: higher specificity wins regardless of order, and on
 * equal specificity the later `set()` call wins — so declaration order in
 * the config arrays decides. Entries from `childNodeRules` carry the
 * specificity of the parent's selector, not the child's.
 *
 * `rules` has no selector and ranks below every entry that has one, also below
 * one of the specificity (0,0,0) (`*`, `:where()`): the document maps the
 * `childNodeRules` of a parent before it reaches the child and maps `rules` to it.
 *
 * What no selector selects (a text, a comment, a block) has the setting of the node that has it: to turn a
 * rule off for a `p` is to turn it off for the text of the `p`. Only the `childNodeRules` of that very parent, which are
 * about its children, come before the setting of the parent.
 *
 * A fragment, and an element that is not rendered (`template` with `v-if`), hands the setting of its parent on to its own
 * texts, but does not have it: a setting may ask something of the very element that the selector selects (that a `main`
 * has an `h1`, an `id` or a class), which such an element is not.
 */
export class RuleMapper {
	#nodeList: ReadonlyArray<MLNode<any, any>>;
	#ruleMap = new Map<string, Record<string, MappingLayer>>();

	constructor(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		document: MLDocument<any, any>,
	) {
		// A node comes after the one that has it, so the setting that it takes over is resolved. It does not in the order of
		// the source, when JSX renders an element of a variable
		this.#nodeList = Object.freeze([document, ...document.nodesInTreeOrder]);
	}

	apply() {
		if (ruleMapperLog.enabled) {
			ruleMapperLog('ruleTree:');
		}
		const nodeEnabled = ruleMapperNodeLog.enabled;
		const nodeRuleEnabled = ruleMapperNodeRuleLog.enabled;

		const resolved = new Map<MLNode<any, any>, Layers>();
		for (const node of this.#nodeList) {
			const handedOn = this.#resolve(node, resolved);
			resolved.set(node, handedOn);
			const rules = node.nodeType === node.ELEMENT_NODE ? (this.#ruleMap.get(node.uuid) ?? {}) : handedOn;
			const names = Object.keys(rules);
			if (names.length === 0) {
				continue;
			}
			if (nodeEnabled) {
				ruleMapperNodeLog('<%s>', node.nodeName);
			}
			const selected = names.filter(ruleName => rules[ruleName]?.from !== 'rules');
			if (selected.length > 0) {
				node.selectedRuleNames = new Set(selected);
			}
			for (const ruleName of names) {
				const rule = rules[ruleName];
				if (!rule) {
					continue;
				}
				node.rules[ruleName] = rule.rule;
				if (nodeRuleEnabled) {
					ruleMapperNodeRuleLog('[from: %s(%s)] %s: %o', rule.from, rule.specificity, ruleName, rule.rule);
				}
			}
		}
	}

	/**
	 * @param node - The node
	 * @param resolved - The settings of the nodes before it
	 * @returns The settings that the texts of the node take over, and those of the node itself unless it is an element: its
	 *   own, over those of the node that has it when it is not an element of the document
	 */
	#resolve(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		node: MLNode<any, any>,
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		resolved: ReadonlyMap<MLNode<any, any>, Layers>,
	): Layers {
		const own = this.#ruleMap.get(node.uuid) ?? {};
		if (isSelectable(node)) {
			return own;
		}
		const parent = node.syntacticalParentNode;
		const inherited = parent && resolved.get(parent);
		// What is rendered in another place is no text of the element that has the block
		if (!inherited || (parent.is(parent.MARKUPLINT_PREPROCESSOR_BLOCK) && parent.rendersElsewhere)) {
			return own;
		}
		// Most texts have no setting of their own, and share the record of their parent
		const selected = Object.entries(own).filter(([, { from }]) => from !== 'rules');
		return selected.length === 0 ? inherited : { ...inherited, ...Object.fromEntries(selected) };
	}

	#isStronger(current: MappingLayer, incoming: MappingLayer) {
		const isGlobal = current.from === 'rules';
		if (isGlobal !== (incoming.from === 'rules')) {
			return !isGlobal;
		}
		return compareSpecificity(current.specificity, incoming.specificity) === 1;
	}

	set(
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		node: MLNode<any, any>,
		ruleName: string,
		rule: MappingLayer,
	) {
		// An outer element reaches the node by the setting of the node that has it (`#resolve`)
		if (rule.parent && !node.is(node.ELEMENT_NODE) && !isChildOf(node, rule.parent)) {
			return;
		}
		const enabled = ruleMapperLog.enabled;
		const rules = this.#ruleMap.get(node.uuid) ?? {};
		const currentRule = rules[ruleName];
		if (currentRule) {
			if (this.#isStronger(currentRule, rule)) {
				if (enabled) {
					ruleMapperLog("Don't set %o ([%s] vs [%s])", rule, currentRule.specificity, rule.specificity);
				}
				return;
			}
			if (enabled) {
				ruleMapperLog('Unset %o from %s', currentRule, node);
			}
		}
		rules[ruleName] = rule;
		this.#ruleMap.set(node.uuid, rules);
		if (enabled) {
			ruleMapperLog('Set to %s from %s (%o): %O', node.nodeName, rule.from, rule.specificity, rule.rule);
		}
	}
}

/**
 * Whether the node is where the settings of its texts begin. A fragment, and an element that is not rendered (`template`
 * with `v-if`), is an element that a selector may select (`*`, `template`), and hands the setting of its parent on when
 * none does. What stands for the elements that code renders around what it is given (`isUnknownWrapper`) does so as well.
 */
function isSelectable(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLNode<any, any>,
): boolean {
	switch (node.nodeType) {
		case node.TEXT_NODE:
		case node.COMMENT_NODE:
		case node.DOCUMENT_TYPE_NODE:
		case node.MARKUPLINT_PREPROCESSOR_BLOCK: {
			return false;
		}
		case node.ELEMENT_NODE: {
			return !node.isFragment && !(node as MLElement<any, any>).isRenderedAway && !isUnknownWrapper(node);
		}
	}
	return true;
}

/**
 * Whether the element has the node as its child, through the nodes between the two that are not elements of the document
 * (a block, a fragment, a `template` with `v-if`).
 */
function isChildOf(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLNode<any, any>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	element: MLNode<any, any>,
): boolean {
	let parent: MLNode<any, any> | null = node.syntacticalParentNode;
	while (parent && parent !== element && !isSelectable(parent)) {
		parent = parent.syntacticalParentNode;
	}
	return parent === element;
}
