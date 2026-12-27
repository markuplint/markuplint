import type { Contents } from './types.js';
import type { PermittedContentPattern } from '@markuplint/ml-spec';
import type { ReadonlyDeep } from 'type-fest';

import { cmLog } from './debug.js';
import { isChoice, isModel, isTransparent, normalizeModel } from './utils.js';

/** The most models that one is read as. Each is asked for the children of an element, so this is a bound of the cost. */
const MAX_MODELS = 64;

const cache = new WeakMap<Contents, readonly Contents[]>();

/**
 * Reads a content model with a transparent entry below its top as the models that it stands for, each with that entry at its
 * top: the readers of a transparent element look for it there. A `choice` stands for one model for each of its branches, and a
 * group that is taken once at most for its content.
 *
 * Two transparent entries that follow each other become one that takes what either takes.
 *
 * A model is given back as it is when it has no such entry below its top, which is so for every element of HTML; when the entry
 * is in a group that may repeat, as neither the schema nor HTML tells what a repeated transparent content is; and when it
 * stands for too many models. An entry that stays below the top takes every child.
 *
 * @param contents - The content model definition
 * @returns The models, in the order that the branches are written in. They are the same objects each time
 */
export function flattenTransparent(contents: Contents): readonly Contents[] {
	let models = cache.get(contents);
	if (!models) {
		const flat = flatten(contents);
		if (!flat && cmLog.enabled) {
			cmLog(
				'A content model stands for more than %d models: its transparent entries that are not at the top take every child; false negatives are possible',
				MAX_MODELS,
			);
		}
		models = (flat ?? [contents]).map(model => mergeTransparent(model));
		cache.set(contents, models);
	}
	return models;
}

/** @returns `null` when there are too many */
function flatten(contents: Contents): readonly Contents[] | null {
	if (!contents.some(entry => !isTransparent(entry) && holdsTransparent(entry))) {
		return [contents];
	}
	let models: readonly Contents[] = [[]];
	for (const entry of contents) {
		const alternatives = flattenEntry(entry);
		if (!alternatives || models.length * alternatives.length > MAX_MODELS) {
			return null;
		}
		models = models.flatMap(model => alternatives.map(alternative => [...model, ...alternative]));
	}
	return models;
}

/** The entries that one stands for, in each way that it is read */
function flattenEntry(entry: ReadonlyDeep<PermittedContentPattern>): readonly Contents[] | null {
	if (isTransparent(entry) || !holdsTransparent(entry)) {
		return [[entry]];
	}
	if (isChoice(entry)) {
		const branches = entry.choice.map(branch => flatten(branch));
		return branches.includes(null) ? null : branches.flatMap(branch => branch ?? []);
	}
	const { model, min } = normalizeModel(entry);
	const models = isModel(model) ? null : flatten(model);
	return models && min === 0 ? [...models, []] : models;
}

function holdsTransparent(entry: ReadonlyDeep<PermittedContentPattern>): boolean {
	if (isTransparent(entry)) {
		return true;
	}
	if (isChoice(entry)) {
		return entry.choice.some(branch => branch.some(entry => holdsTransparent(entry)));
	}
	const { model, max } = normalizeModel(entry);
	return max <= 1 && !isModel(model) && model.some(entry => holdsTransparent(entry));
}

function mergeTransparent(contents: Contents): Contents {
	const merged: Contents[number][] = [];
	for (const entry of contents) {
		const last = merged.at(-1);
		if (isTransparent(entry) && last && isTransparent(last)) {
			merged[merged.length - 1] = { transparent: `${last.transparent}, ${entry.transparent}` };
		} else {
			merged.push(entry);
		}
	}
	return merged.length === contents.length ? contents : merged;
}
