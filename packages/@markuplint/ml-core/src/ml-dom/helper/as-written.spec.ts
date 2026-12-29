import type { MLParser } from '@markuplint/ml-ast';
import type { Pretender } from '@markuplint/ml-config';
import type { ExtendedSpec, MLMLSpec } from '@markuplint/ml-spec';

import htmlSpec from '@markuplint/html-spec';
import {
	ARIA_RECOMMENDED_VERSION,
	getAlternativeContentModels,
	getAriaOwnedElements,
	getAriaOwner,
	getComputedRole,
	getContentModel,
	getFirstAriaOwnsReferrer,
	getFirstKnownAriaOwnsReferrer,
	getUnknownARIAConditions,
	schemaToSpec,
} from '@markuplint/ml-spec';
import { UnexpectedCallError } from '@markuplint/shared';
import { describe, expect, test } from 'vitest';

import { createTestDocument } from '../../test/index.js';
import { MLElement } from '../node/element.js';
import { MLNode } from '../node/node.js';

const parsers = {
	astro: () => import('@markuplint/astro-parser'),
	ejs: () => import('@markuplint/ejs-parser'),
	html: () => import('@markuplint/html-parser'),
	svelte: () => import('@markuplint/svelte-parser'),
	vue: () => import('@markuplint/vue-parser'),
} satisfies Record<string, () => Promise<{ readonly parser: Readonly<MLParser> }>>;

const slot = { slot: true } as const;

const pretenders: readonly Pretender[] = [
	{ selector: 'x-tree', as: 'template' },
	{ selector: 'x-root', as: { element: 'template', attrs: [{ name: 'shadowrootmode', value: 'open' }] } },
	{ selector: 'x-host', as: 'div' },
	{ selector: 'x-label', as: { element: 'label', inheritAttrs: true } },
	{ selector: 'x-field', as: { element: 'input', inheritAttrs: true } },
	{ selector: 'x-item', as: 'li' },
	{ selector: 'x-body', as: 'body' },
	{ selector: 'x-button', as: 'button' },
	{ selector: 'x-terms', as: 'dl' },
	{ selector: 'old', as: 'x-new' },
	{ selector: 'Pass', as: { element: '#fragment', contents: [slot] } },
	{ selector: 'Box', as: { element: 'section', contents: [{ element: 'ul', contents: [slot] }] } },
	{ selector: 'Head', as: { element: 'header', contents: [{ element: 'h2', optional: true }, slot] } },
	{ selector: 'Any', as: { element: 'div', contents: [{ dynamic: true }, slot] } },
	{ selector: 'Item', as: { element: 'template', inheritAttrs: true } },
	{ selector: 'Field', as: { element: 'input', attrs: [{ name: 'aria-label', value: 'x' }] } },
	{ selector: 'Host', as: 'div' },
	{ selector: 'Drop', as: { element: 'div', slots: null } },
];

/** Makes the same document again and again */
async function load(language: keyof typeof parsers, code: string, others: readonly Pretender[] = []) {
	const parser = await parsers[language]();
	const vueSpec = (await import('@markuplint/vue-spec')).default as ExtendedSpec;
	const specs = schemaToSpec([htmlSpec as unknown as MLMLSpec, ...(language === 'vue' ? [vueSpec] : [])]);
	return () => {
		const document = createTestDocument(code, { parser, pretenders: [...pretenders, ...others], specs });
		const elements = document.nodeList.filter(node => node.is(node.ELEMENT_NODE));
		const attributes = elements.flatMap(el => [...el.attributes, ...el.readAsWritten(() => [...el.attributes])]);
		// Those that a component renders itself are in no list of the document
		const rendered = document.elementsInTreeOrder().filter(el => !document.nodeList.includes(el));
		return { elements, nodes: [document, ...document.nodeList, ...rendered, ...attributes] };
	};
}

/** What changes the document, and the settings of the rule that is running: none is a question about the markup */
const NO_QUESTIONS: ReadonlySet<string> = new Set(['applyUndecidedRuleSelectors', 'pretending', 'rule']);

/** Methods with a parameter that keep what they find, and what to give them */
const QUERIES: Readonly<Record<string, readonly string[]>> = {
	deepQuerySelectorAll: ['b, template'],
	getAccessibleName: [ARIA_RECOMMENDED_VERSION],
	getAccessibleNameSource: [ARIA_RECOMMENDED_VERSION],
	getAccessibleNameVisits: [ARIA_RECOMMENDED_VERSION],
	getElementById: ['a'],
	getElementsBeside: ['before'],
	getHostLanguageLabelSource: [ARIA_RECOMMENDED_VERSION],
	getReferencedElement: ['a'],
	getReferencedTextAlternative: [ARIA_RECOMMENDED_VERSION],
	matchState: ['* ~ :not(template) > *'],
	mayHaveAccessibleName: [ARIA_RECOMMENDED_VERSION],
	mayHaveUnknownAttribute: ['id'],
	querySelectorAll: ['b, template'],
	referencedTextMayBeUnknown: [],
};

/** What `@markuplint/ml-spec` tells of an element, and keeps */
const ALGORITHMS: Readonly<Record<string, (el: MLElement<any, any>, specs: MLMLSpec) => unknown>> = {
	getAlternativeContentModels: (el, { specs }) => JSON.stringify(getAlternativeContentModels(el, specs)),
	getAriaOwnedElements: (el, specs) => getAriaOwnedElements(el, specs, ARIA_RECOMMENDED_VERSION),
	getAriaOwner: (el, specs) => getAriaOwner(el, specs, ARIA_RECOMMENDED_VERSION),
	getComputedRole: (el, specs) => getComputedRole(specs, el, ARIA_RECOMMENDED_VERSION).role?.name,
	getContentModel: (el, { specs }) => JSON.stringify(getContentModel(el, specs)),
	getFirstAriaOwnsReferrer,
	getFirstKnownAriaOwnsReferrer: el => getFirstKnownAriaOwnsReferrer(el),
	getUnknownARIAConditions: (el, specs) => getUnknownARIAConditions(specs, el),
};

type Question = (node: object) => unknown;

const questionsOfClasses = new Map<object, ReadonlyMap<string, Question>>();

/**
 * Everything that may be asked about a node: its getters, its methods without a parameter, {@link QUERIES}, and
 * {@link ALGORITHMS}
 */
function questionsAbout(node: object): ReadonlyMap<string, Question> {
	const prototype = Object.getPrototypeOf(node);
	const known = questionsOfClasses.get(prototype);
	if (known) {
		return known;
	}
	const questions = new Map<string, Question>();
	if (node instanceof MLElement) {
		for (const [name, ask] of Object.entries(ALGORITHMS)) {
			questions.set(name, asked => ask(asked as typeof node, node.ownerMLDocument.specs));
		}
	}
	for (let owner = prototype; owner !== Object.prototype; owner = Object.getPrototypeOf(owner)) {
		for (const [name, { get, value }] of Object.entries(Object.getOwnPropertyDescriptors(owner))) {
			const args = QUERIES[name];
			const isQuestion = get || (typeof value === 'function' && (args || value.length === 0));
			if (isQuestion && name !== 'constructor' && !NO_QUESTIONS.has(name) && !questions.has(name)) {
				questions.set(name, asked => (get ? get.call(asked) : value.apply(asked, args ?? [])));
			}
		}
	}
	questionsOfClasses.set(prototype, questions);
	return questions;
}

/** An answer as text, which tells a node by its class and by where it is in the source */
function toText(answer: unknown, depth = 0): string {
	if (answer instanceof MLNode) {
		return `${answer.constructor.name} ${answer.nodeName}@${answer.startLine}:${answer.startCol}`;
	}
	if (typeof answer !== 'object' || answer === null) {
		return String(answer);
	}
	if (depth > 3) {
		throw new Error(`An answer is too deep to be compared: ${Object.keys(answer).join(', ')}`);
	}
	const entries = Symbol.iterator in answer ? [...(answer as Iterable<unknown>)].entries() : Object.entries(answer);
	return `{ ${[...entries].map(([key, value]) => `${key}: ${toText(value, depth + 1)}`).join(', ')} }`;
}

/** The answers about the nodes: to every question, or to one */
function askAbout(nodes: readonly object[], only?: string): ReadonlyMap<string, string> {
	const answers = new Map<string, string>();
	for (const [i, node] of nodes.entries()) {
		for (const [name, ask] of questionsAbout(node)) {
			if (only && name !== only) {
				continue;
			}
			let answer: string;
			try {
				answer = toText(ask(node));
			} catch (error) {
				// Many members of the DOM are not supported, and say so
				if (!(error instanceof UnexpectedCallError)) {
					throw error;
				}
				answer = error.message;
			}
			answers.set(`${node.constructor.name}#${name} of ${i}`, answer);
		}
	}
	return answers;
}

describe('an answer is the same whatever was asked before', () => {
	test.each([
		['a tree', 'html', '<p aria-labelledby="t"></p><x-tree id="t"><b id="a">x</b> <i>y</i></x-tree>'],
		['a shadow root', 'html', '<div><x-root><slot name="q"></slot><slot></slot></x-root><i slot="q">x</i>y</div>'],
		['a host', 'html', '<x-host><template shadowrootmode="open"><slot></slot></template><i>x</i></x-host>'],
		[
			'what a slot is given',
			'html',
			'<div><template shadowrootmode="open"><slot name="q"></slot><slot></slot></template><x-item slot="q">x</x-item></div>',
		],
		['a label', 'html', '<x-label for="a">x</x-label><input id="a">'],
		['a control', 'html', '<label for="a">x</label><x-field id="a"></x-field>'],
		[
			'the body',
			'ejs',
			'<html><% if (a) { %><x-body class="a"></x-body><% } else { %><x-body></x-body><% } %></html>',
		],
		['a custom element', 'astro', '<old disabled={true}>x</old>'],
		['nothing around its children', 'svelte', '<ul><Pass><li>x</li></Pass><li>y</li></ul>'],
		['an element around its children', 'svelte', '<div><Box><li>x</li></Box><b>y</b></div>'],
		['an element that may be missing', 'svelte', '<div><Head>x</Head></div>'],
		['what the pretender does not tell', 'svelte', '<div><Any>x</Any></div>'],
		['an element with a name of its own', 'svelte', '<Field aria-label="y"/>'],
		[
			'an element that has a role',
			'html',
			'<h2 id="a">a <x-button>b</x-button></h2><section aria-labelledby="a"></section>',
		],
		[
			'an element without the attributes of the component',
			'html',
			'<x-item aria-owns="a"></x-item><b id="a" role="listitem">x</b>',
		],
		['what the content of an element depends on', 'html', '<x-terms><div><dt>x</dt><dd>y</dd></div></x-terms>'],
		[
			'an element with the directives of the component',
			'vue',
			'<template><ul><li/><Item v-for="a in b"><li/></Item><li/></ul></template>',
		],
	] as const)('the component renders %s: %s: %s', async (_, language, code) => {
		const create = await load(language, code);
		const askAsWritten = ({ elements, nodes }: ReturnType<typeof create>, only?: string) => {
			const component = elements.find(el => el.pretenderContext?.type === 'pretender')!;
			return component.readAsWritten(() => askAbout(nodes, only));
		};
		const [one, other] = [create(), create()];
		const asRendered = askAbout(one.nodes);
		const names = new Set(one.nodes.flatMap(node => [...questionsAbout(node).keys()]));
		expect([...names]).toStrictEqual(expect.arrayContaining(Object.keys(QUERIES)));
		// Each question is asked of a document of its own
		const asWritten = new Map([...names].flatMap(name => [...askAsWritten(create(), name)]));
		expect(asWritten).not.toStrictEqual(asRendered);
		expect(askAsWritten(one)).toStrictEqual(asWritten);
		expect(askAsWritten(other)).toStrictEqual(asWritten);
		expect(askAbout(other.nodes)).toStrictEqual(asRendered);
	});

	test.each([
		['beside the other', 'svelte', '<ul><Pass><li id="a">x</li></Pass><Pass><li id="b">y</li></Pass>z</ul>'],
		['in the other', 'html', '<x-tree><b id="a">x</b><x-tree><i>y</i><template>z</template></x-tree></x-tree>'],
	] as const)('a component is %s: %s: %s', async (_, language, code) => {
		const create = await load(language, code);
		/** @param written - Which of the two components are read as they are written */
		const askWith = ({ elements, nodes }: ReturnType<typeof create>, written: readonly number[]) => {
			const components = elements.filter(el => el.pretenderContext?.type === 'pretender');
			let ask = () => askAbout(nodes);
			for (const component of written) {
				const inner = ask;
				ask = () => components[component]!.readAsWritten(inner);
			}
			return ask();
		};
		const ways = [[], [0], [1], [0, 1]];
		const answers = ways.map(written => askWith(create(), written));
		const [one, other] = [create(), create()];
		expect(ways.map(written => askWith(one, written))).toStrictEqual(answers);
		expect(ways.toReversed().map(written => askWith(other, written))).toStrictEqual(answers.toReversed());
	});

	test.each([
		['svelte', '<ul><li id="a"/><Next/><Pass><li id="b"/></Pass></ul>'],
		['vue', '<template><ul><li id="a"/><Next/><Item v-for="a in b"><li id="b"/></Item></ul></template>'],
	] as const)('a pretender asks before the elements after it pretend: %s: %s', async (language, code) => {
		const asking: readonly Pretender[] = [
			{ selector: 'b ~ Next', as: 'b' },
			{ selector: 'li ~ Next', as: 'li' },
		];
		const { nodes } = (await load(language, code, asking))();
		const { nodes: nodesNotAsked } = (await load(language, code, [{ selector: 'Next', as: 'li' }]))();
		expect(askAbout(nodes)).toStrictEqual(askAbout(nodesNotAsked));
	});

	test('a pretender asks what is before an element, before that pretends', async () => {
		const asking: readonly Pretender[] = [
			{ selector: 'b + li', as: 'i' },
			{ selector: 'Pass', as: '#fragment' },
		];
		const { elements } = (await load('svelte', '<ul><Pass><b/></Pass><li/></ul>', asking))();
		const li = elements.at(-1)!;
		expect([li.localName, li.matches('b + li')]).toStrictEqual(['li', true]);
	});

	test('a pretender asks for the elements before one, before some of them pretend', async () => {
		const asking: readonly Pretender[] = [
			{ selector: 'x-next:has(~ :is(ol ~ li ~ *))', as: 'b' },
			{ selector: 'x-item', as: 'li' },
		];
		const code = '<x-next></x-next><ol></ol><x-item></x-item><x-next></x-next><i></i>';
		const { elements } = (await load('html', code, asking))();
		// The first is asked about when there is no `li` yet
		expect(elements.map(el => el.localName)).toStrictEqual(['x-next', 'ol', 'li', 'b', 'i']);
	});

	test('a pretender asks what is next to an element, before a loop there pretends', async () => {
		const asking: readonly Pretender[] = [
			{ selector: 'Next:has(~ b + Last)', as: 'b' },
			{ selector: 'template ~ Last', as: 'li' },
		];
		// The siblings of what a component is not told to render are those that are written there
		const code = '<template><Drop><Next/><Item v-for="a in b"/><Last/></Drop></template>';
		const { elements } = (await load('vue', code, asking))();
		expect(elements.map(el => el.localName)).toStrictEqual(['div', 'Next', 'template', 'li']);
	});

	test.each([
		['is one', 'button', '<x-next></x-next><x-button></x-button><x-last></x-last>', ['x-next', 'button', 'i']],
		[
			'owns one',
			'listitem',
			'<x-next></x-next><x-list aria-owns="a"></x-list><b id="a" role="listitem"></b><x-last></x-last>',
			['x-next', 'ul', 'b', 'i'],
		],
	])(
		'a pretender asks for an element that has a role, before the component that %s pretends: %s: %s',
		async (_, role, code, names) => {
			const asking: readonly Pretender[] = [
				{ selector: `x-next:has(~ :role(${role}))`, as: 'b' },
				{ selector: 'x-list', as: { element: 'ul', inheritAttrs: true } },
				{ selector: `:role(${role}) ~ x-last`, as: 'i' },
			];
			const { elements } = (await load('html', code, asking))();
			// There is no such element yet when it is asked for the `x-next`
			expect(elements.map(el => el.localName)).toStrictEqual(names);
		},
	);

	test('a pretender asks for the level of a heading, before the component around it pretends', async () => {
		const asking: readonly Pretender[] = [
			{ selector: 'Next:has(~ Section :heading(2))', as: 'b' },
			{ selector: 'Section', as: 'section' },
			{ selector: ':heading(2) ~ Last', as: 'i' },
		];
		const code = '<main headingreset><Next/><Section><h2/><Last/></Section></main>';
		const { elements } = (await load('svelte', code, asking))();
		// What the `Section` renders is not known when it is asked for the `Next`
		expect(elements.map(el => el.localName)).toStrictEqual(['main', 'Next', 'section', 'h2', 'i']);
	});
});

test.each([
	['html', '<x-host><template><b></b><i></i></template></x-host>', 'MLDocumentFragment', 'MLDocumentFragment'],
	[
		'html',
		'<x-host><template shadowrootmode="open"><b></b><i></i></template></x-host>',
		'MLShadowRoot',
		'MLShadowRoot',
	],
	// A component that is not told to render a `div` is not one that a shadow root is attached to
	[
		'svelte',
		'<Host><template shadowrootmode="open"><b></b><i></i></template></Host>',
		'MLShadowRoot',
		'MLDocumentFragment',
	],
] as const)(
	'a tree is one object, however an element around it is read: %s: %s: %s, %s',
	async (language, code, rendered, written) => {
		const { elements } = (await load(language, code))();
		const [host, template, b, i] = elements;
		const trees = () => [template!.content, b!.getRootNode(), i!.getRootNode()];
		const [asRendered] = trees();
		const [asWritten] = host!.readAsWritten(trees);
		expect([asRendered, asWritten].map(tree => tree?.constructor.name)).toStrictEqual([rendered, written]);
		expect(trees().map(tree => tree === asRendered)).toStrictEqual([true, true, true]);
		expect(host!.readAsWritten(trees).map(tree => tree === asWritten)).toStrictEqual([true, true, true]);
	},
);

describe('siblings are one list, as long as the output has the elements that are read as they are written', () => {
	test.each([
		['siblings', '<ul><li>x</li><x-item>y</x-item><x-item>z</x-item></ul>'],
		['the content of a template', '<template><li>x</li><x-item>y</x-item><x-item>z</x-item></template>'],
	])('%s: %s', async (_, code) => {
		const { elements } = (await load('html', code))();
		const [parent, ...items] = elements;
		const [, one, other] = items;
		const { children } = parent!;
		const siblings = one!.treeSiblings!;
		expect([...children]).toStrictEqual(items);
		expect([...siblings]).toStrictEqual(items);
		const areSame = () => [parent!.children === children, ...items.map(el => el.treeSiblings === siblings)];
		const same = [true, true, true, true];
		expect(areSame()).toStrictEqual(same);
		expect(one!.readAsWritten(areSame)).toStrictEqual(same);
		expect(one!.readAsWritten(() => other!.readAsWritten(areSame))).toStrictEqual(same);
	});

	test('a component that renders no element is among the siblings only as it is written', async () => {
		const code = '<ul><Pass><li id="a"/></Pass><Pass><li id="b"/></Pass><x-item/></ul>';
		const { elements } = (await load('svelte', code))();
		const [one, other] = elements.filter(el => el.rawName === 'Pass');
		const item = elements.at(-1)!;
		const siblings = () => item.treeSiblings!;
		const ways = {
			rendered: siblings,
			one: () => one!.readAsWritten(siblings),
			other: () => other!.readAsWritten(siblings),
			item: () => item.readAsWritten(siblings),
			oneAndItem: () => one!.readAsWritten(() => item.readAsWritten(siblings)),
			both: () => one!.readAsWritten(() => other!.readAsWritten(siblings)),
		};
		const lists = Object.entries(ways).map(([name, read]) => ({ name, read, nodes: read() }));
		expect(Object.fromEntries(lists.map(({ name, nodes }) => [name, nodes.map(node => node.raw)]))).toStrictEqual({
			rendered: ['<li id="a"/>', '<li id="b"/>', '<x-item/>'],
			one: ['<Pass>', '<li id="b"/>', '<x-item/>'],
			other: ['<li id="a"/>', '<Pass>', '<x-item/>'],
			item: ['<li id="a"/>', '<li id="b"/>', '<x-item/>'],
			oneAndItem: ['<Pass>', '<li id="b"/>', '<x-item/>'],
			both: ['<Pass>', '<Pass>', '<x-item/>'],
		});
		// A selector asks for the siblings of every item of a long list
		const kept = lists.filter(({ read, nodes }) => read() === nodes).map(({ name }) => name);
		expect(kept).toStrictEqual(['rendered', 'item']);
	});

	const fragments: readonly Pretender[] = [
		{ selector: 'With', as: { element: '#fragment', contents: [{ element: 'b' }, slot] } },
		{ selector: 'x-pass', as: '#fragment' },
	];

	/** What is among the children of an element depends in each on how another one is read */
	const documents = [
		['svelte', '<ul><li>x</li><Pass><li>y</li></Pass><Pass><x-item>z</x-item></Pass></ul>'],
		['svelte', '<ul><Pass><Pass><li>x</li></Pass><li>y</li></Pass><li>z</li></ul>'],
		['svelte', '<ul><With><li>x</li></With><Pass/><li>y</li></ul>'],
		['svelte', '<ul><Head><Pass>x</Pass><li>y</li></Head><Any>z</Any></ul>'],
		['svelte', '<Box><Pass slot="default"><li>x</li></Pass><With slot="default"><li>y</li></With></Box>'],
		['svelte', '<Unknown><Pass slot="a"><li>x</li></Pass><Pass><li>y</li></Pass><li slot="a">z</li></Unknown>'],
		['svelte', '{#if a}<Pass><li>x</li></Pass>{:else}<li>y</li>{/if}<Pass><li>z</li></Pass>'],
		['vue', '<template><ul><Item v-for="a in b"><li/></Item><Item v-if="a"><li/></Item><Pass/></ul></template>'],
		['astro', '<ul><slot><li>x</li></slot><Pass><li>y</li></Pass><li>z</li></ul>'],
		['html', '<div><x-root>x</x-root><x-tree>y</x-tree><x-item>z</x-item></div>'],
		['html', '<x-host><x-pass><x-root></x-root></x-pass><i></i><x-root></x-root><x-pass><b></b></x-pass></x-host>'],
	] as const;

	test.each([
		{
			// Whether a component has a shadow root is not told, and that of an element is made of the first one
			code: '<Host><x-root/><i/><x-root/></Host>',
			language: 'svelte',
			component: 'Host',
			rendered: ['i', 'x-root'],
			written: ['i'],
		},
		{
			// A list item has no shadow root
			code: '<ul><li><With><x-root/><i/></With></li></ul>',
			language: 'astro',
			component: 'With',
			rendered: ['b', 'x-root', 'i'],
			written: ['i'],
		},
		{
			// The first one is not in the host when an element is between them
			code: '<x-host><x-pass><x-root></x-root></x-pass><i></i><x-root></x-root></x-host>',
			language: 'html',
			component: 'x-pass',
			rendered: ['i', 'x-root'],
			written: ['x-pass', 'i'],
		},
		{
			code: '<x-host><x-pass><template shadowrootmode="open"></template></x-pass><i></i><template shadowrootmode="open"></template></x-host>',
			language: 'html',
			component: 'x-pass',
			rendered: ['i', 'template'],
			written: ['x-pass', 'i'],
		},
	] as const)(
		'a template that a shadow root is made of is not among the siblings, whichever it is: $code',
		async ({ code, language, component, rendered, written }) => {
			const create = await load(language, code, fragments);
			const read = ({ elements }: ReturnType<typeof create>) => {
				const [el, i] = [component, 'i'].map(name => elements.find(({ rawName }) => rawName === name)!);
				const names = () => i!.treeSiblings!.map(node => node.is(node.ELEMENT_NODE) && node.rawName);
				return { asRendered: names, asWritten: () => el!.readAsWritten(names) };
			};
			const [one, other] = [read(create()), read(create())];
			expect([one.asRendered(), one.asWritten(), one.asRendered()]).toStrictEqual([rendered, written, rendered]);
			expect([other.asWritten(), other.asRendered(), other.asWritten()]).toStrictEqual([
				written,
				rendered,
				written,
			]);
		},
	);

	test.each(documents)(
		'an element tells which ones are before it as its siblings do: %s: %s',
		async (language, code) => {
			const create = await load(language, code, fragments);
			const { elements } = create();
			const pairs = elements.flatMap(el => elements.map(other => [el, other] as const));
			const isThere = (el: unknown) =>
				elements.some(other => other === el && !other.isRenderedAway && !other.isInNoTree);
			const areAlike = () => {
				const withSiblings = elements.flatMap(el => (el.treeSiblings ? [[el, el.treeSiblings] as const] : []));
				expect(withSiblings).not.toHaveLength(0);
				for (const [el, siblings] of withSiblings) {
					const before = siblings.slice(0, siblings.indexOf(el)).filter(isThere);
					expect([...el.getElementsBeside('before')].filter(isThere)).toStrictEqual(before.toReversed());
				}
				for (const [el, other] of pairs) {
					expect([el.raw, other.raw, [...el.getElementsBeside('after')].includes(other)]).toStrictEqual([
						el.raw,
						other.raw,
						[...other.getElementsBeside('before')].includes(el),
					]);
				}
			};
			areAlike();
			for (const [one, other] of pairs) {
				one.readAsWritten(areAlike);
				one.readAsWritten(() => other.readAsWritten(areAlike));
			}
		},
	);

	test.each([
		...documents,
		['astro', '<ul><li><With><Pass><x-root/><i/></Pass></With></li></ul>'],
		['svelte', '<Host><Pass><x-root/><i/><x-root/></Pass></Host>'],
	] as const)('no child or sibling is in no tree, however the elements are read: %s: %s', async (language, code) => {
		const { elements } = (await load(language, code, fragments))();
		const hasOneInNoTree = () => elements.some(el => el.isInNoTree);
		const inAnyWay = [hasOneInNoTree(), ...elements.map(el => el.readAsWritten(hasOneInNoTree))];
		expect(inAnyWay.includes(true)).toBe(code.includes('x-root'));
		const findNodesInNoTree = () =>
			elements.flatMap(el =>
				[...el.treeChildren, ...(el.treeSiblings ?? [])].filter(
					node => node.is(node.ELEMENT_NODE) && node.isInNoTree,
				),
			);
		expect(findNodesInNoTree()).toHaveLength(0);
		for (const one of elements) {
			expect(one.readAsWritten(findNodesInNoTree)).toHaveLength(0);
			for (const other of elements) {
				expect(one.readAsWritten(() => other.readAsWritten(findNodesInNoTree))).toHaveLength(0);
			}
		}
	});

	test('a component that stands for a `template` is among the children in a loop, however it is read', async () => {
		const code = '<template><ul><li id="a"/><Item v-for="x in y"><li id="b"/></Item><x-item/></ul></template>';
		const { elements } = (await load('vue', code))();
		const [list, loop, other] = ['ul', 'Item', 'x-item'].map(name => elements.find(el => el.rawName === name));
		const children = () => [...list!.children].map(node => node.raw);
		const expected = ['<li id="a"/>', '<Item v-for="x in y">', '<x-item/>'];
		const inEachWay = [
			children(),
			loop!.readAsWritten(children),
			other!.readAsWritten(children),
			loop!.readAsWritten(() => other!.readAsWritten(children)),
		];
		expect(inEachWay).toStrictEqual(inEachWay.map(() => expected));
	});

	test.each(['v-for="x in y"', 'v-if="x"'])(
		'a component that stands for a `template` is among the siblings, whatever directive it has: %s',
		async directive => {
			const code = `<template><ul><li id="a"/><Item ${directive}><li id="b"/></Item><x-item/></ul></template>`;
			const { elements } = (await load('vue', code))();
			const [item, other] = ['Item', 'x-item'].map(name => elements.find(el => el.rawName === name)!);
			const siblings = () => other!.treeSiblings!.map(node => node.raw);
			const expected = ['<li id="a"/>', `<Item ${directive}>`, '<x-item/>'];
			const inEachWay = [
				siblings(),
				item!.readAsWritten(siblings),
				other!.readAsWritten(siblings),
				item!.readAsWritten(() => other!.readAsWritten(siblings)),
			];
			expect(inEachWay).toStrictEqual(inEachWay.map(() => expected));
		},
	);
});
