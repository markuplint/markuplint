import type { MLDocument } from '../node/document.js';
import type { MLElement } from '../node/element.js';
import type { MLNode } from '../node/node.js';
import type { PretenderContextPretender } from '../node/types.js';

/**
 * An element can be read in two ways: as it is rendered, and as it is written (`MLElement#readAsWritten`). They differ for
 * a component that has a pretender, and for what is in it and around it.
 *
 * What was read in one way must not be given in the other. A getter keeps what it read with {@link keepIfSettled}, and a
 * helper of this directory with {@link keepAsRead}. The other packages ask `MLNode#isSettled` first (`@markuplint/selector`,
 * `answer-memo.ts` of `@markuplint/ml-spec`). A helper that reads only what is written keeps it at once, as that is the same
 * in both ways (`getGivenNodes`, `getWrittenChildren`). The siblings in a tree are kept once for both (`TreeSiblings`).
 *
 * `as-written.spec.ts` checks every getter, and finds a new one itself. A method that has a parameter has to be added to the
 * `QUERIES` of that spec, and a function of `@markuplint/ml-spec` to its `ALGORITHMS`, or gets a test of its own there.
 *
 * @module
 */

/**
 * The elements that are read as they are written at this moment, with what each pretends to be.
 *
 * It is module-level on purpose: `MLElement#readAsRendered` is asked of any element, whichever one is read so.
 */
export const elementsAsWritten: {
	readonly el: MLElement<any, any>;
	readonly pretender: PretenderContextPretender<MLElement<any, any>, any, any>;
}[] = [];

/**
 * @param node - A node
 * @returns Whether it is an element that is read as it is written at this moment
 */
export function isAsWritten(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: MLNode<any, any>,
): node is MLElement<any, any> {
	return elementsAsWritten.some(({ el }) => el === node);
}

/**
 * Reads the elements as they are rendered, also while one is read as it is written. The reason is at
 * `MLElement#readAsRendered`.
 *
 * @template R - What is read
 * @param read - Reads the elements
 * @returns What `read` returns
 */
export function readAsRendered<R>(read: () => R): R {
	if (elementsAsWritten.length === 0) {
		return read();
	}
	const written = elementsAsWritten.splice(0);
	for (const { el, pretender } of written) {
		el.pretenderContext = pretender;
	}
	try {
		return read();
	} finally {
		for (const { el } of written) {
			el.pretenderContext = null;
		}
		elementsAsWritten.push(...written);
	}
}

/**
 * Reads the elements that are written in a node (`MLParentNode#children`).
 *
 * They are the same ones while a component among them is read as it is written, so `read` gives those that it keeps
 * ({@link isSettled}): a selector that names a component asks for the siblings of each one in a long list, and reading them
 * again takes the time of the whole list. A component that stands for a `template` and is a loop (`<Item v-for>`) is one of
 * them only as it is written, so they are read again for it.
 *
 * @template L - The elements
 * @param read - Reads the elements
 * @returns The elements
 */
export function readWrittenElements<L extends ArrayLike<unknown>>(read: () => L): L {
	const elements = readAsRendered(read);
	return elementsAsWritten.every(({ el }) => Array.prototype.includes.call(elements, el)) ? elements : read();
}

/**
 * Whether what is read of a tree may be kept, and what was kept may be given. It may not while the pretenders are applied to
 * one element after another, and while an element is read as it is written ({@link elementsAsWritten}): a `Card` that stands
 * for a `template` holds its children in a tree of their own, but not as it is written.
 *
 * @param document - A document
 * @returns `true` if every element is read as it is rendered, which does not change any more
 */
export function isSettled(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	document: Pick<MLDocument<any, any>, 'hasPretended'>,
): boolean {
	return document.hasPretended && elementsAsWritten.length === 0;
}

/**
 * Reads something of a node and keeps it, if every element is read as it is rendered ({@link isSettled}). Otherwise it is
 * read again each time, and what is kept is not given.
 *
 * @template V - What is read
 * @param document - The document
 * @param kept - What is kept, or `undefined`
 * @param read - Reads it
 * @param keep - Keeps it
 * @returns What `read` returns, or has returned before
 */
export function keepIfSettled<V extends {} | null>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	document: Pick<MLDocument<any, any>, 'hasPretended'>,
	kept: V | undefined,
	read: () => V,
	keep: (value: V) => V,
): V {
	if (!isSettled(document)) {
		return read();
	}
	return kept === undefined ? keep(read()) : kept;
}

/** Where something is kept, by what it is read of */
type Kept<K, V> = { get(key: K): V | undefined; set(key: K, value: V): unknown };

/**
 * What is kept while one element alone is read as it is written: for each such element, the place where something is kept
 * otherwise, and the one that is used instead
 */
const keptAsWritten = new WeakMap<object, Map<Kept<any, any>, Kept<any, any>>>();

/**
 * Reads something and keeps it, in one place while all elements are read as they are rendered ({@link isSettled}), and in
 * another one for each element that is read as it is written alone. While two or more are, nothing is kept. A selector such
 * as `Card:has(b ~ i)` reads a `Card` so, and asks for what is in it from every `i`.
 *
 * @template K - What it is read of
 * @template V - What is read
 * @param kept - Where it is kept while all elements are read as they are rendered
 * @param key - What it is read of
 * @param document - The document
 * @param read - Reads it
 * @returns What `read` returns
 */
export function keepAsRead<K, V extends {} | null>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	kept: Kept<K, V>,
	key: K,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	document: Pick<MLDocument<any, any>, 'hasPretended'>,
	read: () => V,
): V {
	if (!document.hasPretended || elementsAsWritten.length > 1) {
		return read();
	}
	const [written] = elementsAsWritten;
	const keptNow = written ? getKeptAsWritten(written.el, kept) : kept;
	let value = keptNow.get(key);
	if (value === undefined) {
		value = read();
		keptNow.set(key, value);
	}
	return value;
}

function getKeptAsWritten<K, V>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: MLElement<any, any>,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	kept: Kept<K, V>,
): Kept<K, V> {
	const ofElement = keptAsWritten.get(el) ?? new Map<Kept<any, any>, Kept<any, any>>();
	keptAsWritten.set(el, ofElement);
	const keptNow = ofElement.get(kept) ?? new Map<K, V>();
	ofElement.set(kept, keptNow);
	return keptNow;
}
