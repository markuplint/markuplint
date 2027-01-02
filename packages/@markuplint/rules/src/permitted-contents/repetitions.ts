import type { Repetitions } from './fits.js';
import type { ChildNode, Element, RenderedPart } from './types.js';

import { getFlatBranchesIn, mayRepeat } from '@markuplint/ml-core';

import { isUnknownCode } from './utils.js';

/**
 * Where a render of `el` may have the nodes more times than they are written: in a loop (`{#each}`, `v-for`,
 * `{xs.map(x => <a />)}`, a `<% for %>` whose tags are beside its content). Code whose output is not told (`{x}`) needs
 * nothing here: the evaluation of the content model keeps what it may render.
 *
 * @param nodes - The child nodes that the content model of `el` is evaluated for, in their order
 * @param el - The element that has them
 * @returns The loops, or `null` when every render has each node once at most
 */
export function getRepetitions(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	nodes: readonly ChildNode[],
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
): Repetitions | null {
	// Each loop by what makes it one, with the positions of its first node and of what follows its last
	const loops = new Map<object, [number, number]>();
	for (const [index, node] of nodes.entries()) {
		for (const loop of getLoopsAround(node, el)) {
			const range = loops.get(loop);
			if (range) {
				range[1] = index + 1;
			} else {
				loops.set(loop, [index, index + 1]);
			}
		}
	}
	return loops.size === 0 ? null : [...loops.values()];
}

/**
 * In how many ways the children are read at most, as the choices multiply (`n` conditions make `2^n` ways).
 */
const MAX_RENDERS = 64;

/**
 * The nodes of each way that the choices and the conditions among them are rendered (`getRenderedParts`): one of the
 * branches of `{a ? <b /> : <i />}` or of an `if` chain, what `{a && <b />}` renders or nothing, and so on. A loop is read
 * as it is written, as {@link getRepetitions} tells how often it renders, and code whose output is not told renders
 * nothing here.
 *
 * @param parts - What an element renders
 * @param el - The element
 * @returns The ways, or `null` when there are too many to read
 */
export function getRenders(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	parts: readonly RenderedPart[],
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
): readonly (readonly ChildNode[])[] | null {
	let renders: (readonly ChildNode[])[] = [[]];
	for (const part of parts) {
		let ways: (readonly ChildNode[])[];
		if ('text' in part) {
			continue;
		} else if ('node' in part) {
			if (isUnknownCode(part.node)) {
				continue;
			}
			ways =
				part.isAlwaysRendered || getLoopsAround(part.node, el).length > 0 ? [[part.node]] : [[part.node], []];
		} else {
			const ofBranches: (readonly ChildNode[])[][] = [];
			for (const branch of part.branches) {
				const ofBranch = getRenders(branch, el);
				if (!ofBranch) {
					return null;
				}
				ofBranches.push([...ofBranch]);
			}
			ways = [...(part.isExhaustive ? [] : [[]]), ...ofBranches.flat()];
			// Each time that a loop renders the choice, it may take another branch: two of them in either order. The
			// loop holds the choice when it has nodes of both, as against a loop that is in one branch.
			const loopsOfBranches = ofBranches.map(
				ofBranch => new Set(ofBranch.flat().flatMap(node => getLoopsAround(node, el))),
			);
			ways.push(
				...ofBranches.flatMap((one, i) =>
					ofBranches
						.filter(
							(_, j) => i !== j && [...loopsOfBranches[j]!].some(loop => loopsOfBranches[i]!.has(loop)),
						)
						.flatMap(other => one.flatMap(before => other.map(after => [...before, ...after]))),
				),
			);
		}
		if (renders.length * ways.length > MAX_RENDERS) {
			return null;
		}
		renders = renders.flatMap(before => ways.map(way => [...before, ...way]));
	}
	return renders;
}

/** The loops that the node is in, or is, up to `el` */
function getLoopsAround(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: ChildNode,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	el: Element,
): object[] {
	const loops: object[] = getFlatBranchesIn(node, el)
		.filter(({ type }) => type === 'each')
		.map(({ statement }) => statement);
	for (let current: ChildNode | null = node; current && current !== el;) {
		if (mayRepeat(current)) {
			loops.push(current);
		}
		current = current.syntacticalParentNode as ChildNode | null;
	}
	return loops;
}
