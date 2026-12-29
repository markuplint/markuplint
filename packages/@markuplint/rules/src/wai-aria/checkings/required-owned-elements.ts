import type { Options } from '../types.js';
import type { Element, ElementChecker, Block, ChildNode } from '@markuplint/ml-core';
import type { ARIARole, ARIAVersion } from '@markuplint/ml-spec';

import { expandConditionalBlocks, getFlatBranchesIn, rendersUnknownNode } from '@markuplint/ml-core';
import {
	ARIA_RECOMMENDED_VERSION,
	getComposedParentElement,
	getComputedRole,
	isSlotElement,
	isTransparentForOwnership,
	resolveAriaOwnsChildren,
} from '@markuplint/ml-spec';
import { hasText } from '@markuplint/shared';

import { contentIsGivenByAttr, isRoleUnknown, mayRenderUnknownElement } from '../../helpers.js';
import { getUnmovedChildren, getUnmovedChildrenOfEveryBranch, hasUnknownFragment } from '../../rendered-children.js';
import { noTranslate } from '../../no-translate.js';

/**
 * Represents a classified child node when checking required owned elements.
 *
 * - `REQUIRED`: the child fulfills one of the role's required owned element roles.
 * - `BUSY`: the child has `aria-busy="true"`, indicating content is still loading.
 * - `OTHER`: the child is an element but does not satisfy any required owned role.
 * - `PB`: the child is a preprocessor block (template syntax), which may produce required elements. One that is known to
 *   render no element is `NO_ELEMENT`, and a condition is not one: what its branches have is classified in its place.
 * - `UNKNOWN`: an element whose rendered children cannot be known, such as a pretended component that renders
 *   something its pretender does not tell.
 * - `NO_ELEMENT`: the child is not an element node (e.g., text or comment).
 */
type OwnedElement =
	| [node: Element<boolean, Options>, type: 'REQUIRED' | 'BUSY' | 'OTHER' | 'UNKNOWN']
	| [node: Block<boolean, Options>, type: 'PB']
	| [node: null, type: 'NO_ELEMENT'];

/**
 * Checks whether an element with a role that has "Allowed Accessibility Child Roles"
 * (called "Required Owned Elements" in ARIA 1.2) actually contains children
 * with the expected roles.
 *
 * For example, a `list` role must own at least one element with the `listitem` role.
 * This checker respects `aria-busy="true"` (which signals that content is still loading),
 * preprocessor blocks, and mutable children from template engines.
 * For a pretended component, the owned elements are the ones the component renders
 * itself (`contents`) together with the children given to it, not the usage site alone.
 * For a shadow host, they are the elements of its declarative shadow root, which is
 * rendered in place of its light children (see `getOwnedChildNodes`).
 *
 * @see https://w3c.github.io/aria/#mustContain
 * @param el - The element node to inspect for allowed accessibility child roles.
 * @param role - The computed ARIA role of the element, which defines allowed accessibility child roles.
 * @returns A violation if the role requires owned elements and none are found.
 */
export const checkingRequiredOwnedElements: ElementChecker<
	boolean,
	Options,
	{
		role?: ARIARole | null;
	}
> =
	({ el, role }) =>
	t => {
		if (!role) {
			return;
		}
		if (role.allowedAccessibilityChildRoles.length === 0) {
			return;
		}
		/**
		 * > There may be times that required owned elements are missing,
		 * > for example, while editing or while loading a data set.
		 * > When a widget is missing required owned elements due to script execution or loading,
		 * > authors MUST mark a containing element with aria-busy equal to true.
		 * > For example, until a page is fully initialized and complete,
		 * > an author could mark the document element as busy.
		 *
		 * Stop to evaluate when it has `aria-busy=true` for it considers the contents are missing.
		 */
		if (el.mayMatch('[aria-busy="true" i]')) {
			return;
		}

		const ariaVersion =
			el.rule.options?.version ?? el.ownerMLDocument.ruleCommonSettings?.ariaVersion ?? ARIA_RECOMMENDED_VERSION;
		const ownedChildNodes = getOwnedChildNodes(el, ariaVersion);
		if (mayOwnRequired(el, ownedChildNodes, role.allowedAccessibilityChildRoles, ariaVersion)) {
			return;
		}

		// A slot wrapper is in no source: the component is what the author wrote.
		const component = el.pretenderContext?.type === 'origin' ? el.pretenderContext.origin : el;

		if (mayBeBeforeCreated(ownedChildNodes ?? [])) {
			return {
				scope: component,
				message: t(
					'{0}. Or, {1}',
					t(
						'{0} requires {1}',
						t('the {0}', 'child element'),
						role.allowedAccessibilityChildRoles.length === 1 && role.allowedAccessibilityChildRoles[0]
							? t('the "{0*}" {1}', role.allowedAccessibilityChildRoles[0], 'role')
							: t('the {0}', 'roles') + `: ${t(role.allowedAccessibilityChildRoles.map(noTranslate))}`,
					),
					t('require {0*}', 'aria-busy="true"'),
				),
			};
		}

		return {
			scope: component,
			message: t(
				'{0} expects {1}',
				t('the "{0*}" {1}', role.name, 'role'),
				role.allowedAccessibilityChildRoles.length === 1 && role.allowedAccessibilityChildRoles[0]
					? t('the "{0*}" {1}', role.allowedAccessibilityChildRoles[0], 'role')
					: t('the {0}', 'roles') + `: ${t(role.allowedAccessibilityChildRoles.map(noTranslate))}`,
			),
		};
	};

/**
 * Whether an element owns one with a role that is expected of it, or may own one that the markup does not tell.
 *
 * @param el - The element
 * @param childNodes - The child nodes `el` owns, from `getOwnedChildNodes`.
 * @param expected - The roles, as `allowedAccessibilityChildRoles` writes them (`row`, `rowgroup > row`).
 * @param version - The WAI-ARIA version
 * @returns `false` when it is known to own none
 */
function mayOwnRequired(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<boolean, Options>,
	childNodes: readonly ChildNode<boolean, Options>[] | null,
	expected: readonly string[],
	version: ARIAVersion,
): boolean {
	const children: OwnedElement[] = classifyChildren(el, childNodes, expected, version);

	if (children.some(([, type]) => type === 'BUSY' || type === 'UNKNOWN')) {
		return true;
	}

	/**
	 * > Any element that will be owned by the element with this role.
	 * > For example, an element with the role list
	 * > **will own at least one element** with the role listitem.
	 */
	if (children.some(([, type]) => type === 'REQUIRED')) {
		return true;
	}

	if (children.some(([, type]) => type === 'PB')) {
		// TODO: https://github.com/markuplint/markuplint/issues/490
		return true;
	}

	return isOwnedContentMutable(el, version);
}

/**
 * Determines whether the owned child nodes may not yet exist (e.g., empty or
 * containing only `<script>` / `<template>` elements that could dynamically create content).
 *
 * @param ownedChildNodes - The child nodes the element owns (see `getOwnedChildNodes`).
 * @returns `true` if the nodes, those in a branch included, are empty or only contain script/template elements.
 */
function mayBeBeforeCreated(ownedChildNodes: readonly ChildNode<boolean, Options>[]) {
	const childNodes = expandConditionalBlocks(ownedChildNodes);
	if (childNodes.every(child => child.is(child.TEXT_NODE) && !hasText(child.textContent))) {
		return true;
	}

	return childNodes
		.filter(child => child.is(child.ELEMENT_NODE))
		.every(child => ['script', 'template'].includes(child.localName));
}

/**
 * Classifies the child nodes of an element for "Allowed Accessibility Child Roles" validation.
 *
 * In ARIA 1.3, elements whose computed role is transparent for ownership
 * (e.g., `generic`) are traversed recursively so that their descendants
 * are evaluated as if they were direct children of the owning element.
 *
 * The body of a loop (`{#each}`, `<template v-for>`, an element with `v-for`) is a child as it is written:
 * `MLNode#childNodes` flattens it, and whether a loop renders anything is known only at run time. An element
 * whose owned elements are all in a loop is therefore satisfied, though it owns none when the loop has no
 * items. This is the limit of a static check, which reports only what is a problem whatever the loop renders,
 * as it reports nothing when a `{#if}` branch may hold the owned element. Reading the body as unknown would
 * not report more, and would stop reporting a body that is not the required role. The branches of a condition are read as
 * well, as if each were rendered: when no branch has the owned element, no render has it. A language whose tags are beside
 * the content (`<% for (…) { %>…<% } %>`) is read in the same way.
 *
 * A role that is expected with what it owns (`rowgroup > row`) is there with a child that owns it as the parent does its
 * own (`mayOwnRequired`): in a component, a branch or an element that is transparent for ownership too.
 *
 * @param el - The parent element whose children to classify.
 * @param childNodes - The child nodes `el` owns, from `getOwnedChildNodes`.
 * @param expected - The roles that are expected of the children, as `allowedAccessibilityChildRoles` writes them.
 * @param version - The WAI-ARIA version for version-gated transparency behavior.
 * @returns An array of classified child nodes.
 */
function classifyChildren(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<boolean, Options>,
	childNodes: readonly ChildNode<boolean, Options>[] | null,
	expected: readonly string[],
	version: ARIAVersion,
): OwnedElement[] {
	if (!childNodes) {
		return [[el, 'UNKNOWN']];
	}
	const result: OwnedElement[] = [];
	for (const child of childNodes) {
		if (child.is(child.MARKUPLINT_PREPROCESSOR_BLOCK) && child.rendersNothing) {
			continue;
		}
		if (child.is(child.ELEMENT_NODE)) {
			if (child.isRenderedAway) {
				result.push(...classifyRenderedAway(child, el, expected, version));
				continue;
			}
			if (child.mayMatch('[aria-busy="true" i]')) {
				result.push([child, 'BUSY']);
				continue;
			}
			if (isSlotElement(child)) {
				result.push(...classifySlot(child, expected, version));
				continue;
			}
			if (isRoleUnknown(child)) {
				result.push([child, 'UNKNOWN']);
				continue;
			}
			/**
			 * The role of a child is resolved against its parent in the accessibility tree,
			 * which is the host for a child at the top of a declarative shadow root, and the
			 * element that a pretended component renders a child in. An element that `aria-owns`
			 * moves here has another parent, against which it may lose its role: it is resolved
			 * on its own.
			 */
			const computedChild = getComputedRole(
				child.ownerMLDocument.specs,
				child,
				version,
				getComposedParentElement(child) !== el,
			);
			const fulfilled = expected.filter(query => query.split(' > ')[0] === computedChild.role?.name);
			if (fulfilled.length > 0) {
				// What it has to own in its turn, unless the role alone is expected
				const inner = fulfilled.map(query => query.split(' > ').slice(1).join(' > '));
				const isRequired =
					inner.includes('') || mayOwnRequired(child, getOwnedChildNodes(child, version), inner, version);
				result.push([child, isRequired ? 'REQUIRED' : 'OTHER']);
				continue;
			}
			if (isTransparentForOwnership(computedChild.role?.name, version)) {
				const shadowRootTemplate = getShadowRootTemplate(child);
				if (shadowRootTemplate !== 'unknown' && mayOwnUnknownNode(shadowRootTemplate ?? child)) {
					result.push([child, 'UNKNOWN']);
					continue;
				}
				result.push(...classifyChildren(child, getOwnedChildNodes(child, version), expected, version));
				continue;
			}
			result.push([child, 'OTHER']);
		} else if (child.is(child.MARKUPLINT_PREPROCESSOR_BLOCK) && !child.isUnread) {
			result.push(...classifyChildren(el, [...child.childNodes], expected, version));
		} else if (child.is(child.MARKUPLINT_PREPROCESSOR_BLOCK) && mayRenderUnknownElement(child)) {
			result.push([child, 'PB']);
		} else {
			result.push([null, 'NO_ELEMENT']);
		}
	}
	return result;
}

/**
 * Classifies what an element that the framework renders away (Vue's `<template v-if>` and `<template v-slot>`,
 * see `MLElement#isRenderedAway`) renders in its own place. It is no element of the accessibility tree, so what
 * is written in it is owned by what is above it, as if it were written there. A component that stands for a fragment is
 * met only in such an element: `getUnmovedChildren` gives what it renders in its place.
 *
 * Which of the branches of `v-if` and `v-else` is rendered is not known, so what each of them has is classified, as for a
 * block of template syntax. A `v-for` is not looked at here: `MLNode#childNodes` flattens its body into the parent, as it
 * does the body of an `each` block, so the body is owned as it is written. A `v-slot` of a name other than the default one,
 * or of a dynamic name, is rendered where the component places that slot, which is not known from the markup: `UNKNOWN`.
 * What is passed to the default slot is what the component renders for its children.
 *
 * @param template - The element that is rendered away
 * @param owner - The element that owns what is rendered in its place.
 * @param expected - The roles that are expected of what the owner owns.
 * @param version - The WAI-ARIA version for version-gated transparency behavior.
 * @returns The classified nodes the element renders in its place.
 */
function classifyRenderedAway(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	template: Element<boolean, Options>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	owner: Element<boolean, Options>,
	expected: readonly string[],
	version: ARIAVersion,
): OwnedElement[] {
	if (template.slotTarget !== undefined && template.slotTarget !== 'default') {
		return [[template, 'UNKNOWN']];
	}
	return classifyChildren(owner, getUnmovedChildren(template), expected, version);
}

/**
 * Classifies what a `slot` that the owned elements are looked for through renders: the nodes assigned to
 * it, or its own children when none is, in its place. A slot is not an element of the accessibility tree.
 *
 * The slot is reached only through the elements that are transparent for ownership, so what it renders
 * is owned by the element as if it were written in place of the slot. A slot that is not reached (one
 * in a `p`, or in the content of a nested `template`) places nothing as an owned element, and is not
 * looked at. Where the assignment is not known (a slot that is not in a shadow root, a framework's, manual
 * assignment, template syntax among the light children), what it renders is not known: `UNKNOWN`.
 *
 * The light children assigned to the slot are not in the shadow root that the mutability gate reads
 * (`isOwnedContentMutable`), so the template syntax and the mutable attributes in them are looked at
 * here: a node that may not be what it is written as keeps the rule from deciding.
 *
 * > If slottables is the empty list, then append each slottable child of slot, in tree order, to slottables.
 *
 * @see https://dom.spec.whatwg.org/#find-flattened-slotables
 * @param slot - The `slot` element
 * @param expected - The roles that are expected of what the owner owns.
 * @param version - The WAI-ARIA version for version-gated transparency behavior.
 * @returns The classified nodes the slot renders.
 */
function classifySlot(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	slot: Element<boolean, Options>,
	expected: readonly string[],
	version: ARIAVersion,
): OwnedElement[] {
	const assigned = slot.getAssignedNodes();
	if (!assigned) {
		return [[slot, 'UNKNOWN']];
	}
	if (assigned.length === 0) {
		return classifyChildren(slot, getOwnedChildNodes(slot, version), expected, version);
	}
	const mutable = assigned.some(
		node =>
			node.is(node.ELEMENT_NODE) &&
			(node.hasMutableAttributes() || node.hasMutableChildren(true, isFlattenedSlot, mayRenderUnknownElement)),
	);
	if (mutable) {
		return [[slot, 'UNKNOWN']];
	}
	return classifyChildren(slot, assigned, expected, version);
}

/**
 * The child nodes that `el` owns as the page renders them.
 *
 * For a pretended component this is what the component renders, not what is written
 * at the usage site (`getUnmovedChildren`): the nodes it renders itself (`contents`), at any depth,
 * with the nodes given to it in the element that wraps them. Several slot wrappers leave the owner of
 * each given node unknown, so `null` is returned and nothing is claimed about the element.
 *
 * A shadow host owns the child nodes of its declarative shadow root, of either mode, and
 * nothing else: the shadow root is rendered in place of the light children, which include
 * the `template` that declares it and what a pretended component renders itself. This
 * comes first, as ml-core attaches the root to a pretended host that renders the children
 * written in it in itself. A `template` written in a block or in a `template` that is rendered away
 * may not be rendered, so `null` is returned for it (`getShadowRootTemplate`). The light children
 * are rendered only where a `slot` in the shadow root places them: the nodes assigned to it
 * (`MLElement#getAssignedNodes`) are classified in its place, and the light children that
 * no slot takes are not owned (`classifySlot`).
 *
 * `getRenderedChildNodes` of `@markuplint/ml-core` (the accessible name computation)
 * resolves the rendered children in the same order, but does not expand fragment
 * components.
 *
 * > […] the flat tree is the top-level DOM tree, but shadow hosts are filled with their shadow tree children instead of their light tree children […]
 *
 * `aria-owns` moves elements in the tree after that: an element that an `aria-owns` of
 * another element refers to is not owned by `el`, and the elements that the `aria-owns` of `el`
 * refers to are owned by it, after its other child nodes (`resolveAriaOwnsChildren` of
 * `@markuplint/ml-spec`). An `aria-owns` of `el` whose value is not known until it is rendered may own
 * any element, so `null` is returned for it, and so it is when `aria-owns` moves a node in a document
 * with a block of template syntax, where the element an ID refers to depends on the rendered branch.
 *
 * @see https://drafts.csswg.org/css-shadow-1/#flattening
 * @see https://w3c.github.io/aria/#aria-owns
 * @param el - The element, or one that a pretender declares.
 * @param version - The WAI-ARIA version, which decides the roles that exclude an owner of `aria-owns`.
 * @returns The child nodes, or `null` when they cannot be known.
 */
function getOwnedChildNodes(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<boolean, Options>,
	version: ARIAVersion,
): readonly ChildNode<boolean, Options>[] | null {
	const ariaOwns = el.getAttributeNode('aria-owns');
	if (ariaOwns && !ariaOwns.isAbsent && ariaOwns.isDynamicValue) {
		return null;
	}
	const childNodes = getFlatChildNodes(el);
	if (!childNodes) {
		return null;
	}
	const specs = el.ownerMLDocument.specs;
	const resolved = resolveAriaOwnsChildren(el, childNodes, specs, version) as ChildNode<boolean, Options>[];
	// In a document with a block of template syntax, the element an ID refers to depends on the branch
	// that is rendered, so what `aria-owns` moves is not known
	const moved = resolved.length !== childNodes.length || resolved.some((node, i) => node !== childNodes[i]);
	if (moved && el.ownerMLDocument.nodeList.some(node => node.is(node.MARKUPLINT_PREPROCESSOR_BLOCK))) {
		return null;
	}
	return resolved;
}

/**
 * The child nodes of `el` as the page renders them, before `aria-owns` moves any (see `getOwnedChildNodes`).
 *
 * @param el - The element, or one that a pretender declares.
 * @returns The child nodes, or `null` when they cannot be known.
 */
function getFlatChildNodes(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<boolean, Options>,
): readonly ChildNode<boolean, Options>[] | null {
	// The content of the `template` is the shadow root, and holds the same nodes as its children.
	const shadowRootTemplate = getShadowRootTemplate(el);
	if (shadowRootTemplate === 'unknown') {
		return null;
	}
	if (shadowRootTemplate) {
		return getUnmovedChildren(shadowRootTemplate);
	}

	const context = el.pretenderContext;
	if (context?.type === 'pretender' && context.slotContent?.wrapper === null) {
		return null;
	}
	return getUnmovedChildren(el);
}

/**
 * Whether a `slot` is one that `classifyChildren` cannot see: a parser that makes the `slot` of its
 * framework a fragment (Vue, Astro) has it flattened out of the child nodes, and what it renders is
 * not known. Any other `slot` is classified where the owned elements reach it (`classifySlot`), and
 * one that is not reached places nothing as an owned element.
 *
 * @param slot - A `slot` element
 * @returns `true` if the slot is flattened out of the child nodes
 */
function isFlattenedSlot(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	slot: Element<boolean, Options>,
): boolean {
	return slot.isFragment;
}

/**
 * Whether an element that `el` owns may be rendered by something that `classifyChildren` does not meet, as it reads
 * `childNodes`: code that is flattened out of them and may render an element, a `slot` of a framework
 * (`isFlattenedSlot`), a `template` element that may be a shadow root (a `shadowrootmode` that is not known, or one
 * in a framework that does not make it the shadow root as the parser of HTML does), what an attribute gives (`v-html`), or
 * what a pretender does not tell ({@link mayOwnUnknownNode}). For a shadow host they are read in the shadow root, as that
 * is what it owns: a light child that no `slot` places is not rendered.
 *
 * It goes as deep as `el` owns: through the elements that are transparent for ownership. What any other element holds is
 * owned by that one, whatever it is (`{b}` of `<ul><p>{b}</p></ul>`).
 *
 * @param el - The element, or a virtual slot wrapper, which has the nodes given to the component.
 * @param version - The WAI-ARIA version, which decides the roles that are transparent
 * @returns `true` when the owned nodes may differ from the markup.
 */
function isOwnedContentMutable(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<boolean, Options>,
	version: ARIAVersion,
): boolean {
	const template = getShadowRootTemplate(el);
	if (template === 'unknown') {
		return true;
	}
	const scope = template ?? el;
	return (
		contentIsGivenByAttr(scope, 'element') ||
		mayOwnUnknownNode(scope) ||
		getUnmovedChildrenOfEveryBranch(scope).some(child => {
			if (!child.is(child.ELEMENT_NODE)) {
				return mayRenderUnknownElement(child);
			}
			if (isFlattenedSlot(child) || child.isUnresolvedComponent()) {
				return true;
			}
			if (child.localName === 'template' && !child.isRenderedAway) {
				return (
					child.hasMutableAttributes() ||
					(child.hasAttribute('shadowrootmode') && isOwnedContentMutable(child, version))
				);
			}
			const { specs } = child.ownerMLDocument;
			return (
				(child.isRenderedAway ||
					isTransparentForOwnership(getComputedRole(specs, child, version).role?.name, version)) &&
				isOwnedContentMutable(child, version)
			);
		})
	);
}

/**
 * Whether a pretender says that `el` renders something among its children that is not known until it is rendered.
 *
 * An element that the pretender names without what it holds (no `contents`, or a slot wrapper of `slots` alone) is taken
 * to hold nothing but the children given to it: the pretender of a `ul` that renders a `div` says that the component
 * renders no `li`, which is what is reported.
 *
 * @param el - The element, or one that a pretender declares.
 * @returns `true` if an owned element may be there.
 */
function mayOwnUnknownNode(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element<boolean, Options>,
): boolean {
	return rendersUnknownNode(el) || hasUnknownFragment(el.childNodes);
}

/**
 * The `template` element whose content is the declarative shadow root of `host`, which ml-core
 * exposes without the element.
 *
 * ml-core finds the `template` through what a template engine renders away (a block, a
 * `template` with a directive that renders its content, such as `v-if`), as the id lookups need a tree either way. Such
 * a wrapper, or a conditional branch (also one whose tags are beside its content, `<% if (a) { %>`) that leaves the `template` out, may render it or not,
 * and the host owns the shadow root or its light children accordingly. So what the host owns
 * is unknown unless the `template` is written right in the host and in every branch of its
 * children (`conditionalChildNodes`), and no block among them has a range that the syntax
 * tree does not give.
 *
 * @param host - An element.
 * @returns The `template` element; `'unknown'` when it is written in such a wrapper; `null`
 *   when no shadow root is attached to `host`.
 */
function getShadowRootTemplate(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	host: Element<boolean, Options>,
): Element<boolean, Options> | 'unknown' | null {
	const shadowRoot = host.declarativeShadowRoot;
	if (!shadowRoot) {
		return null;
	}
	// A block that is not read may be a tag of a statement whose content is beside it (`{% cache %}` … `{% endcache %}`), so
	// whether it encloses the `template` is not known.
	for (const child of host.getPureChildNodes()) {
		if (child.is(child.MARKUPLINT_PREPROCESSOR_BLOCK) && child.isUnread) {
			return 'unknown';
		}
	}
	for (const child of host.childNodes) {
		if (child.is(child.ELEMENT_NODE) && child.content === shadowRoot) {
			if (child.syntacticalParentNode !== host || getFlatBranchesIn(child, host).length > 0) {
				return 'unknown';
			}
			const branches = host.conditionalChildNodes();
			return branches.every(branch => [...branch].includes(child)) ? child : 'unknown';
		}
	}
	return 'unknown';
}
