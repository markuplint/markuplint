import type { MLDocument } from '../node/document.js';
import type { MLElement } from '../node/element.js';
import type { PretenderContextPretender } from '../node/types.js';

/**
 * The elements that `MLElement#readAsWritten` shows as they are written at this moment, with what each pretends to be.
 *
 * It is module-level on purpose: `MLElement#readAsRendered` is asked of any element, whichever one is shown so.
 */
export const elementsAsWritten: {
	readonly el: MLElement<any, any>;
	readonly pretender: PretenderContextPretender<MLElement<any, any>, any, any>;
}[] = [];

/**
 * Whether every element of a document is what it is rendered as at this moment: not while the elements begin to pretend
 * one after another, nor while one is shown as it is written ({@link elementsAsWritten}). What is read of a tree
 * otherwise is not to be kept.
 *
 * @param document - A document
 * @returns `true` if what is read of its trees stays so
 */
export function isSettled(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	document: Pick<MLDocument<any, any>, 'hasPretended'>,
): boolean {
	return document.hasPretended && elementsAsWritten.length === 0;
}
