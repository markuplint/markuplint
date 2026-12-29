import type { Framework, ScriptProps, TemplatePropResolver } from './analyze-script.js';
import type { ScannedIdentity } from '../compose-identity.js';
import type { ElementContent, NamedPlace, PassedContents } from '../contents.js';
import type { Draft } from '../draft.js';
import type { IntegrationPoints } from '@markuplint/ml-ast';
import type { PretenderContent } from '@markuplint/ml-config';
import type { TemplateElement, TemplateNode } from '@markuplint/parser-utils';

import { isVoidElement } from '@markuplint/ml-spec';

import { holdsSlot, intersect, isIntrinsicName, joinTexts, mergeBranches, toOptional } from '../contents.js';
import { createIdentity, mergeDrafts } from '../draft.js';
import { vueSetupNames } from '../import-resolver/index.js';

import { createTemplatePropResolver } from './analyze-script.js';
import { toPascalCase } from './derive-name.js';
import { findCalled, findDeclared, findRendered, readExpression, readInterpolation } from './read-code.js';
import { toAttrs } from './slot-info.js';

/**
 * What a template is read with: the language of it, and what its script says.
 */
type TemplateContext = {
	readonly framework: Framework;
	readonly props: ScriptProps;
	/** Whether the root of a render that has one gets the attributes of the usage site without a spread (Vue) */
	readonly fallsThrough: boolean;
	readonly integrationPoints: IntegrationPoints;
};

type Reader = Omit<TemplateContext, 'fallsThrough'> & {
	readonly resolveProp: TemplatePropResolver;
	/** The names that the template declares, by which the script is not referred to */
	readonly hidden: ReadonlySet<string>;
};

const UNKNOWN: PretenderContent = { dynamic: true };
const SLOT: PretenderContent = { slot: true };
const IDENTIFIER = /[$\p{ID_Continue}\u200C\u200D]+/gu;

/**
 * Describes the component that a template is of, as the JSX scanner describes one of JSX: by the element that is its
 * root in every render, with all that it holds, or by `#fragment` when it has more than one, or one that it renders any
 * number of times.
 *
 * A branch whose root is not known (a slot, a component that code names, nothing) does not decide which element the
 * component is, except as {@link mergeDrafts} says of a slot.
 *
 * @param roots - The roots of the template
 * @param context - The language, and what the script says
 * @returns The description, or `undefined` when the branches do not render the same element
 */
export function describeTemplate(
	roots: readonly TemplateNode[],
	{ fallsThrough, ...context }: TemplateContext,
): ScannedIdentity | undefined {
	const { framework, props, integrationPoints } = context;
	const reader = { ...context, resolveProp: createTemplatePropResolver(framework, props), hidden: new Set<string>() };
	const drafts = readRoots(roots, reader).map(draft =>
		fallsThrough && props.declared && draft.element !== '#fragment'
			? { ...draft, hasSpread: true, omitInheritedAttrs: toAttrNames(props.declared) }
			: draft,
	);
	const merged = mergeDrafts(drafts, () => readNodes(roots, reader));
	return merged && createIdentity(merged, integrationPoints);
}

function readRoots(roots: readonly TemplateNode[], reader: Reader): readonly Draft[] {
	const [root, ...others] = roots.filter(node => !isNothing(node));
	if (!root) {
		return [];
	}
	if (others.length > 0 || 'text' in root) {
		return [toFragment(readNodes(roots, reader))];
	}
	if ('element' in root) {
		return root.element === null ? [] : [toDraft(root, root.element, reader)];
	}
	if ('branches' in root) {
		return root.branches.flatMap(branch => readRoots(branch, reader));
	}
	if ('repeated' in root) {
		return [toFragment(readNodes(root.repeated, reader).map(toOptional))];
	}
	if ('scope' in root) {
		return readRoots(root.contents, hide(root.scope, reader));
	}
	if ('code' in root) {
		return findRendered(root.code).flatMap(([i, isRepeated]) => {
			const nodes = root.nodes[i] ?? [];
			const inCode = hide(findDeclared(root.code).join(' '), reader);
			return isRepeated ? [toFragment(readNodes(nodes, inCode).map(toOptional))] : readRoots(nodes, inCode);
		});
	}
	return [];
}

/** Whether a node is no root: the white space between two, and code that is a comment. */
function isNothing(node: TemplateNode): boolean {
	return 'text' in node
		? node.text.trim() === ''
		: 'code' in node && node.nodes.length === 0 && readExpression(node.code, []).length === 0;
}

function toFragment(contents: readonly PretenderContent[]): Draft {
	return { element: '#fragment', attrs: [], hasSpread: false, contents };
}

function toDraft(root: TemplateElement, element: string, reader: Reader): Draft {
	const { attrs = [], inheritAttrs = false, omitInheritedAttrs, dynamicAttrs } = readAttributes(root, reader);
	const draft = {
		element,
		...(root.isComponent && isDeclaredInFile(element, reader) ? { declaredAt: null } : {}),
		attrs,
		hasSpread: inheritAttrs,
		...(omitInheritedAttrs ? { omitInheritedAttrs } : {}),
		...(dynamicAttrs ? { dynamicAttrs } : {}),
	};
	if (!root.isComponent) {
		return { ...draft, contents: isVoidElement({ localName: element }) ? [] : readNodes(root.contents, reader) };
	}
	const { contents, passed } = readGiven(root, reader);
	return { ...draft, contents, ...(passed.size > 0 ? { passed } : {}) };
}

/**
 * Whether the name of a component is that of a variable of the file (`const Icon = icons[kind]`, a prop, a name that a
 * block of the template declares), and not of an import. A component of another file with the same name is not it.
 *
 * Vue looks for a variable of the script in each spelling of the tag, and for a prop only after that. It does not look at
 * what the template declares (`v-slot="{ Icon }"`).
 *
 * @see https://github.com/vuejs/core/blob/main/packages/compiler-core/src/transforms/transformElement.ts#resolveSetupReference
 */
function isDeclaredInFile(tag: string, { framework, props, hidden }: Reader): boolean {
	if (framework === 'vue') {
		const names = vueSetupNames(tag);
		const variable = names.find(name => props.others.has(name));
		return variable === undefined ? names.some(name => props.names.has(name)) : !props.imported.has(variable);
	}
	return hidden.has(tag) || props.names.has(tag) || (props.others.has(tag) && !props.imported.has(tag));
}

function readNodes(nodes: readonly TemplateNode[] = [], reader: Reader): readonly PretenderContent[] {
	return joinTexts(nodes.flatMap(node => readNode(node, reader)));
}

function readNode(node: TemplateNode, reader: Reader): readonly PretenderContent[] {
	if ('text' in node) {
		return [node];
	}
	if ('element' in node) {
		return readElement(node, reader);
	}
	if ('slot' in node) {
		return readSlot(node.slot, readNodes(node.fallback, reader));
	}
	if ('render' in node) {
		return mergeBranches(findCalled(node.render).map(names => readCalled(names, reader)));
	}
	if ('branches' in node) {
		return mergeBranches(node.branches.map(branch => readNodes(branch, reader)));
	}
	if ('repeated' in node) {
		return mergeBranches([readNodes(node.repeated, reader), []]);
	}
	if ('scope' in node) {
		return readNodes(node.contents, hide(node.scope, reader));
	}
	if ('code' in node) {
		const [first = ''] = node.code;
		if (reader.framework !== 'astro') {
			return readInterpolation(first, reader.framework);
		}
		const inCode = hide(findDeclared(node.code).join(' '), reader);
		return readExpression(
			node.code,
			node.nodes.map(nodes => readNodes(nodes, inCode)),
		);
	}
	// What is passed to a slot is read where the component is
	return 'passedTo' in node ? [] : [UNKNOWN];
}

/**
 * The place of a slot. What the slot holds in the component is rendered when nothing is given to it.
 */
function readSlot(name: string | null, fallback: readonly PretenderContent[]): readonly PretenderContent[] {
	if (name === null) {
		return [UNKNOWN];
	}
	if (name !== 'default') {
		return holdsSlot(fallback) ? mergeBranches([[UNKNOWN], fallback]) : [toNamedPlace(name)];
	}
	return fallback.length > 0 ? mergeBranches([[SLOT], fallback]) : [SLOT];
}

function toNamedPlace(slotName: string): NamedPlace {
	return { dynamic: true, slotName };
}

/**
 * What a tag renders that calls something by a name: what is given to the component under the name of the prop.
 */
function readCalled(names: readonly string[] | null, { props, hidden }: Reader): readonly PretenderContent[] {
	const [first, second, ...rest] = names ?? [];
	if (first === undefined || rest.length > 0 || hidden.has(first)) {
		return [UNKNOWN];
	}
	if (second !== undefined) {
		return props.objects.has(first) ? readSlot(second === 'children' ? 'default' : second, []) : [UNKNOWN];
	}
	const name = props.names.get(first);
	if (!name) {
		// The script may be written in a way that is not read
		return first === 'children' && !props.others.has(first) ? [SLOT] : [UNKNOWN];
	}
	return readSlot(name.prop === 'children' ? 'default' : name.prop, name.hasDefault ? [UNKNOWN] : []);
}

function readElement(node: TemplateElement, reader: Reader): readonly PretenderContent[] {
	const { element, isComponent } = node;
	if (element !== null && !isComponent) {
		const contents = isVoidElement({ localName: element }) ? undefined : readNodes(node.contents, reader);
		return [{ element, ...readAttributes(node, reader), ...(contents ? { contents } : {}) }];
	}
	const { contents, passed } = readGiven(node, reader);
	const given = [...contents, ...[...passed.values()].flat()];
	// Where the component renders what it is given is not known, and it stays only for the children that are in that
	return holdsSlot(given) ? [{ element: toComponentName(element), contents: [UNKNOWN, ...given] }] : [UNKNOWN];
}

/** A name that no element has, as the one of a component may be written like an element of a specification in Vue */
function toComponentName(name: string | null): string {
	return name === null ? 'Component' : isIntrinsicName(name) ? toPascalCase(name) : name;
}

/**
 * What a component is given: its children, and what is passed to its named slots.
 */
function readGiven(
	{ contents = [] }: TemplateElement,
	reader: Reader,
): { readonly contents: readonly PretenderContent[]; readonly passed: PassedContents } {
	const names = new Set(contents.flatMap(node => getSlotNames(node)));
	return {
		contents: readNodes(pickPassed(contents), reader),
		passed: new Map([...names].map(name => [name, readNodes(pickPassed(contents, name), reader)])),
	};
}

function getSlotNames(node: TemplateNode): readonly (string | null)[] {
	if ('passedTo' in node) {
		return [node.passedTo];
	}
	const lists =
		'branches' in node
			? node.branches
			: 'repeated' in node
				? [node.repeated]
				: 'scope' in node
					? [node.contents]
					: 'code' in node
						? node.nodes
						: [];
	return lists.flat().flatMap(child => getSlotNames(child));
}

/**
 * Those of the nodes in a component that are passed to one of its slots, in the conditions that they are written in.
 *
 * @param slot - The name of the slot, or `undefined` for the default one
 */
function pickPassed(nodes: readonly TemplateNode[], slot?: string | null): readonly TemplateNode[] {
	return nodes.flatMap((node): readonly TemplateNode[] => {
		if ('passedTo' in node) {
			return node.passedTo === slot ? node.contents : [];
		}
		if ('branches' in node) {
			return [{ branches: node.branches.map(branch => pickPassed(branch, slot)) }];
		}
		if ('repeated' in node) {
			return [{ repeated: pickPassed(node.repeated, slot) }];
		}
		if ('scope' in node) {
			return [{ ...node, contents: pickPassed(node.contents, slot) }];
		}
		if ('code' in node && node.nodes.length > 0) {
			const picked = node.nodes.map(written => pickPassed(written, slot));
			return slot === undefined || picked.some(written => written.length > 0) ? [{ ...node, nodes: picked }] : [];
		}
		return slot === undefined ? [node] : [];
	});
}

/**
 * The attributes of an element. It has those of the usage site when the props that the component does not take for
 * itself are spread on it, and some that are not told when another object is.
 */
function readAttributes({ attrs = [], spreads = [] }: TemplateElement, reader: Reader): Partial<ElementContent> {
	const { framework, props, hidden } = reader;
	const own = toAttrs(attrs, reader.resolveProp);
	const omitted = spreads.flatMap(spread => {
		if (hidden.has(spread)) {
			return [];
		}
		if (framework === 'vue') {
			return spread === '$attrs' && props.declared ? [toAttrNames(props.declared)] : [];
		}
		const names = props.rests.has(spread) ? props.omitted.get(spread) : null;
		return names === null ? [] : [names ?? []];
	});
	const omittedByAll = intersect(omitted);
	return {
		...(own.length > 0 ? { attrs: own } : {}),
		...(omitted.length > 0 ? { inheritAttrs: true } : {}),
		...(omittedByAll.length > 0 ? { omitInheritedAttrs: omittedByAll } : {}),
		...(omitted.length < spreads.length ? { dynamicAttrs: true } : {}),
	};
}

/**
 * The names of the attributes that Vue takes for props: the prop `myLabel` is both `myLabel` and `my-label`.
 */
function toAttrNames(props: readonly string[]): readonly string[] {
	return [
		...new Set(
			props.flatMap(name => [
				name.replaceAll(/-(\w)/g, (_, letter: string) => letter.toUpperCase()),
				name.replaceAll(/\B([A-Z])/g, '-$1').toLowerCase(),
			]),
		),
	];
}

/**
 * A reader for what is in a scope of the template, where the names that the code of the scope has are not taken for those
 * of the script. The code is that of a pattern, and is not parsed: a name in a default value of it is given up too.
 */
function hide(code: string, reader: Reader): Reader {
	const hidden = new Set([...reader.hidden, ...(code.match(IDENTIFIER) ?? [])]);
	return {
		...reader,
		hidden,
		resolveProp: expression =>
			hidden.has(expression?.trim().split('.')[0] ?? '') ? undefined : reader.resolveProp(expression),
	};
}
