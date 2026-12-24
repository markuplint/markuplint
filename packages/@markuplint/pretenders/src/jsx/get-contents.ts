import type { Root } from './collect-roots.js';
import type { PropResolver, PropsBindings } from './resolve-prop.js';
import type { ElementContent } from '../contents.js';
import type { PretenderContent } from '@markuplint/ml-config';
import type {
	ArrowFunction,
	CallExpression,
	Expression,
	FunctionExpression,
	JsxChild,
	JsxElement,
	JsxOpeningElement,
	JsxSelfClosingElement,
	Node,
	ObjectLiteralElementLike,
	SourceFile,
	TemplateExpression,
} from 'typescript';

import { isVoidElement } from '@markuplint/ml-spec';
import { decodeEntities, readText } from '@markuplint/shared';
import ts from 'typescript';

import { holdsSlot, intersect, isHolder, isIntrinsicName, joinTexts, mergeBranches, toOptional } from '../contents.js';

import { collectReturnExpressions, skipWrappers } from './collect-roots.js';
import { getAttributes, toPretenderAttrs } from './get-attributes.js';

const {
	forEachChild,
	isArrayLiteralExpression,
	isArrowFunction,
	isBinaryExpression,
	isBlock,
	isCallExpression,
	isConditionalExpression,
	isFunctionExpression,
	isIdentifier,
	isJsxElement,
	isJsxExpression,
	isJsxFragment,
	isJsxSelfClosingElement,
	isJsxSpreadAttribute,
	isJsxText,
	isNoSubstitutionTemplateLiteral,
	isNumericLiteral,
	isObjectLiteralExpression,
	isOmittedExpression,
	isReturnStatement,
	isSpreadAssignment,
	isStringLiteral,
	isTemplateExpression,
	SyntaxKind,
} = ts;

/**
 * What the contents of a component are read with: the source that it is in, and how it names what is given to it.
 */
export type ContentReader = {
	readonly sourceFile: SourceFile;
	/** Whether a tag renders nothing of its own (`<React.Fragment>`, and the `asFragment` providers) */
	readonly isFragmentTag: (tag: string) => boolean;
	/** For the attributes of the elements (see `getAttributes`) */
	readonly resolveProp: PropResolver;
	readonly bindings: PropsBindings;
	/**
	 * The names that stand for markup in the code, with what it renders, for a language whose markup in an expression
	 * TypeScript does not parse (Astro)
	 */
	readonly placeholders?: ReadonlyMap<string, readonly PretenderContent[]>;
};

const UNKNOWN: PretenderContent = { dynamic: true };
const SLOT: PretenderContent = { slot: true };

/**
 * Reads what the root of a component holds, as `contents` of a pretender has it: a tree of what the component renders by
 * itself, with the position of the children given to it (`{ slot: true }`).
 *
 * - A text is as React renders it: with the characters of the references, and without the white space that JSX removes.
 * - A native element has its attributes and what it holds, but for a void element, and for one that takes a source of
 *   HTML, whose content is not known.
 * - A component is unknown content, but for one that holds the given children: it stays as its name with what is handed
 *   to it, as they are in it wherever it renders them.
 * - What only some of the renders have is not known, but for an element that holds the given children
 *   (`mergeBranches`).
 * - Any other code is unknown content, or the position of the given children when it refers to them.
 *
 * `@markuplint/jsx-parser` answers a part of it for one file that is linted, of the syntax tree of ESTree and with a
 * position for each character (`src/rendered-text.ts`, `src/unknown-element.ts`). What React renders is the same for
 * both, so a change of what counts as rendered here is one there.
 *
 * @param root - What the component returns
 * @param reader - What the names in the code stand for
 * @returns The contents, in the order that they are rendered in
 */
export function readRootContents(root: Root, reader: ContentReader): readonly PretenderContent[] {
	return root.type === 'fragment'
		? readChildren(root.children, reader)
		: (readElementContents(root.element, reader) ?? []);
}

/**
 * What an element holds, or `undefined` for a void element: the children written in it, and without any, those that its
 * attributes give it.
 */
function readElementContents(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	opening: JsxOpeningElement | JsxSelfClosingElement,
	reader: ContentReader,
): readonly PretenderContent[] | undefined {
	if (isVoidElement({ localName: opening.tagName.getText(reader.sourceFile) })) {
		return undefined;
	}
	const children = isJsxSelfClosingElement(opening) ? [] : (opening.parent as JsxElement).children;
	const isGiven = children.some(child =>
		isJsxText(child) ? toText(child.text) !== '' : !isJsxExpression(child) || !!child.expression,
	);
	return isGiven ? readChildren(children, reader) : joinTexts(readChildrenOfAttributes(opening, reader));
}

/**
 * The children that the attributes of an element give it. The last one that has `children` does, and whether an object
 * that is spread has some is told only for the props of the component, and then only where the component is used: what
 * is before it may be what is rendered.
 */
function readChildrenOfAttributes(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	opening: JsxOpeningElement | JsxSelfClosingElement,
	reader: ContentReader,
): readonly PretenderContent[] {
	const alternatives: (readonly PretenderContent[])[] = [];
	for (const attr of opening.attributes.properties.toReversed()) {
		if (isJsxSpreadAttribute(attr)) {
			const hasChildren = mayHaveChildren(attr.expression, reader);
			if (hasChildren !== false) {
				alternatives.push([hasChildren ? SLOT : UNKNOWN]);
			}
			continue;
		}
		const name = attr.name.getText(reader.sourceFile);
		if (name === 'dangerouslySetInnerHTML') {
			return [UNKNOWN];
		}
		if (name === 'children') {
			const { initializer } = attr;
			alternatives.push(
				initializer && isStringLiteral(initializer)
					? // Its character references are decoded, as those of any attribute, and its white space is kept
						[{ text: decodeEntities(initializer.text) }]
					: readNode(initializer, reader),
			);
			break;
		}
	}
	return mergeBranches(alternatives);
}

/**
 * Whether an object that is spread among the attributes has the children given to the component.
 *
 * @returns `undefined` when it may have some, which are not known to be those
 */
function mayHaveChildren(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	expression: Expression,
	reader: ContentReader,
): boolean | undefined {
	const target = skipWrappers(expression);
	const passed = reader.bindings.getPassedProps(target);
	if (passed) {
		return passed.hasChildren;
	}
	if (isRenderedAsNothing(target)) {
		return false;
	}
	if (isConditionalExpression(target)) {
		return some([target.whenTrue, target.whenFalse], branch => mayHaveChildren(branch, reader));
	}
	if (isBinaryExpression(target)) {
		switch (target.operatorToken.kind) {
			// What is before `&&` is the result only when it is falsy
			case SyntaxKind.AmpersandAmpersandToken: {
				return mayHaveChildren(target.right, reader);
			}
			case SyntaxKind.BarBarToken:
			case SyntaxKind.QuestionQuestionToken: {
				return some([target.left, target.right], branch => mayHaveChildren(branch, reader));
			}
		}
	}
	if (isObjectLiteralExpression(target)) {
		return some<ObjectLiteralElementLike>(target.properties, property => {
			if (isSpreadAssignment(property)) {
				return mayHaveChildren(property.expression, reader);
			}
			const { name } = property;
			const isNamed = isIdentifier(name) || isStringLiteral(name) || isNumericLiteral(name);
			return isNamed && name.text !== 'children' ? false : undefined;
		});
	}
	return undefined;
}

/** `true` when the answer is so for one of the items, and `false` only when it is so for all of them. */
function some<T>(items: readonly T[], ask: (item: T) => boolean | undefined): boolean | undefined {
	const answers = new Set(items.map(item => ask(item)));
	return answers.has(true) ? true : answers.has(undefined) ? undefined : false;
}

function readChildren(children: readonly JsxChild[], reader: ContentReader): readonly PretenderContent[] {
	return joinTexts(children.flatMap(child => readNode(child, reader)));
}

/**
 * What a child of an element, or a value among its children, renders.
 *
 * @param node - The node of the code, or none (`{}`)
 * @param reader - What the names in the code stand for
 * @returns The contents, none for what React does not render (`null`, `false`)
 */
export function readNode(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: Node | undefined,
	reader: ContentReader,
): readonly PretenderContent[] {
	if (!node) {
		return [];
	}
	const target = skipWrappers(node as Expression) as Node;

	if (isJsxExpression(target)) {
		return readNode(target.expression, reader);
	}
	if (isJsxText(target)) {
		return joinTexts([{ text: toText(target.text) }]);
	}
	if (isJsxFragment(target)) {
		return readChildren(target.children, reader);
	}
	if (isJsxElement(target) || isJsxSelfClosingElement(target)) {
		return readElement(isJsxElement(target) ? target.openingElement : target, reader);
	}
	if (isStringLiteral(target) || isNoSubstitutionTemplateLiteral(target) || isNumericLiteral(target)) {
		return joinTexts([{ text: target.text }]);
	}
	if (isRenderedAsNothing(target)) {
		return [];
	}
	if (isTemplateExpression(target)) {
		return readTemplate(target, reader);
	}
	if (isArrayLiteralExpression(target)) {
		return joinTexts(target.elements.flatMap(element => readNode(element, reader)));
	}
	if (isConditionalExpression(target)) {
		return mergeBranches([readNode(target.whenTrue, reader), readNode(target.whenFalse, reader)]);
	}
	if (isBinaryExpression(target)) {
		switch (target.operatorToken.kind) {
			// What is before `&&` is rendered only when it is falsy
			case SyntaxKind.AmpersandAmpersandToken: {
				return mergeBranches([readNode(target.right, reader), []]);
			}
			case SyntaxKind.BarBarToken:
			case SyntaxKind.QuestionQuestionToken: {
				return mergeBranches([readNode(target.left, reader), readNode(target.right, reader)]);
			}
			case SyntaxKind.CommaToken: {
				return readNode(target.right, reader);
			}
			case SyntaxKind.PlusToken: {
				if (isString(target)) {
					return joinTexts([...readInString(target.left, reader), ...readInString(target.right, reader)]);
				}
				break;
			}
		}
	}
	if (isCallExpression(target)) {
		return readCall(target, reader);
	}
	const placed = getPlaced(target, reader);
	if (placed) {
		return placed;
	}
	const { children } = reader.bindings;
	const initializer = isIdentifier(target) ? children.get(target.text) : undefined;
	if (isIdentifier(target) && initializer) {
		// The default does not refer to the name that it is the default of
		const bindings = { ...reader.bindings, children: new Map([...children, [target.text, undefined]]) };
		return mergeBranches([[SLOT], readNode(initializer, { ...reader, bindings })]);
	}
	return readCode(target, reader);
}

/** A text as JSX has it: without the white space that has a line break in it, and with the references decoded. */
function toText(raw: string): string {
	return readText(raw, 'jsx')
		.map(({ text }) => text)
		.join('');
}

/** Whether React renders nothing for a value: `null`, `undefined`, a boolean, or a hole of an array. */
function isRenderedAsNothing(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: Node,
): boolean {
	return (
		node.kind === SyntaxKind.NullKeyword ||
		node.kind === SyntaxKind.TrueKeyword ||
		node.kind === SyntaxKind.FalseKeyword ||
		isOmittedExpression(node) ||
		(isIdentifier(node) && node.text === 'undefined')
	);
}

/** Whether an expression is known to give a string, so that `+` puts it together with the other side. */
function isString(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	expression: Expression,
): boolean {
	const target = skipWrappers(expression);
	return (
		isStringLiteral(target) ||
		isNoSubstitutionTemplateLiteral(target) ||
		isTemplateExpression(target) ||
		(isBinaryExpression(target) &&
			target.operatorToken.kind === SyntaxKind.PlusToken &&
			(isString(target.right) || isString(target.left)))
	);
}

function readTemplate(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	template: TemplateExpression,
	reader: ContentReader,
): readonly PretenderContent[] {
	return joinTexts([
		{ text: template.head.text },
		...template.templateSpans.flatMap(({ expression, literal }) => [
			...readInString(expression, reader),
			{ text: literal.text },
		]),
	]);
}

/** What a value is in a string that code makes of it, where `null` is the word `null`. */
function readInString(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	expression: Expression,
	reader: ContentReader,
): readonly PretenderContent[] {
	return isRenderedAsNothing(skipWrappers(expression)) ? [UNKNOWN] : readNode(expression, reader);
}

function readElement(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	opening: JsxOpeningElement | JsxSelfClosingElement,
	reader: ContentReader,
): readonly PretenderContent[] {
	const element = opening.tagName.getText(reader.sourceFile);
	const contents = readElementContents(opening, reader);
	if (reader.isFragmentTag(element)) {
		return contents ?? [];
	}
	if (!isIntrinsicName(element)) {
		return contents && holdsSlot(contents) ? [{ element, contents: [UNKNOWN, ...contents] }] : [UNKNOWN];
	}
	return [{ element, ...readAttributes(opening, reader), ...(contents ? { contents } : {}) }];
}

/**
 * The attributes of an element that a component renders by itself. It has those of the usage site when the component
 * spreads its props on it, and some that are not told when the component spreads another object.
 */
function readAttributes(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	opening: JsxOpeningElement | JsxSelfClosingElement,
	reader: ContentReader,
): Partial<ElementContent> {
	const attrs = toPretenderAttrs(getAttributes(opening, reader.sourceFile, reader.resolveProp));
	const spreads = opening.attributes.properties.filter(attr => isJsxSpreadAttribute(attr));
	const passed = spreads.flatMap(({ expression }) => reader.bindings.getPassedProps(expression) ?? []);
	const omitted = intersect(passed.map(props => props.omitted));
	return {
		...(attrs.length > 0 ? { attrs } : {}),
		...(passed.length > 0 ? { inheritAttrs: true } : {}),
		...(omitted.length > 0 ? { omitInheritedAttrs: omitted } : {}),
		...(passed.length < spreads.length ? { dynamicAttrs: true } : {}),
	};
}

/**
 * What a call renders.
 *
 * - A function that is called where it is written gives what it returns.
 * - What a function given to the call returns is what is rendered of it, any number of times
 *   (`xs.map(x => <li>{children}</li>)`). Its first parameter is one of the given children when the call is about them
 *   (`Children.map(children, child => <li>{child}</li>)`).
 */
function readCall(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	call: CallExpression,
	reader: ContentReader,
): readonly PretenderContent[] {
	const callee = skipWrappers(call.expression);
	if (isFunction(callee)) {
		return readResult(callee, reader);
	}
	const values = call.arguments.map(argument => skipWrappers(argument));
	const functions = values.filter(value => isFunction(value));
	if (functions.length === 0) {
		return readCode(call, reader);
	}

	const isAboutChildren = [callee, ...values].some(value => !isFunction(value) && refersToChildren(value, reader));
	for (const fn of functions) {
		const [parameter] = fn.parameters;
		const { bindings } = reader;
		const result = readResult(fn, {
			...reader,
			bindings:
				isAboutChildren && parameter && isIdentifier(parameter.name)
					? { ...bindings, children: new Map([...bindings.children, [parameter.name.text, undefined]]) }
					: bindings,
		});
		if (holdsSlot(result)) {
			return result.map(entry => toOptional(entry));
		}
	}
	// A function that makes no element is about which of them are rendered (`children.filter(child => child.key)`)
	return isAboutChildren && !functions.some(fn => makesElement(fn, reader)) ? [SLOT] : [UNKNOWN];
}

function isFunction(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: Node,
): node is ArrowFunction | FunctionExpression {
	return isArrowFunction(node) || isFunctionExpression(node);
}

function readResult(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	fn: ArrowFunction | FunctionExpression,
	reader: ContentReader,
): readonly PretenderContent[] {
	const returned = collectReturnExpressions(fn).map(expression => readNode(expression, reader));
	const last = isBlock(fn.body) ? fn.body.statements.at(-1) : undefined;
	const mayReturnNothing = isBlock(fn.body) && !(last && isReturnStatement(last) && last.expression);
	return mergeBranches(mayReturnNothing ? [...returned, []] : returned);
}

/**
 * What code that is not read any further renders: something that is not known, with the elements in it that hold the
 * given children, or those children when it only refers to them.
 */
function readCode(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	code: Node,
	reader: ContentReader,
): readonly PretenderContent[] {
	const holders: PretenderContent[] = [];
	const walk = (
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		node: Node,
	) => {
		if (isElement(node, reader)) {
			holders.push(...readNode(node, reader).filter(entry => isHolder(entry)));
			return;
		}
		forEachChild(node, walk);
	};
	walk(code);
	const slot = refersToChildren(code, reader) ? [SLOT] : [];
	return holders.length === 0 && slot.length > 0
		? slot
		: [UNKNOWN, ...holders.map(entry => toOptional(entry)), ...slot];
}

/**
 * Whether code refers to the children given to the component, by a name of theirs, or by the property `children` of any
 * object (`props.children`). The elements in the code are not looked into.
 */
function refersToChildren(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: Node,
	reader: ContentReader,
): boolean {
	if (isIdentifier(node)) {
		return reader.bindings.children.has(node.text);
	}
	return (
		!isElement(node, reader) && (forEachChild(node, child => refersToChildren(child, reader) || undefined) ?? false)
	);
}

function makesElement(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: Node,
	reader: ContentReader,
): boolean {
	return isElement(node, reader) || (forEachChild(node, child => makesElement(child, reader) || undefined) ?? false);
}

function isElement(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: Node,
	reader: ContentReader,
): boolean {
	return (
		isJsxElement(node) ||
		isJsxSelfClosingElement(node) ||
		isJsxFragment(node) ||
		getPlaced(node, reader) !== undefined
	);
}

function getPlaced(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	node: Node,
	{ placeholders }: ContentReader,
): readonly PretenderContent[] | undefined {
	return isIdentifier(node) ? placeholders?.get(node.text) : undefined;
}
