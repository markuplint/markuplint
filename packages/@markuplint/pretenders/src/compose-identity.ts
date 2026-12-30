import type { ElementContent, NamedPlace, PassedContents } from './contents.js';
import type { Identity } from './types.js';
import type { IntegrationPoints } from '@markuplint/ml-ast';
import type { PretenderAttr, PretenderContent, Slot } from '@markuplint/ml-config';

import { vuePropKey } from '@markuplint/shared';

import { findSlots, holdsSlot, isTrivialContents, joinTexts } from './contents.js';

/**
 * What a scanner says of a component before it is put together with the component that it renders. What it passes to the
 * named slots of that component, where its own are ({@link NamedPlace}), and where that component is declared have no
 * place in a pretender ({@link toPretended}).
 */
export type ScannedIdentity = Exclude<Identity, string> & {
	readonly passed?: PassedContents;
	/**
	 * Where the component that `element` names is declared (`file:line:col`), when the same file declares the name, or
	 * `null` when that is no component that the scanner describes (`const Item = make()`). `undefined` when the file does
	 * not declare the name, or the scanner does not tell.
	 */
	readonly declaredAt?: string | null;
};

type DetailedIdentity = ScannedIdentity;

/**
 * What the composition needs to know of the files the identities are from.
 */
export type ComposeOptions = {
	/**
	 * Whether the outer component is written in a Vue template, where an attribute reaches a prop of the
	 * inner component by the camelCase of its name.
	 */
	readonly vue?: boolean;
	/**
	 * Which integration points the language of the outer component follows (those of the HTML parser when omitted), for
	 * the namespace of the elements that wrap its children.
	 */
	readonly integrationPoints?: IntegrationPoints;
};

/**
 * Describes a component (`outer`) whose root is another component (`inner`) as the
 * element that `inner` finally renders, keeping what both put around the children.
 *
 * `outer.contents` are the children `outer` hands to `inner`, so they take the place of the `{ slot: true }` entries
 * of `inner`, wherever these are in the tree that `inner` renders. The position of the children of `outer` comes with
 * them, and the slots of the result are where it is. What `outer` passes to a named slot of `inner` takes the place of
 * that slot in the same way.
 *
 * Known limitation: a component whose `slots` name the wrappers, with no `contents` that say where they are
 * (a template scanned by a parser package that does not report what an element holds), does not tell its tree:
 *
 * - The wrappers of such an `outer` are the wrappers of the result, and what `inner` renders around them is dropped.
 * - The wrapper of such an `inner` takes what `outer` hands over, and what surrounds that wrapper is not known.
 *
 * When `inner` does not render its children (`slots: null`), nothing `outer` hands over
 * is rendered, so `inner` is the result as it is. So is it when `outer` is only an element
 * name: it says nothing about its children.
 *
 * The attributes `outer` writes on `inner` reach the element only through the props
 * `inner` passes on, and a scanner cannot see how `inner` handles its props, so
 * they are composed conservatively (see {@link composeAttrs}):
 *
 * - They are added to the attributes of an element only when `inner` spreads its props
 *   on it (`inheritAttrs`), and are dropped otherwise (`variant="primary"` is consumed by `inner`
 *   and is not an attribute of the element). A name both write is kept when the values
 *   agree and is `{ dynamic: true }` otherwise, because which one wins depends on the position
 *   of the spread, which a scanner does not record.
 * - The result spreads its props on it (`inheritAttrs`) only when both `outer` and `inner` do:
 *   the attributes written at the usage site of `outer` reach the element only through both.
 * - An attribute of `inner` that takes the value of one of its props (`{ fromAttr }`)
 *   takes what `outer` writes for that prop instead, because the usage site of `inner` is
 *   now `outer`. It is omitted when `outer` does not pass the prop on.
 * - When `outer` may write attributes that are not declared (`dynamicAttrs`), so may each element of `inner` that takes
 *   a prop.
 *
 * ARIA properties (`aria`) are not composed, and the result carries those of `inner`.
 * The scanners do not write `aria` at all: they write `aria-label` and the like as attributes
 * (`attrs`), so that the name is computed by the accessible name algorithm. `aria.name` would
 * take precedence over `aria-labelledby`, which no component source says.
 *
 * The result is again a description of the element that `inner` renders, so a longer
 * chain composes one hop at a time, from the outermost component inward.
 */
export function composeIdentity(outer: Identity, inner: Identity, options?: ComposeOptions): Identity {
	const composedInner = typeof inner === 'string' ? inner : composeAttrs(outer, inner, options);
	if (typeof outer === 'string') {
		return typeof composedInner === 'string' ? composedInner : toPretendedContents(composedInner);
	}

	const innerDetail: DetailedIdentity =
		typeof composedInner === 'string' ? { element: composedInner } : composedInner;
	// `null` means no slot, and omitting `slots` means `true`; `??` would fold the former into the latter.
	const innerSlots = innerDetail.slots === undefined ? true : innerDetail.slots;
	const { passed }: ScannedIdentity = outer;
	if (innerSlots === null && !passed && !innerDetail.passed) {
		return toPretendedContents(innerDetail);
	}

	const outerSlots = outer.slots === undefined ? true : outer.slots;
	const rest = omit(innerDetail, ['slots', 'contents', 'passed']);
	const isSlotsImplicit = innerDetail.slots === undefined;
	const tree = toTree(innerSlots, innerDetail.contents);
	const handed = toTree(outerSlots, outer.contents) ?? (innerSlots === null ? [] : undefined);

	if (tree && handed) {
		const contents = substitute(tree, handed, passed);
		const slots = findSlots(
			{ element: rest.element, attrs: rest.attrs ?? [], contents },
			options?.integrationPoints ?? 'html',
		);
		const passedOn =
			innerDetail.passed && mapPassed(innerDetail.passed, given => substitute(given, handed, passed));
		return build({ ...rest, ...(passedOn ? { passed: passedOn } : {}) }, slots, contents, isSlotsImplicit);
	}

	if (!handed) {
		return build(rest, outerSlots, undefined, isSlotsImplicit);
	}

	if (outerSlots === null || innerSlots === null || innerSlots === true) {
		// The wrapper of `inner` takes what `outer` hands over, but what surrounds that
		// wrapper inside the root is not known.
		return build(rest, null, [{ dynamic: true }], false);
	}

	return build(
		rest,
		innerSlots.map(slot => {
			const contents = substitute(slot.contents ?? [{ slot: true }], handed, passed);
			const slotRest = omit(slot, ['contents']);
			return isTrivialContents(contents) ? slotRest : { ...slotRest, contents };
		}),
		undefined,
		false,
	);
}

/**
 * What a component renders in its outermost element, with the position of its children, or `undefined` when it has
 * wrappers whose places are not told.
 */
function toTree(
	slots: null | true | readonly Slot[],
	contents: readonly PretenderContent[] | undefined,
): readonly PretenderContent[] | undefined {
	if (slots === null) {
		return contents ?? [];
	}
	if (slots === true) {
		return contents ?? [{ slot: true }];
	}
	return contents && holdsSlot(contents) ? contents : undefined;
}

/**
 * How many entries {@link substitute} adds at most, but for `handed` in its first place. A component that renders its
 * children in two places gives another one that does twice as many of them, and so on for each component in the chain.
 */
const MAX_ADDED = 1000;

/**
 * Replaces each `{ slot: true }` in `contents`, at any depth, with `handed`, and each named slot with what is `passed` to
 * it. Of one that nothing is passed to, it is not known what is there: what the slot holds then, or nothing. Neither is
 * it told of one that there is no room for ({@link MAX_ADDED}).
 */
function substitute(
	contents: readonly PretenderContent[],
	handed: readonly PretenderContent[],
	passed?: PassedContents,
): readonly PretenderContent[] {
	let isHandedPlaced = false;
	let room = MAX_ADDED;

	const place = (given: readonly PretenderContent[]) => {
		const added = countEntries(given) - 1;
		if (added > room) {
			return UNKNOWN;
		}
		room -= Math.max(added, 0);
		return given;
	};
	const replace = (entries: readonly PretenderContent[]): readonly PretenderContent[] =>
		joinTexts(
			entries.flatMap(entry => {
				if ('slot' in entry) {
					if (isHandedPlaced) {
						return place(handed);
					}
					isHandedPlaced = true;
					return handed;
				}
				if (isNamedPlace(entry)) {
					return place(passed?.get(entry.slotName) ?? UNKNOWN);
				}
				return 'element' in entry && entry.contents
					? [{ ...entry, contents: replace(entry.contents) }]
					: [entry];
			}),
		);
	return replace(contents);
}

function countEntries(contents: readonly PretenderContent[]): number {
	let count = contents.length;
	for (const entry of contents) {
		count += 'element' in entry && entry.contents ? countEntries(entry.contents) : 0;
	}
	return count;
}

const UNKNOWN: readonly PretenderContent[] = [{ dynamic: true }];
const SLOT: readonly PretenderContent[] = [{ slot: true }];

function isNamedPlace(entry: PretenderContent): entry is NamedPlace {
	return 'slotName' in entry;
}

function mapPassed(
	passed: PassedContents,
	map: (contents: readonly PretenderContent[]) => readonly PretenderContent[],
): PassedContents {
	return new Map([...passed].map(([name, contents]) => [name, map(contents)]));
}

/**
 * What a pretender says of a component: without what only the composition reads.
 *
 * What the component passes to a named slot of its root is still there when nothing describes the component that the
 * root is. The children given to the component that are in it are rendered somewhere in that root, then.
 *
 * @param identity - The description of the component, after the components that it renders are put together with it
 * @param integrationPoints - Which integration points the language of the component follows
 * @returns The value for `as` of the pretender
 */
export function toPretended(identity: Identity, integrationPoints: IntegrationPoints): Identity {
	if (typeof identity === 'string') {
		return identity;
	}
	const pretended = toPretendedContents(identity);
	const { passed } = pretended;
	// Every component that is known is put in its place by now
	const rest = omit(pretended, ['passed', 'declaredAt']);
	const given = [...(passed?.values() ?? [])].flat();
	if (!holdsSlot(given)) {
		return rest;
	}
	const contents = [...UNKNOWN, ...(rest.contents ?? (rest.slots === null ? [] : SLOT)), ...given];
	return { ...rest, slots: findSlots({ element: rest.element, contents }, integrationPoints), contents };
}

/** Takes the names off the places of the named slots, as nothing that is known is passed to them. */
function toPretendedContents(identity: ScannedIdentity): ScannedIdentity {
	const { slots, contents, passed } = identity;
	return {
		...identity,
		...(Array.isArray(slots)
			? {
					slots: slots.map(slot =>
						slot.contents ? { ...slot, contents: substitute(slot.contents, SLOT) } : slot,
					),
				}
			: {}),
		...(contents ? { contents: substitute(contents, SLOT) } : {}),
		...(passed ? { passed: mapPassed(passed, given => substitute(given, SLOT)) } : {}),
	};
}

/**
 * A bare element name stays a bare name, and `slots` is left out when it would
 * only restate the default that `inner` left implicit. The scanners never write
 * a bare name, so this only keeps the shape of an identity written in a config.
 */
function build(
	rest: Omit<DetailedIdentity, 'slots' | 'contents'>,
	slots: DetailedIdentity['slots'],
	contents: readonly PretenderContent[] | undefined,
	isSlotsImplicit: boolean,
): Identity {
	const hasContents = contents != null && !isTrivialContents(contents);
	const keys = Object.keys(rest);
	if (isSlotsImplicit && slots === true && !hasContents && keys.length === 1) {
		return rest.element;
	}

	return {
		...rest,
		...(slots === true && isSlotsImplicit ? {} : { slots }),
		...(hasContents ? { contents } : {}),
	};
}

/**
 * Composes the attributes that `outer` writes on `inner` into what `inner` says about
 * the elements that it renders: the root, the wrappers of its slots, and its contents at any
 * depth. The rules are in {@link composeIdentity}.
 */
function composeAttrs(outer: Identity, inner: DetailedIdentity, options?: ComposeOptions): DetailedIdentity {
	const isVue = options?.vue === true;
	const written: WrittenAttrs =
		typeof outer === 'string'
			? { attrs: [], isSpread: false, omitted: [], isDynamic: false, isVue }
			: {
					attrs: outer.attrs ?? [],
					isSpread: outer.inheritAttrs === true,
					omitted: outer.omitInheritedAttrs ?? [],
					isDynamic: outer.dynamicAttrs === true,
					isVue,
				};
	const { slots, contents, passed } = inner;

	return {
		...omit(inner, [
			'element',
			'elementFromAttr',
			'attrs',
			'inheritAttrs',
			'omitInheritedAttrs',
			'dynamicAttrs',
			'slots',
			'contents',
			'passed',
		]),
		...composeElement(outer, inner, isVue),
		...composeAttrsOfElement(inner, written),
		...(slots === undefined
			? {}
			: { slots: Array.isArray(slots) ? slots.map(slot => composeAttrsOfSlot(slot, written)) : slots }),
		...(contents ? { contents: composeAttrsOfContents(contents, written) } : {}),
		...(passed ? { passed: mapPassed(passed, given => composeAttrsOfContents(given, written)) } : {}),
	};
}

/** What the outer component writes on the inner one. */
type WrittenAttrs = {
	readonly attrs: readonly PretenderAttr[];
	/** Whether the outer component spreads its props too */
	readonly isSpread: boolean;
	/** The props that the outer component takes for itself, which the spread does not pass on */
	readonly omitted: readonly string[];
	/** Whether the outer component may write attributes that are not in `attrs` */
	readonly isDynamic: boolean;
	readonly isVue: boolean;
};

type AttrsOfElement = Pick<
	DetailedIdentity,
	'attrs' | 'inheritAttrs' | 'omitInheritedAttrs' | 'dynamicAttrs' | 'elementFromAttr'
>;

/**
 * The attributes of an element that `inner` renders, once `outer` writes the props of `inner`.
 */
function composeAttrsOfElement(
	{ attrs, inheritAttrs, omitInheritedAttrs = [], dynamicAttrs, elementFromAttr }: AttrsOfElement,
	written: WrittenAttrs,
): Omit<AttrsOfElement, 'elementFromAttr'> {
	const own = (attrs ?? []).flatMap(attr => resolveAttr(attr, written));
	// What `inner` takes for itself (`omitInheritedAttrs`, the prop that tells the element) is not an attribute of
	// the element
	const consumed = [...omitInheritedAttrs, ...(elementFromAttr ? [elementFromAttr] : [])];
	const passedOn = written.attrs.filter(
		attr => !consumed.some(name => isSameAttrName(attr.name, name, written.isVue)),
	);
	const composed = inheritAttrs ? addAttrs(own, passedOn) : own;
	const isSpread = inheritAttrs === true && written.isSpread;
	const omitted = isSpread ? [...new Set([...written.omitted, ...omitInheritedAttrs])] : [];
	const takesProp = inheritAttrs || attrs?.some(({ value }) => typeof value === 'object' && 'fromAttr' in value);
	const isDynamic = dynamicAttrs || (written.isDynamic && takesProp);

	return {
		...(composed.length > 0 ? { attrs: composed } : {}),
		...(isSpread ? { inheritAttrs: true } : {}),
		...(omitted.length > 0 ? { omitInheritedAttrs: omitted } : {}),
		...(isDynamic ? { dynamicAttrs: true } : {}),
	};
}

function composeAttrsOfSlot(slot: Slot, written: WrittenAttrs): Slot {
	const { attrs, inheritAttrs, omitInheritedAttrs, dynamicAttrs } = composeAttrsOfElement(slot, written);
	const { contents } = slot;
	return {
		...omit(slot, ['attrs', 'inheritAttrs', 'dynamicAttrs', 'contents']),
		...(attrs ? { attrs } : {}),
		// A slot cannot tell what is left out, so that all of the attributes would be taken to be on it: what the usage site
		// writes may be on it, and is not told
		...(inheritAttrs && !omitInheritedAttrs ? { inheritAttrs } : {}),
		...(dynamicAttrs || (inheritAttrs && omitInheritedAttrs) ? { dynamicAttrs: true } : {}),
		...(contents ? { contents: composeAttrsOfContents(contents, written) } : {}),
	};
}

function composeAttrsOfContents(
	contents: readonly PretenderContent[],
	written: WrittenAttrs,
): readonly PretenderContent[] {
	return contents.map(entry => {
		if (!('element' in entry)) {
			return entry;
		}
		const composed: ElementContent = {
			...omit(entry, ['attrs', 'inheritAttrs', 'omitInheritedAttrs', 'dynamicAttrs', 'contents']),
			...composeAttrsOfElement(entry, written),
			...(entry.contents ? { contents: composeAttrsOfContents(entry.contents, written) } : {}),
		};
		return composed;
	});
}

/**
 * The element that `inner` renders once `outer` writes its props, for an `inner` that renders the element
 * that the usage site writes (`elementFromAttr`): the value that `outer` writes for the prop, the prop of `outer`
 * that it takes the value from, or, when `outer` writes nothing and passes its props on, the prop as it is.
 * Without a prop to tell it, `inner` renders the element that it renders when the usage site writes none
 * (`element`). Whether the prop reaches `inner` in any other way is not known ({@link isElementUnknown}).
 */
function composeElement(
	outer: Identity,
	inner: DetailedIdentity,
	isVue: boolean,
): { readonly element: string; readonly elementFromAttr?: string } {
	const prop = inner.elementFromAttr;
	if (prop === undefined) {
		return { element: inner.element };
	}
	const written = typeof outer === 'string' ? undefined : writtenAttr(outer, prop, isVue);
	if (written) {
		const { value } = written;
		if (typeof value === 'string' && value !== '' && !isSpreading(outer)) {
			return { element: value };
		}
		if (typeof value === 'object' && 'fromAttr' in value && !isSpreading(outer)) {
			return { element: inner.element, elementFromAttr: value.fromAttr };
		}
		return { element: inner.element };
	}
	return isPassedOn(outer, prop, isVue)
		? { element: inner.element, elementFromAttr: prop }
		: { element: inner.element };
}

/**
 * Whether the element that `inner` renders is not known after `outer` writes its props: `inner` renders the element
 * that the usage site writes (`elementFromAttr`), and `outer` writes that prop in a way that does not tell it
 * (`as={tag}`, a boolean, a value beside a spread whose position decides). The chain of components stops at `inner`
 * then, as it does at a component that no scan describes.
 */
export function isElementUnknown(outer: Identity, inner: Identity, options?: ComposeOptions): boolean {
	if (typeof inner === 'string' || inner.elementFromAttr === undefined || typeof outer === 'string') {
		return false;
	}
	const written = writtenAttr(outer, inner.elementFromAttr, options?.vue === true);
	if (!written) {
		return false;
	}
	const { value } = written;
	// So may one that is not told, which can be after it
	if (isSpreading(outer) || outer.dynamicAttrs === true) {
		return true;
	}
	if (typeof value === 'string') {
		return value === '';
	}
	return value === undefined || !('fromAttr' in value);
}

function writtenAttr(outer: DetailedIdentity, name: string, isVue: boolean): PretenderAttr | undefined {
	return (outer.attrs ?? []).find(attr => isSameAttrName(attr.name, name, isVue));
}

function isSpreading(outer: Identity): boolean {
	return typeof outer !== 'string' && outer.inheritAttrs === true;
}

/** Whether the usage site of `outer` reaches `name` of what `outer` renders: `outer` spreads its props and takes the prop for itself not. */
function isPassedOn(outer: Identity, name: string, isVue: boolean): boolean {
	return (
		typeof outer !== 'string' &&
		outer.inheritAttrs === true &&
		!(outer.omitInheritedAttrs ?? []).some(omitted => isSameAttrName(omitted, name, isVue))
	);
}

/**
 * In a Vue template an attribute reaches a prop by the camelCase of its name; anywhere else the names are
 * matched without regard to case, as ml-core does.
 */
function isSameAttrName(a: string, b: string, isVue: boolean) {
	return isVue ? vuePropKey(a) === vuePropKey(b) : isSameName(a, b);
}

/**
 * Re-expresses an attribute of `inner` that takes the value of a prop (`{ fromAttr }`)
 * in terms of what `outer` writes. The other attributes are returned as they are.
 *
 * - `outer` writes the prop: its value. If `outer` spreads its props too, which of the two
 *   is rendered depends on the position of the spread, so it is dynamic. A boolean
 *   (`<Inner label />`) is `true`, which is not the string it would be as an attribute,
 *   and is dynamic as well.
 * - `outer` does not write it, but spreads its props: the usage site of `outer` may have it,
 *   so the attribute is left as it is.
 * - `outer` spreads an object that is not told: it may have it. The attribute is left out if `inner` omits it without the
 *   prop, as one that is not told (`dynamicAttrs`), and is dynamic otherwise.
 * - None of these: the prop is `undefined`. The attribute is omitted if `inner` says that it is
 *   omitted then (`omitIfMissing`), and is empty otherwise.
 */
function resolveAttr(attr: PretenderAttr, { attrs, isSpread, isDynamic, isVue }: WrittenAttrs): PretenderAttr[] {
	const { value } = attr;
	if (typeof value !== 'object' || !('fromAttr' in value)) {
		return [attr];
	}

	// In a Vue template an attribute reaches a prop by the camelCase of its name (`my-label` is `myLabel`, and
	// the prop declared as `'my-label'` is the same one), so both sides are read so.
	const propName = isVue ? vuePropKey(value.fromAttr) : value.fromAttr.toLowerCase();
	const written = attrs.find(outerAttr =>
		isVue ? vuePropKey(outerAttr.name) === propName : isSameName(outerAttr.name, propName),
	);
	if (written) {
		const writtenValue = written.value;
		if (isSpread || writtenValue === undefined || (typeof writtenValue === 'object' && 'dynamic' in writtenValue)) {
			return [{ name: attr.name, value: { dynamic: true } }];
		}
		return [{ name: attr.name, value: writtenValue }];
	}

	if (isSpread) {
		return [attr];
	}

	if (value.omitIfMissing) {
		return [];
	}
	return [isDynamic ? { name: attr.name, value: { dynamic: true } } : { name: attr.name }];
}

/**
 * Adds the attributes that `outer` writes to those of the element. A name both have is
 * kept when the values agree, and is dynamic otherwise.
 */
function addAttrs(attrs: readonly PretenderAttr[], added: readonly PretenderAttr[]): PretenderAttr[] {
	const result = [...attrs];
	for (const attr of added) {
		const index = result.findIndex(existing => isSameName(existing.name, attr.name));
		const existing = result[index];
		if (!existing) {
			result.push(attr);
		} else if (serializeValue(existing.value) !== serializeValue(attr.value)) {
			result[index] = { name: existing.name, value: { dynamic: true } };
		}
	}
	return result;
}

/**
 * Attribute names are matched without regard to case, as ml-core does.
 */
function isSameName(a: string, b: string) {
	return a.toLowerCase() === b.toLowerCase();
}

/**
 * Two values agree when they say the same thing, whatever the order of their keys.
 */
function serializeValue(value: PretenderAttr['value']) {
	if (value === undefined) {
		return 'boolean';
	}
	if (typeof value === 'string') {
		return `string:${value}`;
	}
	if ('dynamic' in value) {
		return 'dynamic';
	}
	if ('expression' in value) {
		return `expression:${value.expression}`;
	}
	return `fromAttr:${value.fromAttr.toLowerCase()}:${value.omitIfMissing === true}`;
}

function omit<T extends object, K extends keyof T>(value: T, keys: readonly K[]): Omit<T, K> {
	return Object.fromEntries(Object.entries(value).filter(([key]) => !keys.includes(key as K))) as Omit<T, K>;
}

/**
 * @param identity - What a component is
 * @returns The name of the tag at the root of it, as the source has it
 */
export function rootTagOf(identity: ScannedIdentity | string): string {
	return typeof identity === 'string' ? identity : identity.element;
}
