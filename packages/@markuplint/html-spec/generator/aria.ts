import type * as cheerio from 'cheerio';

import type { ARIAAttributeValue, ARIARoleOwnedProperties, ARIAVersion, EquivalentHtmlAttr } from '@markuplint/ml-spec';
import type { WritableDeep } from 'type-fest';

import type { Element } from './cheerio-types.ts';
import type { ScrapedARIAProperty, ScrapedARIARole } from './types.ts';

import { ariaSpecURLByVersion, DPUB_ARIA_URL } from './aria-documents.mts';
import { fetch } from './fetch.ts';
import {
	arrayUnique,
	inheritDeprecatedProperties,
	isDeprecatedOwnedProperty,
	isDeprecatedRole,
	nameCompare,
} from './utils.ts';

/**
 * Version stability: WAI-ARIA 1.1 and 1.2 are finalized W3C Recommendations —
 * their role/property definitions are frozen and re-scraping them must not
 * change the output. WAI-ARIA 1.3 is scraped from the editor's draft and is
 * the primary source of ongoing ARIA churn in regenerations. Version-specific
 * overrides in the manual spec sources (`"1.1"` / `"1.2"` keys) exist to
 * preserve backward-compatible behavior for these fixed versions.
 */
export async function getAria() {
	const roles13 = await getRoles('1.3');
	const roles12 = await getRoles('1.2');
	const roles11 = await getRoles('1.1');
	const dpubRoles = await getDpubRoles();

	return {
		'1.3': {
			roles: roles13,
			props: await getProps('1.3', roles13),
			graphicsRoles: await getRoles('1.3', true),
			dpubRoles: inheritDeprecatedProperties(dpubRoles, roles13),
		},
		'1.2': {
			roles: roles12,
			props: await getProps('1.2', roles12),
			graphicsRoles: await getRoles('1.2', true),
			dpubRoles: inheritDeprecatedProperties(dpubRoles, roles12),
		},
		'1.1': {
			roles: roles11,
			props: await getProps('1.1', roles11),
			graphicsRoles: await getRoles('1.1', true),
			dpubRoles: inheritDeprecatedProperties(dpubRoles, roles11),
		},
	};
}

/**
 * DPub ARIA is a single-version module independent of WAI-ARIA versioning, so the same
 * roles are shared across all ARIA versions.
 */
async function getDpubRoles() {
	const $ = await fetch(DPUB_ARIA_URL);
	const $roleList = $('#role_definitions section.role');
	const roles: ScrapedARIARole[] = [];

	$roleList.each((_, el) => {
		const $el = $(el);
		// ARIA 1.2 uses `<h4 class="role-name" title="...">`, but ARIA 1.3 dropped that
		// structure in favor of `<h4><code>name</code> role</h4>`. The `section.role` wrapper
		// always carries the role name as its `id`, so fall back to that when the legacy
		// selector yields nothing.
		const name = $el.find('.role-name').attr('title')?.trim() || $el.attr('id')?.trim() || '';
		const description = $el
			.find('.role-description p')
			.toArray()
			.map(p => $(p).text().trim().replaceAll(/\s+/g, ' ').replaceAll(/\t+/g, ''))
			.join('\n\n');
		const deprecated = isDeprecatedRole(description) || undefined;
		const generalization = $el
			.find('table.def .role-parent a')
			.toArray()
			.map(a => $(a).text().trim());
		const ownedInheritedProps = $el
			.find('table.def .role-inherited li')
			.toArray()
			// The per-role `deprecated` flag comes from the superclass in each WAI-ARIA
			// version, not from the note on the entry (see `inheritDeprecatedProperties`).
			.map(li => ({ name: getOwnedProperty($, li).name, inherited: true as const }));
		const accessibleNameRequired = !!/true/i.test($el.find('table.def .role-namerequired').text());
		const accessibleNameFromAuthor = !!/author/i.test($el.find('table.def .role-namefrom').text());
		const accessibleNameFromContent = !!/content/i.test($el.find('table.def .role-namefrom').text());
		const accessibleNameProhibited = !!/prohibited/i.test($el.find('table.def .role-namefrom').text());
		const $childrenPresentational = $el.find('table.def .role-childpresentational').text();
		const childrenPresentational = /true/i.test($childrenPresentational)
			? true
			: /false/i.test($childrenPresentational)
				? false
				: undefined;
		roles.push({
			name,
			description,
			deprecated,
			generalization,
			// `doc-pagebreak` lists some inherited properties more than once.
			ownedProperties: arrayUnique(ownedInheritedProps.toSorted(nameCompare)),
			accessibleNameRequired,
			accessibleNameFromAuthor,
			accessibleNameFromContent,
			accessibleNameProhibited,
			childrenPresentational,
		});
	});

	return roles.toSorted(nameCompare);
}

/**
 * Reads one entry of a role's property lists, with the per-role deprecation note
 * (see `isDeprecatedOwnedProperty`). DPUB-ARIA uses the same markup, but its
 * notes do not mean a per-role deprecation, so `getDpubRoles` keeps only the name.
 */
function getOwnedProperty(
	$: cheerio.CheerioAPI,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	li: Element,
): ARIARoleOwnedProperties {
	const $li = $(li);
	const text = $li.text().replaceAll(/\s+/g, ' ').trim();
	const $a = $li.find('a');
	const name =
		$a.length > 0
			? $a
					.text()
					.replace(/\s*\(\s*state\s*\)\s*/i, '')
					.trim()
			: text;
	return {
		name,
		deprecated: isDeprecatedOwnedProperty(text) || undefined,
	};
}

async function getRoles(version: ARIAVersion, graphicsAria = false) {
	const $ = await fetch(ariaSpecURLByVersion(version, graphicsAria));
	const $roleList = $('#role_definitions section.role');
	const roles: ScrapedARIARole[] = [];
	const getAttr = (
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		li: Element,
	) => getOwnedProperty($, li);

	$roleList.each((_, el) => {
		const $el = $(el);
		// ARIA 1.2 uses `<h4 class="role-name" title="...">`, but ARIA 1.3 dropped that
		// structure in favor of `<h4><code>name</code> role</h4>`. The `section.role` wrapper
		// always carries the role name as its `id`, so fall back to that when the legacy
		// selector yields nothing.
		const name = $el.find('.role-name').attr('title')?.trim() || $el.attr('id')?.trim() || '';
		const description = $el
			.find('.role-description p')
			.toArray()
			.map(p => $(p).text().trim().replaceAll(/\s+/g, ' ').replaceAll(/\t+/g, ''))
			.join('\n\n');
		const deprecated = isDeprecatedRole(description) || undefined;
		const $features = $el.find('.role-features tr, table.def');
		const generalization = $features
			.find('.role-parent a')
			.toArray()
			.map(a => $(a).text().trim());
		const isAbstract = $features.find('.role-abstract').text().trim().toLowerCase() === 'true' || undefined;
		let $ownedRequiredProps = $features.find('.role-required-properties li').toArray();
		if ($ownedRequiredProps.length === 0) {
			$ownedRequiredProps = $features.find('.role-required-properties').toArray();
		}
		const ownedRequiredProps = $ownedRequiredProps.map(getAttr).map(p => ({ ...p, required: true as const }));
		const ownedInheritedProps = $features
			.find('.role-inherited li')
			.toArray()
			.map(getAttr)
			.map(p => ({ ...p, inherited: true as const }));
		const ownedProps = $features.find('.role-properties li, .role-properties > a').toArray().map(getAttr);
		const requiredAccessibilityParentRole = $$($features, ['.role-scope li', '.role-scope a'])
			.toArray()
			.map(el => {
				const text = $(el).text().trim();
				if (/owned\s+by|with\s+parent|with\s+accessibility\s+parent/i.test(text)) {
					return text.replaceAll(
						/([a-z]+)\s+(?:owned\s+by|with\s+parent|with\s+accessibility\s+parent)\s+([a-z]+)/gi,
						'$2 > $1',
					);
				}
				return text;
			});
		const allowedAccessibilityChildRoles = $$($features, ['.role-mustcontain li', '.role-mustcontain a'])
			.toArray()
			.map(el =>
				$(el)
					.text()
					.trim()
					.replaceAll(/\s+(?:owning|→|with\s+child|with\s+accessibility\s+child)\s+/gi, ' > '),
			);
		const accessibleNameRequired = !!/true/i.test($features.find('.role-namerequired').text());
		const accessibleNameFromAuthor = !!/author/i.test($features.find('.role-namefrom').text());
		const accessibleNameFromContent = !!/content/i.test($features.find('.role-namefrom').text());
		const accessibleNameProhibited = !!/prohibited/i.test($features.find('.role-namefrom').text());
		const $childrenPresentational = $features.find('.role-childpresentational').text();
		const childrenPresentational = /true/i.test($childrenPresentational)
			? true
			: /false/i.test($childrenPresentational)
				? false
				: undefined;
		const ownedProperties = arrayUnique(
			[...ownedRequiredProps, ...ownedInheritedProps, ...ownedProps].toSorted(nameCompare),
		);
		const prohibitedProperties = $features
			.find('.role-disallowed li code')
			.toArray()
			.map(el => $(el).text().trim());
		roles.push({
			name,
			description,
			isAbstract,
			deprecated,
			generalization,
			requiredAccessibilityParentRole,
			allowedAccessibilityChildRoles,
			accessibleNameRequired,
			accessibleNameFromAuthor,
			accessibleNameFromContent,
			accessibleNameProhibited,
			childrenPresentational,
			ownedProperties,
			prohibitedProperties,
		});
	});

	// Synonym
	if (version === '1.1' || version === '1.2') {
		const presentationRole = roles.find(role => role.name === 'presentation');
		if (presentationRole) {
			const noneRoleIndex = roles.findIndex(role => role.name === 'none');
			roles[noneRoleIndex] = {
				...presentationRole,
				name: 'none',
				description: roles[noneRoleIndex]?.description,
			};
		}
	} else {
		const noneRole = roles.find(role => role.name === 'none');
		if (noneRole) {
			const noneRoleIndex = roles.findIndex(role => role.name === 'presentation');
			roles[noneRoleIndex] = {
				...noneRole,
				name: 'presentation',
				description: roles[noneRoleIndex]?.description,
			};
		}

		const imageRole = roles.find(role => role.name === 'image');
		if (imageRole) {
			const imgRoleIndex = roles.findIndex(role => role.name === 'img');
			roles[imgRoleIndex] = {
				...imageRole,
				name: 'img',
				description: roles[imgRoleIndex]?.description,
			};
		}
	}

	// Manual override of `separator`: `aria-valuenow` becomes required only when focusable,
	// and `aria-valuemin` / `aria-valuemax` (required by the ARIA 1.1 table only) lose
	// `required`, and on purpose any `requiredCondition` with it, as a condition means
	// nothing on a property that is not required. The WHY and the passage that decides it
	// are in the JSDoc of `ARIARoleOwnedProperties` in `@markuplint/ml-spec/src/types/index.ts`,
	// which also defines the literal values allowed in `requiredCondition` — extend that
	// union before adding new conditions here.
	//
	// Scope boundary: overrides here must be per-role. Per-element ARIA-in-HTML
	// data (`implicitRole`, `permittedRoles`, etc.) belongs in the manual
	// `src/spec.<element>.jsonc` sources, not in the generator.
	const separatorRoleIndex = roles.findIndex(role => role.name === 'separator');
	if (separatorRoleIndex !== -1) {
		const separatorRole = roles[separatorRoleIndex]!;
		roles[separatorRoleIndex] = {
			...separatorRole,
			ownedProperties: separatorRole.ownedProperties?.map(prop => {
				if (prop.name === 'aria-valuenow' && prop.required) {
					return { ...prop, requiredCondition: 'focusable' as const };
				}
				if ((prop.name === 'aria-valuemin' || prop.name === 'aria-valuemax') && prop.required) {
					const rest = { ...prop };
					delete rest.required;
					delete rest.requiredCondition;
					return rest;
				}
				return prop;
			}),
		};
	}

	return roles.toSorted(nameCompare);
}

async function getProps(version: ARIAVersion, roles: readonly ScrapedARIARole[]) {
	const $ = await fetch(ariaSpecURLByVersion(version));

	const ariaNameList: Set<string> = new Set();
	for (const role of roles) {
		if (role.ownedProperties)
			for (const prop of role.ownedProperties) {
				ariaNameList.add(prop.name);
			}
	}

	const { implicitProps } = await getAriaInHtml();

	const globalStatesAndProperties = new Set(
		$('#global_states li a')
			.toArray()
			.map(el => {
				const href = $(el).prop('href');
				const hashIndex = href?.indexOf('#');
				const hash = hashIndex === -1 ? undefined : href?.slice(hashIndex);
				return hash?.slice(1);
			})
			.filter((s): s is string => !!s),
	);
	const arias = [...ariaNameList].toSorted().map((name): ScrapedARIAProperty => {
		const $section = $(`#${name}`);
		const className = $section.attr('class');
		const type = className && /property/i.test(className) ? 'property' : 'state';
		const deprecated = (className && /deprecated/i.test(className)) || undefined;
		const $value = $section.find(`table .${type}-value, table .property-value, .state-features .property-value`);
		const value = $value.text().trim() as ARIAAttributeValue;
		const $valueDescriptions = $section.find(
			'table:is(.value-descriptions, .def:has(.value-description)) tbody tr',
		);
		const valueDescriptions: Record<string, string> = {};
		$valueDescriptions.each((_, $tr) => {
			const name = $($tr)
				.find('.value-name')
				.text()
				.replaceAll(/\(default\)\s*:?/gi, '')
				.trim();
			const desc = $($tr).find('.value-description').text().trim().replaceAll(/\s+/g, ' ');
			valueDescriptions[name] = desc;
		});
		const enumValues: string[] = [];
		if (value === 'token' || value === 'token list') {
			const values = $valueDescriptions
				.find('.value-name')
				.toArray()
				.map(el =>
					$(el)
						.text()
						.replaceAll(/\(default\)\s*:?/gi, '')
						.trim(),
				);
			enumValues.push(...values);
		}
		const $defaultValue = $section.find(
			'table:is(.value-descriptions, .def:has(.value-description)) .value-name .default',
		);
		const defaultValue =
			$defaultValue
				.text()
				// eslint-disable-next-line unicorn/prefer-string-replace-all -- Need case-insensitive flag
				.replaceAll(/\(default\)/gi, '')
				.trim() || undefined;
		const isGlobal = globalStatesAndProperties.has(name) || undefined;

		let equivalentHtmlAttrs: EquivalentHtmlAttr[] | undefined;
		const implicitOwnProps = implicitProps.filter(p => p.name === name);
		if (implicitOwnProps.length > 0) {
			equivalentHtmlAttrs = implicitOwnProps.map(attr => ({
				htmlAttrName: attr.htmlAttrName,
				value: attr.value,
				...(attr.condition ? { condition: attr.condition } : {}),
			}));
		}

		const aria: WritableDeep<ScrapedARIAProperty> = {
			name,
			type,
			deprecated,
			value,
			enum: enumValues,
			defaultValue,
			isGlobal,
			equivalentHtmlAttrs,
			valueDescriptions: Object.keys(valueDescriptions).length > 0 ? valueDescriptions : undefined,
		};

		// Conditional Value
		switch (name) {
			case 'aria-checked': {
				aria.value = 'true/false';
				aria.conditionalValue = [
					{
						role: ['checkbox', 'menuitemcheckbox'],
						value: 'tristate',
					},
				];
				break;
			}
			case 'aria-hidden': {
				if (aria.equivalentHtmlAttrs)
					for (const attr of aria.equivalentHtmlAttrs) {
						if (attr.htmlAttrName === 'hidden') {
							attr.isNotStrictEquivalent = true;
						}
					}
				break;
			}
		}

		return aria;
	});

	return arias.toSorted(nameCompare);
}

async function getAriaInHtml() {
	return readAriaInHtml(await fetch('https://www.w3.org/TR/html-aria/'));
}

/**
 * Reads §4.2 of ARIA in HTML, "Requirements for use of ARIA attributes in place of equivalent
 * HTML attributes": each row names a native attribute (the first link of its `th`) and the
 * ARIA attribute it stands for (the first `code` of its first `td`, `"..."` for the value of the
 * native attribute itself).
 *
 * The row of `contenteditable` is the one whose condition is not the presence of the attribute:
 *
 * > Element with contenteditable=true or element without contenteditable attribute whose closest ancestor with a contenteditable attribute has contenteditable="true".
 *
 * It is read like the others and carries `condition: 'editable'`, so that a reader does not take
 * `contenteditable="false"` for the editable state; the ancestors are known to the element
 * (`MLElement#isContentEditable`), not to the generator, which sees no document.
 *
 * @param $ - The loaded document of ARIA in HTML.
 * @returns The ARIA attribute, its value (`null` for the value of the native attribute) and the
 *   native attribute of each row that names an ARIA attribute.
 * @see https://www.w3.org/TR/html-aria/#docconformance-attr
 */
export function readAriaInHtml($: cheerio.CheerioAPI) {
	const implicitProps: {
		name: string;
		value: string | null;
		htmlAttrName: string;
		condition?: 'editable';
	}[] = [];
	const $implicitProps = $(
		'#requirements-for-use-of-aria-attributes-in-place-of-equivalent-html-attributes table tbody tr',
	).toArray();
	for (const $implicitProp of $implicitProps) {
		const htmlAttrName = $($implicitProp).find('th:nth-of-type(1) a').eq(0).text();
		const implicitProp = $($implicitProp).find('td:nth-of-type(1) code').eq(0).text();
		const [name, _value] = implicitProp.split('=');
		if (!name) {
			continue;
		}

		const value = _value?.replaceAll(/"|'/g, '').trim() ?? null;
		const data = {
			name: name,
			value: value === '...' ? null : value,
			htmlAttrName,
			...(htmlAttrName === 'contenteditable' ? { condition: 'editable' as const } : {}),
		};
		implicitProps.push(data);
	}
	return {
		implicitProps,
	};
}

/**
 * Returns the first non-empty match; falls back to the last selector's
 * (empty) result when none match.
 */
function $$(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	$el: cheerio.Cheerio<Element>,
	selectors: readonly string[],
) {
	let $found = $el;
	for (const selector of selectors) {
		$found = $el.find(selector);
		if ($found.length > 0) {
			return $found;
		}
	}
	return $found;
}
