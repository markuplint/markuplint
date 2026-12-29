import type { Document, Element } from '@markuplint/ml-core';
import type { PlainData } from '@markuplint/ml-config';

import { isKnownToBeRendered } from '../rendered-children.js';

/**
 * Shared by the two rules split out of the former `landmark-roles` rule:
 * `no-nested-top-level-landmark` and `require-landmark-label`. Both need the
 * same set of landmark-role elements; only what each rule does with that set
 * differs.
 */

/** Landmark roles that APG requires to be top-level (not nested in another landmark). */
export type TopLevelRoles = 'banner' | 'main' | 'contentinfo' | 'complementary';

/** All recognized ARIA landmark roles for these rules. */
export type Roles = TopLevelRoles | 'form' | 'navigation' | 'region';

/** A mapping from each landmark role to its matched elements in the document. */
export type RoleSet<O extends PlainData> = {
	[role in Roles]: Element<boolean, O>[];
};

/** CSS selectors used to identify elements with each landmark role. */
const selectors: { readonly [role in Roles]: string[] } = {
	complementary: ['[role="complementary"]', 'aside'],
	contentinfo: ['[role="contentinfo"]'],
	form: ['[role="form"]', 'form[aria-labelledby]', 'form[aria-label]', 'form[title]'],
	banner: ['[role="banner"]'],
	main: ['[role="main"]', 'main'],
	navigation: ['[role="navigation"]', 'nav'],
	region: ['[role="region"]', 'section[aria-labelledby]', 'section[aria-label]', 'section[title]'],
};

/**
 * Collects every landmark-role element in the document, keyed by role: one that a component renders by itself is a
 * landmark of the document as well, unless it may not be rendered there ({@link isKnownToBeRendered}).
 *
 * @param document - The document to search.
 * @returns The mapping from role to its matched elements.
 */
export function computeLandmarkRoles<O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	document: {
		elementsInTreeOrder(): readonly Element<boolean, O>[];
	},
): RoleSet<O> {
	const elements = document.elementsInTreeOrder().filter(el => isKnownToBeRendered(el));
	const select = (...selector: readonly string[]) => elements.filter(el => el.matches(selector.join(',')));
	const roles: RoleSet<O> = {
		complementary: select(...selectors.complementary),
		contentinfo: select(...selectors.contentinfo),
		form: select(...selectors.form),
		banner: select(...selectors.banner),
		main: select(...selectors.main),
		navigation: select(...selectors.navigation),
		region: select(...selectors.region),
	};

	/**
	 * `<header>`
	 *
	 * @cite https://www.w3.org/WAI/ARIA/apg/practices/landmark-regions/
	 *
	 * > When in context of the body element. The header element is not a banner landmark when it is a descendant of the following HTML sectioning elements:
	 * > - article
	 * > - aside
	 * > - main
	 * > - nav
	 * > - section
	 */
	const headers = select('header').filter(header => {
		// One that is rendered in another place than the one where it is written may be in such an element there
		return (
			!header.isRenderedElsewhere &&
			!header.closest('article, aside, main, nav, section') &&
			!hasElement(roles.banner, header)
		);
	});
	roles.banner.push(...headers);

	/**
	 * `<footer>`
	 *
	 * @cite https://www.w3.org/WAI/ARIA/apg/practices/landmark-regions/
	 *
	 * > When in context of the body element. The footer element is not a contentinfo landmark when it is a descendant of the following HTML sectioning elements:
	 * > - article
	 * > - aside
	 * > - main
	 * > - nav
	 * > - section
	 */
	const footers = select('footer').filter(footer => {
		return (
			!footer.isRenderedElsewhere &&
			!footer.closest('article, aside, main, nav, section') &&
			!hasElement(roles.contentinfo, footer)
		);
	});
	roles.contentinfo.push(...footers);

	return roles;
}

/**
 * Collects the landmark-role elements of every tree of the document: the document itself, and the
 * content of each `template` element and each declarative shadow root, which are trees of their own.
 * Where the content of a `template` ends up in a document is not known from the markup, so its
 * landmarks are not counted with the ones of the document, nor does an ancestor of the document make
 * them nested.
 *
 * @template O - The rule options type
 * @param document - The document to search.
 * @returns The mapping from role to its matched elements, one for each tree.
 */
export function computeLandmarkRolesOfEachTree<O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	document: Document<boolean, O>,
): RoleSet<O>[] {
	const trees: { elementsInTreeOrder(): readonly Element<boolean, O>[] }[] = [document];
	for (const template of document.deepQuerySelectorAll('template')) {
		if (template.content) {
			trees.push(template.content);
		}
	}
	return trees.map(tree => computeLandmarkRoles(tree));
}

/**
 * An element already collected through its explicit `role` attribute (e.g.
 * `<header role="banner">`) must not be added a second time by the implicit
 * `<header>` / `<footer>` lookup, or a lone landmark would count as a duplicate (#4180).
 */
function hasElement<O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	elements: Element<boolean, O>[],
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	target: Element<boolean, O>,
) {
	return elements.some(element => element.uuid === target.uuid);
}

/**
 * Collects all UUIDs of elements that have landmark roles.
 *
 * @param roleset - The mapping of roles to their matched elements.
 * @returns A flat array of UUIDs for all landmark role elements.
 */
export function landmarkRoleElementUUIDList<O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	roleset: RoleSet<O>,
) {
	return Object.values(roleset).flatMap(elements => elements.map(element => element.uuid));
}
