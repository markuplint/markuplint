/**
 * @module
 *
 * Which attributes tell what an element is, what it holds or what its name is, for one whose value or presence is not known
 * (`MLElement#hasMutableAttributes`). An attribute that tells none of these for any value, nor when it is absent, does not
 * keep a rule from judging the element: `<button disabled={a}>` has no name whether it is disabled or not.
 *
 * Only an attribute that the specs know of the element, `data-*` and the attributes of ARIA can be left out. Another one may
 * be a directive, or the prop of a component, that gives the content (`v-foo`, `text={a}`), and an attribute of a custom
 * element is for its own code.
 *
 * What is told here is for the element and all that reads it, a name that it gives to an ancestor included. Which of these
 * attributes give the element no name of its own is `givesNoName` in `helpers.ts` of `@markuplint/rules`.
 */

import type { MLAttr } from '../node/attr.js';
import type { MLElement } from '../node/element.js';
import type { MLShadowRoot } from '../node/shadow-root.js';
import type { PlainData, RuleConfigValue } from '@markuplint/ml-config';
import type { MLMLSpec } from '@markuplint/ml-spec';

import {
	ariaSpecs,
	ariaVersions,
	getAttrSpecs,
	getLabelableState,
	isPresentational,
	isShadowRoot,
} from '@markuplint/ml-spec';
import { asciiLowerCase, splitOnAsciiWhitespace } from '@markuplint/shared';

import { treeMayHoldLabelOfUnknownId } from './unknown-id.js';

/**
 * The attributes that say nothing of what the element is or has, by the name that is written:
 *
 * - The conditions and the loops of Vue, and `v-show`, which shows the element or not
 * - The events (`onClick` of React, `@click` and `v-on` of Vue and Alpine, `on:click` of Svelte, `hx-on::load` of htmx)
 * - What tells the framework which element it is (`key`, `ref`, `bind:this`)
 * - What styles it (`class`, `className`, `class:a`, `style:color`)
 */
const TELLS_NO_PROPERTY =
	/^(?:v-(?:if|else-if|else|for|show)$|[Oo][Nn][:A-Z]|@|v-on(?:[.:]|$)|(?:data-)?hx-on[:-]|x-(?:on:|show$)|bind:this$|(?:class|style):)/;

/** The same, by the name of the attribute that is meant: `class` of `:class`, `onclick` of `{onclick}` */
const NAMES_OF_NO_PROPERTY: ReadonlySet<string> = new Set(['key', 'ref', 'class', 'classname', 'style']);

/** The attributes whose values tell what the element is, holds or is named. {@link mayTell} names the elements that some do not */
const NAMES_THAT_TELL_THE_ELEMENT: ReadonlySet<string> = new Set([
	'alt',
	// Of `math`
	'alttext',
	'aria-hidden',
	'aria-label',
	'aria-labelledby',
	'aria-owns',
	'aria-placeholder',
	'aria-valuenow',
	'aria-valuetext',
	'contenteditable',
	// `defaultValue` of React
	'defaultvalue',
	// `display` and `visibility` hide an element of SVG
	'display',
	'hidden',
	'is',
	'label',
	'list',
	'multiple',
	'placeholder',
	'role',
	'scope',
	'shadowrootmode',
	'size',
	'slot',
	'tabindex',
	'title',
	'type',
	'value',
	'visibility',
	'xlink:title',
]);

/**
 * The attributes that tell it by being there, whatever their value is: an `a` is a link, a `details` shows its content, a
 * `popover` is not shown, an `object` has another content than its children, an `option` gives the value of its `select`.
 */
const NAMES_THAT_TELL_BY_PRESENCE: ReadonlySet<string> = new Set([
	'href',
	'xlink:href',
	'inert',
	'open',
	'popover',
	'data',
	'selected',
]);

/**
 * The attributes that make an element focusable (`mayBeFocusable` of `@markuplint/ml-spec`). An element that is, or that has
 * a global ARIA attribute, keeps its role whatever `role="none"` says.
 *
 * @see https://w3c.github.io/aria/#conflict_resolution_presentation_none
 */
const NAMES_THAT_MAKE_FOCUSABLE: ReadonlySet<string> = new Set([
	'contenteditable',
	'controls',
	'href',
	'tabindex',
	'usemap',
	'xlink:href',
]);

/**
 * Whether an attribute tells nothing of what the element is, what it holds or what its name is, whatever its value is and
 * whether it is there or not.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @param attr - An attribute that has a name
 * @param el - The element that has it, which is the one that a component stands for when the attribute is a prop
 * @returns `true` if the answer to what the element is does not depend on the attribute
 */
export function tellsNothing<T extends RuleConfigValue, O extends PlainData>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	attr: MLAttr<T, O>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: MLElement<T, O>,
): boolean {
	if (tellsNoProperty(attr)) {
		return true;
	}
	if (attr.isDirective || attr.isInnerHTML || attr.isTextContent) {
		return false;
	}
	const name = asciiLowerCase(attr.name);
	return isKnownAttr(name, el) && !mayTell(name, el);
}

/**
 * Whether an attribute that is known to be in the output (its value is a text with expressions in it) tells nothing else of
 * the element, whatever the value is: `id="a-{b}"`, `href="/{a}"`.
 *
 * @param attr - An attribute whose value has a text that is known
 * @returns `true` if the unknown part of the value does not matter
 */
export function tellsNothingAsText(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	attr: MLAttr<any, any>,
): boolean {
	const name = asciiLowerCase(attr.name);
	return !name.startsWith('aria-') && !NAMES_THAT_TELL_THE_ELEMENT.has(name);
}

/** Whether an attribute tells of no property of the element. The names of the events in lower case are those of the spec */
function tellsNoProperty(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	attr: MLAttr<any, any>,
): boolean {
	const name = asciiLowerCase(attr.name);
	return (
		TELLS_NO_PROPERTY.test(attr.nameNode?.raw ?? '') ||
		TELLS_NO_PROPERTY.test(attr.name) ||
		NAMES_OF_NO_PROPERTY.has(name) ||
		Object.hasOwn(attr.ownerMLDocument.specs.def['#globalAttrs']['#GlobalEventAttrs'] ?? {}, name)
	);
}

function mayTell(
	name: string,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: MLElement<any, any>,
): boolean {
	if (
		(name.startsWith('aria-') || NAMES_THAT_MAKE_FOCUSABLE.has(name)) &&
		splitOnAsciiWhitespace(asciiLowerCase(el.getAttribute('role') ?? '')).some(role => isPresentational(role))
	) {
		return true;
	}
	switch (name) {
		case 'id': {
			return mayBeLabeledByUnknownId(el);
		}
		case 'tabindex':
		case 'contenteditable': {
			return false;
		}
		case 'type': {
			return el.localName === 'input';
		}
		case 'value': {
			return el.localName !== 'button';
		}
		case 'disabled': {
			// The value of a `select` is that of the first option that is not disabled
			return el.localName === 'option' || el.localName === 'optgroup';
		}
		default: {
			return NAMES_THAT_TELL_THE_ELEMENT.has(name) || NAMES_THAT_TELL_BY_PRESENCE.has(name);
		}
	}
}

/**
 * Whether a `label` that is not found from the `id` may label the element, when the markup does not tell the `id`.
 *
 * A form control is given its `id` for a `label`, which may be in another file (`<input id={id}>` of a component), so it is
 * taken to have one. A button seldom has a `label`, so one has to be there. With a `role` it may stand for a form control
 * (`switch`, `combobox`). A shadow root may forward a `label` of its host to the element that it names by the `id`.
 */
function mayBeLabeledByUnknownId(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: MLElement<any, any>,
): boolean {
	if (getLabelableState(el) === 'unmatched') {
		return false;
	}
	const root = el.getRootNode();
	return (
		el.localName !== 'button' ||
		el.hasAttribute('role') ||
		(isShadowRoot<MLElement<any, any>>(root) &&
			(root as unknown as MLShadowRoot<any, any>).mayHaveReferenceTarget) ||
		treeMayHoldLabelOfUnknownId(el)
	);
}

/** The names of the attributes that the specs know, in lower case, by the list that `getAttrSpecs` gives, which it keeps for each element name */
const namesOfSpecs = new WeakMap<object, ReadonlySet<string>>();

function isKnownAttr(
	name: string,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: MLElement<any, any>,
): boolean {
	const specs = getAttrSpecs(el, el.ownerMLDocument.specs);
	if (!specs) {
		return false;
	}
	let names = namesOfSpecs.get(specs);
	if (!names) {
		names = new Set([...specs.map(spec => asciiLowerCase(spec.name)), ...namesOfAria(el.ownerMLDocument.specs)]);
		namesOfSpecs.set(specs, names);
	}
	return names.has(name) || name.startsWith('data-');
}

/** Not every name that starts with `aria-`: that of `:aria-[a]` of Vue is code */
function namesOfAria(specs: MLMLSpec): readonly string[] {
	return ariaVersions.flatMap(version => ariaSpecs(specs, version).props.map(prop => prop.name));
}
