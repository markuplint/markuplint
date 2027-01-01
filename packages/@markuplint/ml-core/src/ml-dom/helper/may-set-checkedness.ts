/**
 * @module
 *
 * Which attributes leave the checkedness or the indeterminateness of an `input` to code, so that the absence of
 * `checked` does not tell that it is unchecked (`MLElement#mayHaveCheckednessSetByCode`).
 *
 * An event handler (`onClick`, `@click`) is not one: it changes the state after the user acts, which every control does.
 * Neither is a value known only at run time of another attribute (`id={a}`, `:value="a"`).
 */

import type { MLAttr } from '../node/attr.js';
import type { MLElement } from '../node/element.js';
import type { PlainData, RuleConfigValue } from '@markuplint/ml-config';

import { getAttrSpecs } from '@markuplint/ml-spec';

/**
 * The directives that are given the element or bound to its state, by the name that is written: `bind:this` and `use:` of
 * Svelte, `bind:group`, `x-ref`, `x-init`, `x-effect` and `x-model` of Alpine.js, and `v-model` and every custom directive of
 * Vue (a `v-*` that is not one of the built-in directives that leave the state of the element alone). `ref` is asked by the
 * name that is meant.
 */
const GIVES_CODE_THE_ELEMENT =
	/^(?:bind:(?:this|group)$|use:|x-(?:ref|init|effect|model)(?:[.:]|$)|v-(?!(?:bind|cloak|else|else-if|for|html|if|memo|on|once|pre|show|slot|text)(?:[.:]|$)))/;

/**
 * A binding of the DOM property that is not one of the attribute: `.checked` of Vue and Lit, `:checked.prop` of Vue,
 * `prop:checked` of Solid
 */
const BINDS_PROPERTY =
	/^(?:\.|prop:)(?:checked|indeterminate)(?:\.|$)|:(?:checked|indeterminate)(?:\.[a-z]+)*\.prop(?:\.|$)/;

/**
 * The namespaces of Solid that set the content attribute, which decides the checkedness under a name that the element
 * does not have: `attr:checked`, `bool:checked`. `indeterminate` is not one, as HTML has no such attribute.
 *
 * @see https://github.com/solidjs/solid-docs/blob/main/src/routes/reference/jsx-attributes/attr.mdx
 * @see https://github.com/solidjs/solid-docs/blob/main/src/routes/reference/jsx-attributes/bool.mdx
 */
const SETS_ATTRIBUTE = /^(?:attr|bool):(?:checked|defaultindeterminate)$/;

/**
 * The properties that a framework sets by an attribute that HTML does not have. Written in HTML as it is, or left as a
 * text by a template language, such an attribute sets nothing.
 */
const PROPS_OF_FRAMEWORKS = ['defaultChecked', 'indeterminate'];

/**
 * Whether an attribute leaves the checkedness or the indeterminateness of its element to code.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param attr - An attribute of the element
 * @param el - The element
 * @returns `true` if code may set the state
 */
export function maySetCheckedness<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	attr: MLAttr<T, O>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: MLElement<T, O>,
): boolean {
	if (attr.isSpread) {
		return true;
	}
	if (attr.isAbsent) {
		return false;
	}
	const written = attr.nameNode?.raw ?? attr.name;
	if (
		GIVES_CODE_THE_ELEMENT.test(written) ||
		BINDS_PROPERTY.test(written) ||
		SETS_ATTRIBUTE.test(written) ||
		attr.isNamedBy('ref')
	) {
		return true;
	}
	return PROPS_OF_FRAMEWORKS.some(
		name =>
			attr.isNamedBy(name) &&
			(attr.isDirective ||
				(attr.isDynamicValue === true && !attr.isAlwaysOutput) ||
				// The spec of a framework declares it (`defaultChecked` of React)
				!!getAttrSpecs(el, el.ownerMLDocument.specs)?.some(spec => spec.name === name)),
	);
}
