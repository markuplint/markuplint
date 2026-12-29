/**
 * Makes the MLAST of what the Rust parser gives for a source.
 *
 * The parser has read the source, and nothing of it is read again here: the nodes come as numbers, in the form that
 * `crates/markuplint-js-bindings/src/wire.rs` describes, and what a node has of the source is cut out by its offsets.
 *
 * @module
 */
import type {
	ElementType,
	MLASTAttr,
	MLASTChildNode,
	MLASTElement,
	MLASTElementCloseTag,
	MLASTHTMLAttr,
	MLASTPreprocessorSpecificBlock,
	MLASTTextPiece,
	MLASTToken,
	NamespaceURI,
} from '@markuplint/ml-ast';
import type { JsxNodes } from '@markuplint/js-native';
import type { Token } from '@markuplint/parser-utils';

import { NativeCodeError } from '@markuplint/js-native';
import { createUnknownElement, ParserError, PositionFinder } from '@markuplint/parser-utils';

/**
 * How many levels of nodes a source can have. An element with a text in it has two.
 *
 * What reads the tree after the parser (`@markuplint/ml-core` and the rules) calls itself for each level. If the stack of
 * JavaScript runs out there, the whole run ends and no other file gets a result, as a `RangeError` is taken for a bug of
 * markuplint (`isFatalError`). So a tree that is too deep has to be the error of its own file, here. The native code reads
 * any depth, whereas a parser that is written in JavaScript needs no such number: its own stack runs out first.
 *
 * `deep-nesting.spec.ts` of `markuplint` runs the rules on a tree as deep as this.
 */
export const MAX_LEVELS = 700;

/** What each number for the type of an element is. */
export const ELEMENT_TYPES = ['html', 'web-component', 'authored'] as const satisfies readonly ElementType[];

const NAMESPACES = [
	'http://www.w3.org/1999/xhtml',
	'http://www.w3.org/2000/svg',
	'http://www.w3.org/1998/Math/MathML',
] as const satisfies readonly NamespaceURI[];

/** The kinds of nodes. */
const START_TAG = 0;
const END_TAG = 1;
const TEXT = 2;
const COMMENT = 3;
const EXPRESSION = 4;
/** `{...a}` between the tags of an element. */
const SPREAD_CHILD = 5;
/** What stands around an element that is given to code. */
const UNKNOWN = 6;
/** What is rendered in another place of the document. */
const ELSEWHERE = 7;
/** The part of an expression that gives elements which are written in another place. */
const VALUE = 8;

const SPREAD_ATTRIBUTE = 0;
const NO_VALUE = 1;
const QUOTED = 2;
const IN_BRACES = 3;

/** The kinds of pieces of the text that an expression renders. */
const NOT_TOLD = 0;
const AS_IN_THE_SOURCE = 1;

/** What each number for which of its child nodes an expression renders is. */
const RENDERS_CHILD_NODES = [
	undefined,
	'always',
	'together',
	'one',
] as const satisfies readonly MLASTPreprocessorSpecificBlock['rendersChildNodes'][];

const BLOCK_NAMES = {
	[EXPRESSION]: '#ps:JSXExpressionContainer',
	[SPREAD_CHILD]: '#ps:JSXSpreadChild',
	[ELSEWHERE]: '#ps:JSXPortal',
	[VALUE]: '#ps:JSXValue',
} as const;

type Writable<T> = { -readonly [Key in keyof T]: T[Key] };

/**
 * Makes the nodes of a source.
 *
 * @param nodes - What the parser gave
 * @param source - The source that it was given
 * @param depth - The depth of the nodes that have no parent
 * @param createToken - Makes a token with its UUID (`Parser#createToken`)
 * @returns The nodes in the order of the code
 * @throws {ParserError} When there are more levels than {@link MAX_LEVELS}
 */
export function toNodeList(
	{ numbers, text }: JsxNodes,
	source: string,
	depth: number,
	createToken: (token: Token) => MLASTToken,
): MLASTChildNode[] {
	const positions = new PositionFinder(source);
	let next = 0;
	const read = () => numbers[next++]!;
	const readString = () => text.slice(read(), read());

	/**
	 * The source of the start tags: a comment in one is white space there, as wide and with its line breaks, so that no
	 * `raw` of a tag or of an attribute has a comment in it.
	 */
	let tags = source;
	const comments = read();
	if (comments > 0) {
		const pieces: string[] = [];
		let end = 0;
		for (let index = 0; index < comments; index++) {
			const start = read();
			pieces.push(source.slice(end, start));
			end = read();
			pieces.push(source.slice(start, end).replaceAll(/[^\n]/g, ' '));
		}
		pieces.push(source.slice(end));
		tags = pieces.join('');
	}

	const token = (code: string, start: number, end: number) =>
		createToken({ raw: code.slice(start, end), offset: start, ...positions.at(start) });

	const readAttribute = (): MLASTAttr => {
		const kind = read();
		const start = read();
		const end = read();
		const whole = token(tags, start, end);
		if (kind === SPREAD_ATTRIBUTE) {
			return { ...whole, type: 'spread', nodeName: '#spread' };
		}
		const nameStart = read();
		const nameEnd = read();
		let spacesStart = start;
		while (isSpace(tags.charAt(spacesStart - 1))) {
			spacesStart--;
		}
		const name = token(tags, nameStart, nameEnd);
		// `a : b` is `a:b`
		const nodeName = name.raw.replaceAll(/\s/g, '');
		// Without a value, the tokens of the equal sign, the quotes and the value are empty ones right after the name
		let equal = nameEnd;
		let equalEnd = nameEnd;
		let valueStart = nameEnd;
		let valueEnd = nameEnd;
		if (kind !== NO_VALUE) {
			valueStart = read();
			valueEnd = read();
			equal = tags.indexOf('=', nameEnd);
			equalEnd = equal + 1;
		}
		const quote = kind === QUOTED || kind === IN_BRACES ? 1 : 0;
		const attribute: Writable<MLASTHTMLAttr> = {
			...whole,
			type: 'attr',
			nodeName,
			spacesBeforeName: token(tags, spacesStart, nameStart),
			name,
			spacesBeforeEqual: token(tags, nameEnd, equal),
			equal: token(tags, equal, equalEnd),
			spacesAfterEqual: token(tags, equalEnd, valueStart),
			startQuote: token(tags, valueStart, valueStart + quote),
			value: token(tags, valueStart + quote, valueEnd - quote),
			endQuote: token(tags, valueEnd - quote, valueEnd),
			isDuplicatable: false,
		};
		if (nodeName !== name.raw) {
			attribute.potentialName = nodeName;
			attribute.isValueOfPotentialName = true;
		}
		// `a=<b/>` is `a={<b/>}`
		if (kind !== NO_VALUE && kind !== QUOTED) {
			attribute.isDynamicValue = true;
		}
		return attribute;
	};

	/** The offsets of a piece are those in the block. */
	const readTextPiece = (blockStart: number): MLASTTextPiece | null => {
		const kind = read();
		if (kind === NOT_TOLD) {
			return null;
		}
		const start = read();
		const end = read();
		return {
			text: kind === AS_IN_THE_SOURCE ? source.slice(start, end) : readString(),
			start: start - blockStart,
			end: end - blockStart,
		};
	};

	/** What is known of the code of an expression without running it. */
	const readExpression = (blockStart: number) => {
		const isEach = read() === 1;
		const rendersUnknownElement = read() === 1;
		const rendersChildNodes = RENDERS_CHILD_NODES[read()];
		const isTextTold = read() === 1;
		return {
			isEach,
			rendersUnknownElement,
			...(rendersChildNodes ? { rendersChildNodes } : {}),
			...(isTextTold ? { renderedText: Array.from({ length: read() }, () => readTextPiece(blockStart)) } : {}),
		};
	};

	const nodeList: MLASTChildNode[] = [];
	const add = (node: MLASTChildNode, parent: MLASTElement | MLASTPreprocessorSpecificBlock | undefined) => {
		nodeList.push(node);
		(parent?.childNodes as MLASTChildNode[] | undefined)?.push(node);
	};
	/** The nodes that come before the one that they are in: an element that is rendered where a variable is. */
	const early: { readonly node: number; readonly parent: number }[] = [];
	while (next < numbers.length) {
		const kind = read();
		const start = read();
		const end = read();
		const parentIndex = read() - 1;
		const parent = nodeList[parentIndex] as MLASTElement | MLASTPreprocessorSpecificBlock | undefined;
		if (parentIndex >= nodeList.length) {
			early.push({ node: nodeList.length, parent: parentIndex });
		}
		const common = { depth: depth + read(), parentNodeUuid: parent?.uuid ?? null };
		if (common.depth >= MAX_LEVELS) {
			throw new ParserError(
				`The code is nested too deeply: markuplint reads ${MAX_LEVELS} levels`,
				positions.at(start),
			);
		}
		switch (kind) {
			case END_TAG: {
				const startTag = nodeList[read() - 1] as Writable<MLASTElement>;
				const node: MLASTElementCloseTag = {
					...token(source, start, end),
					...common,
					type: 'endtag',
					nodeName: startTag.nodeName,
					pairNodeUuid: startTag.uuid,
					tagOpenChar: '</',
					tagCloseChar: '>',
				};
				startTag.pairNodeUuid = node.uuid;
				add(node, parent);
				break;
			}
			case TEXT: {
				const whole = token(source, start, end);
				let data = '';
				let dataEnd = start;
				for (let references = read(); references > 0; references--) {
					data += source.slice(dataEnd, read());
					dataEnd = read();
					data += String.fromCodePoint(read());
				}
				data += source.slice(dataEnd, end);
				add({ ...whole, ...common, type: 'text', nodeName: '#text', data }, parent);
				break;
			}
			case COMMENT: {
				add(
					{ ...token(source, start, end), ...common, type: 'comment', nodeName: '#comment', isBogus: false },
					parent,
				);
				break;
			}
			case START_TAG: {
				const nodeName = readString() || '#jsx-fragment';
				const elementType = ELEMENT_TYPES[read()]!;
				const namespace = NAMESPACES[read()]!;
				const fragment = read();
				const isFragment = read() === 1;
				const isClosed = read() !== 0;
				const rendered = read();
				const renderedRawText = rendered === 2 ? readString() : rendered === 1 ? null : undefined;
				const attributes = Array.from({ length: read() }, readAttribute);
				const whole = token(tags, start, end);
				add(
					{
						...whole,
						...common,
						type: 'starttag',
						nodeName,
						elementType,
						namespace,
						...(fragment === 0 || isFragment
							? {}
							: { fragmentNamespace: fragment === 1 ? null : NAMESPACES[fragment - 2]! }),
						attributes,
						childNodes: [],
						blockBehavior: null,
						// The end tag sets it
						pairNodeUuid: null,
						tagOpenChar: '<',
						// White space can be in it: `<a / >`
						tagCloseChar: isClosed ? '>' : whole.raw.slice(whole.raw.lastIndexOf('/')),
						isGhost: false,
						isFragment,
						...(renderedRawText === undefined ? {} : { renderedRawText }),
					},
					parent,
				);
				break;
			}
			case UNKNOWN: {
				add(
					createUnknownElement(token(source, start, end), { ...common, namespace: NAMESPACES[read()]! }),
					parent,
				);
				break;
			}
			case EXPRESSION:
			case ELSEWHERE:
			case VALUE:
			case SPREAD_CHILD: {
				const whole = token(source, start, end);
				const { isEach, ...rendered } =
					kind === SPREAD_CHILD ? { isEach: false, rendersUnknownElement: true } : readExpression(start);
				add(
					{
						...whole,
						...common,
						type: 'psblock',
						nodeName: BLOCK_NAMES[kind],
						blockBehavior: isEach ? { type: 'each', expression: whole.raw } : null,
						childNodes: [],
						isBogus: false,
						isFragment: true,
						...(kind === ELSEWHERE
							? { ...rendered, rendersElsewhere: true, rendersUnknownElement: false, renderedText: [] }
							: rendered),
					},
					parent,
				);
				break;
			}
			default: {
				throw new NativeCodeError(
					`The native code gave a node of the kind ${kind}: it is of another release than @markuplint/jsx-parser`,
				);
			}
		}
	}
	for (const { node, parent } of early) {
		const child = nodeList[node] as Writable<MLASTChildNode>;
		const { uuid, childNodes } = nodeList[parent] as MLASTElement | MLASTPreprocessorSpecificBlock;
		child.parentNodeUuid = uuid;
		(childNodes as MLASTChildNode[]).push(child as MLASTChildNode);
	}
	for (const { parent } of early) {
		const { childNodes } = nodeList[parent] as MLASTElement | MLASTPreprocessorSpecificBlock;
		(childNodes as MLASTChildNode[]).sort((a, b) => a.offset - b.offset);
	}
	return nodeList;
}

function isSpace(char: string) {
	return /^\s$/.test(char);
}
