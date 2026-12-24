import type { SvelteBlock, SvelteNode } from './svelte-parser/index.js';
import type { MLASTBlockBehaviorType } from '@markuplint/ml-ast';

/**
 * A tag of a block (`{#if a}`, `{:else}`, `{/if}`), and the nodes from it to the next one.
 */
export type BlockTag = {
	readonly nodeName: string;
	/** `null` for a block that has no alternative and is not repeated: `{#key}`, `{#snippet}` */
	readonly behavior: MLASTBlockBehaviorType | null;
	readonly start: number;
	readonly end: number;
	readonly nodes: readonly SvelteNode[];
};

type Branch = Pick<BlockTag, 'nodeName' | 'behavior' | 'nodes'> & {
	/** Where the last expression or pattern in the tag ends, when it has one */
	readonly codeEnd?: number;
};

/**
 * Reads the tags of a block in the order of the source, its closing one included.
 *
 * The syntax tree of Svelte has no position of a tag, but of the nodes after it and of the code in it. So a tag ends
 * where its first node starts, or, when it has none, at the first `}` after the code in it (a `}` before that may be one
 * of the code: `{:then { data }}`), and the next tag starts there or where the last node ends. The tags and their nodes
 * so cover the block without a gap or an overlap: a character that is in none of them would be read as a text.
 *
 * @param source - The source of the component
 * @param block - A block of the syntax tree of `source`
 * @returns The tags
 */
export function readBlockTags(
	source: string,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	block: SvelteBlock,
): readonly BlockTag[] {
	const tags: BlockTag[] = [];
	let start = block.start;

	const add = ({ nodeName, behavior, nodes, codeEnd = start }: Branch) => {
		const end = nodes.at(0)?.start ?? findInTag(source, codeEnd, String.raw`\}`)?.end ?? block.end;
		tags.push({ nodeName, behavior, start, end, nodes });
		start = nodes.at(-1)?.end ?? end;
	};
	const close = (nodeName: string, behavior: 'end' | null) => {
		tags.push({ nodeName, behavior, start, end: block.end, nodes: [] });
	};

	switch (block.type) {
		case 'IfBlock': {
			add({ nodeName: 'if', behavior: 'if', nodes: block.consequent.nodes, codeEnd: endOf(block.test) });
			let rest = block.alternate;
			while (rest) {
				const first = rest.nodes.at(0);
				// An `{#if}` that is written in the `{:else}` is a node of that branch, as any other
				const elseIf = first?.type === 'IfBlock' && first.elseif ? first : null;
				add(
					elseIf
						? {
								nodeName: 'elseif',
								behavior: 'if:elseif',
								nodes: elseIf.consequent.nodes,
								codeEnd: endOf(elseIf.test),
							}
						: { nodeName: 'else', behavior: 'if:else', nodes: rest.nodes },
				);
				rest = elseIf?.alternate ?? null;
			}
			close('/if', 'end');
			break;
		}
		case 'EachBlock': {
			add({
				nodeName: 'each',
				behavior: 'each',
				nodes: block.body.nodes,
				codeEnd: endOf(block.key ?? block.context ?? block.expression),
			});
			if (block.fallback) {
				add({ nodeName: 'each:empty', behavior: 'each:empty', nodes: block.fallback.nodes });
			}
			close('/each', 'end');
			break;
		}
		case 'AwaitBlock': {
			const codeEnd = endOf(block.expression);
			const branchOf = (name: 'then' | 'catch') => ({
				nodes: block[name]?.nodes ?? [],
				codeEnd: endOf(name === 'then' ? block.value : block.error),
			});
			// Svelte makes no `pending` when the head tells the first branch: `{#await promise then value}`
			const inHead = block.pending ? undefined : findInTag(source, codeEnd, 'then|catch')?.text;
			const head = isAwaitBranch(inHead) ? branchOf(inHead) : undefined;
			add({
				nodeName: 'await',
				behavior: 'await',
				nodes: head?.nodes ?? block.pending?.nodes ?? [],
				codeEnd: head?.codeEnd ?? codeEnd,
			});
			// The other two may come in either order
			let name = readBranchName(source, start);
			while (isAwaitBranch(name)) {
				add({ nodeName: `await:${name}`, behavior: `await:${name}`, ...branchOf(name) });
				name = readBranchName(source, start);
			}
			close('/await', 'end');
			break;
		}
		case 'KeyBlock': {
			add({ nodeName: 'key', behavior: null, nodes: block.fragment.nodes, codeEnd: endOf(block.expression) });
			close('/key', null);
			break;
		}
		case 'SnippetBlock': {
			const nameEnd = endOf(block.expression);
			// The type parameters (`<T extends { id: string }>`) are given as they are written, without a position
			const typeParamsEnd = block.typeParams
				? source.indexOf(block.typeParams, nameEnd) + block.typeParams.length
				: undefined;
			add({
				nodeName: 'snippet',
				behavior: null,
				nodes: block.body.nodes,
				codeEnd: endOf(block.parameters.at(-1)) ?? typeParamsEnd ?? nameEnd,
			});
			close('/snippet', null);
			break;
		}
	}

	return tags;
}

/**
 * The types of ESTree leave out the position that every node of Svelte has.
 */
function endOf<N extends object | null | undefined>(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: N,
): N extends object ? number : undefined;
function endOf(node: unknown) {
	return (node as { readonly end: number } | null | undefined)?.end;
}

function isAwaitBranch(name: string | undefined): name is 'then' | 'catch' {
	return name === 'then' || name === 'catch';
}

/**
 * The name of the tag `{:name}` that starts at `offset`, if one does.
 */
function readBranchName(source: string, offset: number): string | undefined {
	const tag = /\{\s*:([a-z]+)/y;
	tag.lastIndex = offset;
	return tag.exec(source)?.[1];
}

/**
 * Finds what stands after the last expression of a tag, where there are only white space, parentheses, names and
 * comments. What is in a comment is not found.
 *
 * @param source - The source of the component
 * @param offset - Where the expression ends
 * @param target - The source of a regular expression
 * @returns What it matched, and where that ends
 */
function findInTag(
	source: string,
	offset: number,
	target: string,
): { readonly text: string; readonly end: number } | undefined {
	const tokens = new RegExp(String.raw`/\*[\s\S]*?\*/|//.*|(${target})`, 'g');
	tokens.lastIndex = offset;
	for (let match = tokens.exec(source); match; match = tokens.exec(source)) {
		if (match[1] !== undefined) {
			return { text: match[1], end: tokens.lastIndex };
		}
	}
}
