import type { MLASTChildNode, MLASTElement, MLASTNodeTreeItem, MLASTText } from '@markuplint/ml-ast';

import { describe, test, expect } from 'vitest';

import { ChildList } from './child-list.js';
import { Parser } from './parser.js';

class TestParser extends Parser<never> {}

const base = { line: 1, col: 1, depth: 0 } as const;

function text(uuid: string, offset: number, raw = 'a'): MLASTText {
	return { ...base, uuid, offset, raw, type: 'text', nodeName: '#text', parentNode: null, parentNodeUuid: null };
}

function element(uuid: string, offset = 0): MLASTElement {
	return {
		...base,
		uuid,
		offset,
		raw: '<p>',
		type: 'starttag',
		nodeName: 'p',
		elementType: 'html',
		namespace: 'http://www.w3.org/1999/xhtml',
		attributes: [],
		childNodes: [],
		blockBehavior: null,
		parentNode: null,
		parentNodeUuid: null,
		pairNode: null,
		pairNodeUuid: null,
		tagOpenChar: '<',
		tagCloseChar: '>',
		isGhost: false,
		isFragment: false,
	};
}

const uuids = (parent: MLASTElement) => parent.childNodes.map(child => child.uuid);

describe('Parser#appendChild', () => {
	test('keeps the children in the order of the source, whatever order they come in', () => {
		const parser = new TestParser();
		const parent = element('p');
		parser.appendChild(parent, text('c', 30));
		parser.appendChild(parent, text('a', 10));
		parser.appendChild(parent, text('d', 40), text('b', 20));
		expect(uuids(parent)).toStrictEqual(['a', 'b', 'c', 'd']);
	});

	test('orders the children at one offset by their end, and those of one range as they came', () => {
		const parser = new TestParser();
		const parent = element('p');
		parser.appendChild(parent, text('long', 10, 'aaa'));
		parser.appendChild(parent, text('first', 10));
		parser.appendChild(parent, text('second', 10));
		expect(uuids(parent)).toStrictEqual(['first', 'second', 'long']);
	});

	test('sets the parent of the children', () => {
		const parser = new TestParser();
		const parent = element('p');
		const child = text('a', 10);
		parser.appendChild(parent, child);
		expect(child.parentNode).toBe(parent);
		expect(child.parentNodeUuid).toBe('p');
	});

	test('puts a child of a uuid that the parent has in the place of the one it has', () => {
		const parser = new TestParser();
		const parent = element('p');
		const replacement = text('b', 20, 'replaced');
		parser.appendChild(parent, text('a', 10), text('b', 20), text('c', 30));
		parser.appendChild(parent, replacement, text('d', 40));
		expect(uuids(parent)).toStrictEqual(['a', 'b', 'c', 'd']);
		expect(parent.childNodes[1]).toBe(replacement);
	});

	test('orders the children by where they are now when one was moved', () => {
		const parser = new TestParser();
		const parent = element('p');
		const moved = text('a', 10);
		parser.appendChild(parent, moved, text('b', 20));
		parser.updateLocation(moved, { offset: 25 });
		parser.appendChild(parent, text('c', 30));
		expect(uuids(parent)).toStrictEqual(['b', 'a', 'c']);
	});

	test('orders the children by where they end now when the raw of one was changed', () => {
		const parser = new TestParser();
		const parent = element('p');
		const changed = text('a', 10);
		parser.appendChild(parent, changed, text('b', 10, 'aa'));
		parser.updateRaw(changed, 'aaa');
		parser.appendChild(parent, text('c', 30));
		expect(uuids(parent)).toStrictEqual(['b', 'a', 'c']);
	});

	test('takes the children that something else gave to the parent', () => {
		const parser = new TestParser();
		const parent = element('p');
		parser.appendChild(parent, text('a', 10));
		Object.assign(parent, { childNodes: [text('x', 15), text('b', 20)] });
		parser.appendChild(parent, text('b', 20), text('c', 30));
		expect(uuids(parent)).toStrictEqual(['x', 'b', 'c']);
	});

	test('does not give the children to a copy of the parent', () => {
		const parser = new TestParser();
		const parent = element('p');
		const copyWithoutChildren = { ...parent };
		parser.appendChild(parent, text('a', 10));
		const copy = { ...parent };
		parser.appendChild(copy, text('b', 20));
		expect(uuids(copyWithoutChildren)).toStrictEqual([]);
		expect(uuids(parent)).toStrictEqual(['a']);
		expect(uuids(copy)).toStrictEqual(['a', 'b']);
	});

	test('does not change a list that something else holds, neither the one before nor the one it gave', () => {
		const parser = new TestParser();
		const parent = element('p');
		const lists = [parent.childNodes];
		for (const child of [text('a', 10), text('b', 20), text('c', 30)]) {
			parser.appendChild(parent, child);
			lists.push(parent.childNodes);
		}
		expect(lists.map(list => list.map(child => child.uuid))).toStrictEqual([
			[],
			['a'],
			['a', 'b'],
			['a', 'b', 'c'],
		]);
	});

	test('orders the children by where they are now when one was changed without the parser', () => {
		const parser = new TestParser();
		const parent = element('p');
		const changed = text('a', 10);
		parser.appendChild(parent, changed, text('b', 20));
		Object.assign(changed, { offset: 25 });
		parser.appendChild(parent, text('c', 30));
		expect(uuids(parent)).toStrictEqual(['b', 'a', 'c']);
	});
});

describe('Parser#replaceChild', () => {
	test('puts the nodes in the place of the child, where the ones appended afterwards find them', () => {
		const parser = new TestParser();
		const parent = element('p');
		const [a, b, c] = [text('a', 10), text('b', 20, 'bb'), text('c', 30)];
		parser.appendChild(parent, a, b, c);
		parser.replaceChild(parent, b, text('b1', 20), text('b2', 21));
		expect(uuids(parent)).toStrictEqual(['a', 'b1', 'b2', 'c']);
		parser.appendChild(parent, text('d', 40), text('between', 25));
		expect(uuids(parent)).toStrictEqual(['a', 'b1', 'b2', 'between', 'c', 'd']);
	});

	test('does nothing when the parent does not have the child', () => {
		const parser = new TestParser();
		const parent = element('p');
		parser.appendChild(parent, text('a', 10));
		parser.replaceChild(parent, text('x', 10), text('y', 10));
		expect(uuids(parent)).toStrictEqual(['a']);
	});
});

describe('Parser#visitElement', () => {
	const tokenOf = (parser: TestParser, raw: string, offset: number, parentNode: MLASTElement) => ({
		...parser.createToken(raw, offset, 1, offset + 1),
		depth: 1,
		parentNode,
	});

	test('adds the tags to the parent, and not to the list that something else holds', () => {
		const parser = new TestParser();
		const parent = element('p');
		parser.appendChild(parent, text('a', 10));
		const copy = { ...parent };
		parser.visitElement({ ...tokenOf(parser, '<b>', 20, parent), nodeName: 'b' }, [], {
			createEndTagToken: () => tokenOf(parser, '</b>', 23, parent),
		});
		expect(parent.childNodes.map(child => child.raw)).toStrictEqual(['a', '<b>', '</b>']);
		expect(copy.childNodes.map(child => child.raw)).toStrictEqual(['a']);
	});

	test('adds the tags through an appendChild that a subclass overrides', () => {
		const appended: string[] = [];
		class OverridingParser extends TestParser {
			appendChild(...[parentNode, ...childNodes]: Parameters<TestParser['appendChild']>) {
				appended.push(...childNodes.map(child => child.raw));
				super.appendChild(parentNode, ...childNodes);
			}
		}
		const parser = new OverridingParser();
		const parent = element('p');
		parser.visitElement({ ...tokenOf(parser, '<b>', 20, parent), nodeName: 'b' }, [], {
			createEndTagToken: () => tokenOf(parser, '</b>', 23, parent),
		});
		expect(appended).toStrictEqual(['<b>', '</b>']);
		expect(parent.childNodes.map(child => child.raw)).toStrictEqual(['<b>', '</b>']);
	});
});

describe('ChildList#append', () => {
	test('reads the children a number of times that does not grow with the square of their number', () => {
		const readsOf = (count: number) => {
			let reads = 0;
			const childList = new ChildList();
			const parent = element('p');
			for (let i = 0; i < count; i++) {
				const child = text(`${i}`, i);
				for (const key of ['uuid', 'offset', 'raw'] as const) {
					const value = child[key];
					Object.defineProperty(child, key, {
						enumerable: true,
						get() {
							reads++;
							return value;
						},
					});
				}
				childList.append(parent, [child]);
			}
			expect(parent.childNodes).toHaveLength(count);
			return reads;
		};
		// Twice the children: about 2 times the reads, and 4 times when each one is compared with all of them
		expect(readsOf(400) / readsOf(200)).toBeLessThan(2.5);
	});
});

describe('Parser#visitChildren', () => {
	test('a copy of the element that is made afterwards does not get the children that the element gets later', () => {
		class ChildParser extends Parser<string> {
			nodeize(originNode: string, parentNode: MLASTElement | null, depth: number) {
				return this.visitText({ ...this.createToken(originNode, 10, 1, 1), depth, parentNode });
			}
		}
		const parser = new ChildParser();
		const parent = element('p');
		parser.appendChild(parent, text('before', 1));
		parser.visitChildren(['a'], parent);
		const copy = { ...parent };
		parser.appendChild(parent, text('after', 20));
		expect(copy.childNodes.map(child => child.offset)).toStrictEqual([1, 10]);
		expect(parent.childNodes.map(child => child.offset)).toStrictEqual([1, 10, 20]);
	});
});

describe('Parser#walk', () => {
	test('visits the children that the walker gives to the node, not those that it gives to a list being walked', () => {
		const parser = new TestParser();
		const parent = element('p');
		const child = element('a', 10);
		parser.appendChild(parent, child);
		const visited: string[] = [];
		parser.walk<MLASTNodeTreeItem>([parent], node => {
			visited.push(node.uuid);
			if (node === child) {
				parser.appendChild(child, text('in-child', 11));
				(parent.childNodes as MLASTChildNode[]).push(text('in-parent', 20));
			}
		});
		expect(visited).toStrictEqual(['p', 'a', 'in-child']);
		expect(uuids(parent)).toStrictEqual(['a', 'in-parent']);
	});
});
