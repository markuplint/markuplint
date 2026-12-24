import type { TemplateLanguage, TemplateNode } from './read-template.js';
import type { MLASTBlockBehaviorType, MLASTChildNode, MLASTDocument } from '@markuplint/ml-ast';

import { describe, expect, test } from 'vitest';

import { hasNamedRoot, readTemplate } from './read-template.js';

type Fields = Readonly<Record<string, unknown>>;

function node(fields: Fields) {
	return { depth: 0, ...fields } as unknown as MLASTChildNode;
}

function text(raw: string) {
	return node({ type: 'text', raw });
}

function el(nodeName: string, childNodes: readonly MLASTChildNode[] = [], fields: Fields = {}) {
	return node({ type: 'starttag', nodeName, childNodes, ...fields });
}

function block(type: MLASTBlockBehaviorType | null, childNodes: readonly MLASTChildNode[] = [], fields: Fields = {}) {
	return node({
		type: 'psblock',
		nodeName: '#ps:block',
		blockBehavior: type && { type, expression: '' },
		childNodes,
		...fields,
	});
}

/** What a language tells of a node is in the fields that it is made with. */
function fieldsOf(own: unknown) {
	return own as Fields;
}

const LANGUAGE: TemplateLanguage = {
	getAttrs: element => fieldsOf(element).attrs as ReturnType<TemplateLanguage['getAttrs']>,
	getSpreads: element => fieldsOf(element).spreads as readonly string[],
	isComponent: element => /^[A-Z]/.test(element.nodeName),
	replacesContents: element => fieldsOf(element).isReplaced === true,
};

function read(nodes: readonly MLASTChildNode[], language: Partial<TemplateLanguage> = {}) {
	return readTemplate({ nodeList: nodes } as unknown as MLASTDocument, {
		...LANGUAGE,
		getAttrs: element => LANGUAGE.getAttrs(element) ?? [],
		getSpreads: element => LANGUAGE.getSpreads(element) ?? [],
		...language,
	});
}

const comment = node({ type: 'comment', raw: '<!-- a -->' });
const endTag = node({ type: 'endtag', nodeName: 'p' });
const dynamic = { dynamic: true };

describe('the roots', () => {
	test('a doctype, an end tag and what is in another node are none', () => {
		const child = node({ type: 'starttag', nodeName: 'b', childNodes: [], depth: 1 });
		expect(read([node({ type: 'doctype' }), el('p', [child]), child, endTag])).toStrictEqual([
			{ element: 'p', contents: [{ element: 'b' }] },
		]);
	});
});

describe('a text', () => {
	test('has its character references decoded, and its white space collapsed', () => {
		expect(read([el('p', [text('a &amp;\n\t b')])])).toStrictEqual([
			{ element: 'p', contents: [{ text: 'a & b' }] },
		]);
	});

	test('is what the parser says it is', () => {
		expect(read([node({ type: 'text', raw: '&amp;', data: '&amp;' })])).toStrictEqual([{ text: '&amp;' }]);
	});

	test('of white space alone is dropped at the ends of a list', () => {
		expect(read([el('p', [text('\n'), el('b'), text('\n'), el('i'), text('\n')])])).toStrictEqual([
			{ element: 'p', contents: [{ element: 'b' }, { text: ' ' }, { element: 'i' }] },
		]);
	});

	test('keeps the white space beside its characters, unless the language trims it', () => {
		const nodes = [text(' a '), el('b'), text(' c ')];
		expect(read(nodes)).toStrictEqual([{ text: ' a ' }, { element: 'b' }, { text: ' c ' }]);
		expect(read(nodes, { trimsTexts: true })).toStrictEqual([{ text: 'a ' }, { element: 'b' }, { text: ' c' }]);
	});

	test('is removed between two nodes when the language says so', () => {
		const asked: string[] = [];
		const removesWhiteSpace: TemplateLanguage['removesWhiteSpace'] = (raw, previous, next) => {
			asked.push(`${previous.type}:${raw}:${next.type}`);
			return raw.includes('\n');
		};
		expect(
			read([text('\n'), el('b'), text('\n'), el('i'), text(' '), el('u'), text('a')], { removesWhiteSpace }),
		).toStrictEqual([{ element: 'b' }, { element: 'i' }, { text: ' ' }, { element: 'u' }, { text: 'a' }]);
		expect(asked).toStrictEqual(['starttag:\n:starttag', 'starttag: :starttag']);
	});

	test('has its white space where HTML keeps it, but for the first line break', () => {
		const nodes = [text('\n  a\n'), el('b', [text(' c ')]), text('\n')];
		const language = { removesWhiteSpace: () => true, trimsTexts: true };
		expect(read([el('pre', nodes)], language)).toStrictEqual([
			{
				element: 'pre',
				contents: [{ text: '  a\n' }, { element: 'b', contents: [{ text: ' c ' }] }, { text: '\n' }],
			},
		]);
		expect(read([el('xmp', [text('\na')]), el('textarea', [text('\n')])])).toStrictEqual([
			{ element: 'xmp', contents: [{ text: '\na' }] },
			{ element: 'textarea' },
		]);
	});
});

test('a comment renders nothing, and what the parser cannot read is not told', () => {
	expect(read([comment, el('p'), node({ type: 'invalid' })])).toStrictEqual([{ element: 'p' }, dynamic]);
});

describe('an element', () => {
	test('has its attributes, its spreads and what is written in it', () => {
		const attrs = [{ name: 'id', value: 'a' }];
		expect(read([el('p', [text('a')], { attrs, spreads: ['rest'] })])).toStrictEqual([
			{ element: 'p', attrs, spreads: ['rest'], contents: [{ text: 'a' }] },
		]);
	});

	test('that is a component says so', () => {
		expect(read([el('Card')])).toStrictEqual([{ element: 'Card', isComponent: true }]);
	});

	test('that code gives the name of has none', () => {
		expect(read([el('x')], { isNamedByCode: () => true })).toStrictEqual([{ element: null }]);
	});

	test('that an attribute gives something else to hold does not hold its children', () => {
		expect(read([el('p', [text('a')], { isReplaced: true })])).toStrictEqual([
			{ element: 'p', contents: [dynamic] },
		]);
	});

	test.each([{ renderedAway: true }, { isFragment: true }])(
		'that the output does not have gives its children: %j',
		fields => {
			expect(read([el('template', [el('b'), el('i')], fields)])).toStrictEqual([
				{ element: 'b' },
				{ element: 'i' },
			]);
		},
	);
});

describe('a slot', () => {
	test.each([
		['no name', undefined, 'default'],
		['an empty name', [{ name: 'name', value: '' }], 'default'],
		['a name', [{ name: 'name', value: 'head' }], 'head'],
		['a name of code', [{ name: 'name', value: 'a', dynamic: true }], null],
	])('with %s', (_, attrs, slot) => {
		expect(read([el('slot', [], { attrs })])).toStrictEqual([{ slot }]);
	});

	test('has what is written in it as the fallback, also where the language takes it for a fragment', () => {
		expect(read([el('slot', [text('a')], { isFragment: true })])).toStrictEqual([
			{ slot: 'default', fallback: [{ text: 'a' }] },
		]);
	});
});

describe('what is given to a slot of a component', () => {
	test.each([
		['the default one', 'default', [{ element: 'b' }]],
		['a named one', 'head', [{ passedTo: 'head', contents: [{ element: 'b' }] }]],
		['one that code names', null, [{ passedTo: null, contents: [{ element: 'b' }] }]],
	])('%s', (_, slot, contents) => {
		const card = { element: 'Card', isComponent: true, contents };
		expect(read([el('Card', [el('b', [], { slotTarget: slot })])])).toStrictEqual([card]);
		expect(read([el('Card', [el('b')], { childrenSlotTarget: slot })])).toStrictEqual([card]);
	});
});

describe('the branches of a condition', () => {
	const [a, b, c] = [el('a'), el('b'), el('i')] as const;
	const [readA, readB, readC] = [[{ element: 'a' }], [{ element: 'b' }], [{ element: 'i' }]];

	test('without an else, it may render nothing', () => {
		expect(read([block('if', [a]), block('if:elseif', [b])])).toStrictEqual([{ branches: [readA, readB, []] }]);
	});

	test('with an else, it renders one of them', () => {
		expect(read([block('if', [a]), block('if:elseif', [b]), block('if:else', [c]), block('end')])).toStrictEqual([
			{ branches: [readA, readB, readC] },
		]);
	});

	test('that are written on the elements', () => {
		const written = (nodeName: string, type: MLASTBlockBehaviorType) =>
			el(nodeName, [], { blockBehavior: { type } });
		expect(read([written('a', 'if'), written('b', 'if:else')])).toStrictEqual([{ branches: [readA, readB] }]);
	});

	test('two conditions are two choices', () => {
		expect(read([block('if', [a]), block('if', [b]), block('if:else', [c])])).toStrictEqual([
			{ branches: [readA, []] },
			{ branches: [readB, readC] },
		]);
	});

	test('of a switch, whose cases have one kind', () => {
		expect(read([block('switch:case', [a]), block('switch:case', [b])])).toStrictEqual([
			{ branches: [readA, readB, []] },
		]);
		expect(read([block('switch:case', [a]), block('switch:default', [b])])).toStrictEqual([
			{ branches: [readA, readB] },
		]);
	});

	test('of a promise, which has a state in any case', () => {
		const blocks = [block('await', [a]), block('await:then', [b])];
		expect(read(blocks)).toStrictEqual([{ branches: [readA, readB, []] }]);
		expect(read([...blocks, block('await:catch', [c])])).toStrictEqual([{ branches: [readA, readB, readC] }]);
	});

	test('the white space between two of them is not rendered, and that after them is', () => {
		expect(read([block('if', [a]), text('\n'), block('if:else', [b]), text('\n'), c])).toStrictEqual([
			{ branches: [readA, readB] },
			{ text: ' ' },
			...readC,
		]);
	});

	test('a text between two blocks ends the first', () => {
		expect(read([block('if', [a]), text('x'), block('if:else', [b])])).toStrictEqual([
			{ branches: [readA, []] },
			{ text: 'x' },
			{ branches: [readB] },
		]);
	});
});

describe('a loop', () => {
	const item = el('li');
	const readItem = [{ element: 'li' }];

	test('repeats what is in it', () => {
		expect(read([block('each', [item])])).toStrictEqual([{ repeated: readItem }]);
	});

	test('with something for an empty list is a choice', () => {
		expect(read([block('each', [item]), block('each:empty', [el('p')])])).toStrictEqual([
			{ branches: [[{ repeated: readItem }], [{ element: 'p' }]] },
		]);
	});

	test('that the language tells of an element with a condition is in the branch', () => {
		const repeated = el('li', [], { blockBehavior: { type: 'if' } });
		expect(read([repeated], { isRepeated: () => true })).toStrictEqual([
			{ branches: [[{ repeated: readItem }], []] },
		]);
	});
});

describe('a block that is no condition', () => {
	test.each([
		['renders nothing', { renderedText: [] }, []],
		['renders what is in it', { rendersChildNodes: 'always' }, [{ element: 'b' }]],
		['renders something that is not told', {}, [dynamic]],
	])('%s', (_, fields, expected) => {
		expect(read([block(null, [el('b')], fields)])).toStrictEqual(expected);
	});

	test('is read by the language, which reads what is in it with the same function', () => {
		const passed = el('b', [], { slotTarget: 'head' });
		const readBlock = (isPassed?: boolean) =>
			read([block(null, [passed]), el('i')], {
				readNode: (own, next, readNodes) =>
					own.type === 'psblock'
						? [{ render: next?.nodeName ?? '' }, ...readNodes(own.childNodes, isPassed)]
						: undefined,
			});
		expect(readBlock()).toStrictEqual([
			{ render: 'i' },
			{ passedTo: 'head', contents: [{ element: 'b' }] },
			{ element: 'i' },
		]);
		expect(readBlock(true)).toStrictEqual([{ render: 'i' }, { element: 'b' }, { element: 'i' }]);
	});
});

test('the names that the code of a node declares are around what is in it', () => {
	const getScope: TemplateLanguage['getScope'] = own => fieldsOf(own).scope as string | undefined;
	expect(
		read(
			[
				block('each', [el('li')], { scope: 'item' }),
				el('template', [text('a')], { renderedAway: true, scope: 'props' }),
				el('template', [], { renderedAway: true, scope: 'none' }),
			],
			{ getScope },
		),
	).toStrictEqual([
		{ repeated: [{ scope: 'item', contents: [{ element: 'li' }] }] },
		{ scope: 'props', contents: [{ text: 'a' }] },
	]);
});

describe('hasNamedRoot', () => {
	const p: TemplateNode = { element: 'p' };
	test.each<[boolean, readonly TemplateNode[]]>([
		[true, [{ text: 'a' }, p]],
		[true, [{ branches: [[], [p]] }]],
		[true, [{ repeated: [p] }]],
		[true, [{ scope: 'a', contents: [p] }]],
		[true, [{ code: ['a && ', ''], nodes: [[p]] }]],
		[false, []],
		[false, [{ element: null, contents: [p] }]],
		[false, [{ slot: 'default', fallback: [p] }]],
		[false, [{ branches: [[{ text: 'a' }]] }]],
		[false, [{ dynamic: true }]],
	])('%s: %j', (expected, roots) => {
		expect(hasNamedRoot(roots)).toBe(expected);
	});
});
