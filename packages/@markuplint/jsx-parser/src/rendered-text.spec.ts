import { describe, expect, test } from 'vitest';

import { parser } from './parser.js';

/** The block that the first expression in the element is */
function blockOf(source: string) {
	const block = parser.parse(source).nodeList.find(node => node.type === 'psblock');
	if (!block) {
		throw new Error(`${source} has no expression`);
	}
	return block;
}

/** The text of the pieces, and `null` for what is not told */
function textsOf(expression: string) {
	return blockOf(`<p>一${expression}三</p>`).renderedText?.map(piece => piece && piece.text);
}

test('says that the text between the tags is read by the rules of JSX', () => {
	expect(parser.textReading).toBe('jsx');
});

describe('the text that an expression renders', () => {
	test.each([
		['{/* comment */}'],
		['{}'],
		['{\n// comment\n}'],
		['{true}'],
		['{false}'],
		['{null}'],
		['{undefined}'],
		["{''}"],
		['{``}'],
	])('%j renders nothing', expression => {
		expect(textsOf(expression)).toStrictEqual([]);
	});

	test.each([
		["{'二'}", ['二']],
		['{"二"}', ['二']],
		['{`二`}', ['二']],
		["{' '}", [' ']],
		["{ /* comment */ ('二') }", ['二']],
		["{'二' as string}", ['二']],
		["{'二' satisfies string}", ['二']],
		["{'二'!}", ['二']],
		["{(value, '二')}", ['二']],
		['{2}', ['2']],
		['{0x10}', ['16']],
		["{'二' + '二'}", ['二', '二']],
		["{2 + '個'}", ['2', '個']],
		["{'第' + 2}", ['第', '2']],
		["{`第${2}${'章'}${`の${'節'}`}`}", ['第', '2', '章', 'の', '節']],
	])('%s renders a text and nothing else', (expression, texts) => {
		expect(textsOf(expression)).toStrictEqual(texts);
	});

	test.each([
		['{`全${n}件`}', ['全', null, '件']],
		['{`${n}件`}', [null, '件']],
		["{'全' + n + '件'}", ['全', null, '件']],
		["{n + '件'}", [null, '件']],
		// These are words, not nothing, in a string
		['{`全${null}件`}', ['全', null, '件']],
		["{'全' + true}", ['全', null]],
		// Only one of them is rendered
		["{ok ? '編集' : '登録'}", [null, '編集', null, '登録', null]],
		["{`${ok ? '編集' : '登録'}する`}", [null, '編集', null, '登録', null, 'する']],
		["{ok && '編集'}", [null, '編集', null]],
		["{name || '名無し'}", [null, '名無し', null]],
		["{name ?? '名無し'}", [null, '名無し', null]],
		["{(ok && '編集') || '登録'}", [null, '編集', null, '登録', null]],
		["{ok ? '編集' : null}", [null, '編集', null]],
		["{ok ? <b>編集</b> : '登録'}", [null, '登録', null]],
		// The items are nodes that are beside each other, and an element can be between them
		["{['編集', <br/>, '登録']}", [null, '編集', null, '登録', null]],
	])('%s: something that the code does not tell is beside the text', (expression, texts) => {
		expect(textsOf(expression)).toStrictEqual(texts);
	});

	test.each([
		['{value}'],
		["{t('編集')}"],
		["{mode === '編集'}"],
		["{labels['編集']}"],
		["{{ label: '編集' }}"],
		["{() => '編集'}"],
		["{list.map(item => '編集')}"],
		['{css`編集`}'],
		['{/編集/}'],
		['{10n}'],
		['{1 + 2}'],
		['{a + b}'],
		['{ok ? a : b}'],
		['{ok && <b>編集</b>}'],
		['{list.map(item => <li>{item}</li>)}'],
		['{...list}'],
	])('%s: the code tells no text that is rendered', expression => {
		expect(textsOf(expression)).toBeUndefined();
	});
});

describe('where the source has each character', () => {
	test.each([
		["<p>{ '一二' }</p>", [{ text: '一二', start: 3, end: 5 }]],
		['<p>{`一${n}二`}</p>', [{ text: '一', start: 2, end: 3 }, null, { text: '二', start: 7, end: 8 }]],
		['<p>{0x10}</p>', [{ text: '16', start: 1, end: 5 }]],
		[
			String.raw`<p>{'一\n\u{1F600}\u4E8C\x41\'\三'}</p>`,
			[
				{ text: '一', start: 2, end: 3 },
				{ text: '\n', start: 3, end: 5 },
				{ text: '\u{1F600}', start: 5, end: 14 },
				{ text: '二', start: 14, end: 20 },
				{ text: 'A', start: 20, end: 24 },
				{ text: "'", start: 24, end: 26 },
				{ text: '三', start: 26, end: 28 },
			],
		],
		// Only the lower case makes an escape sequence of a code
		[
			String.raw`<p>{'\U4E8C\X41\x4a'}</p>`,
			[
				{ text: 'U', start: 2, end: 4 },
				{ text: '4E8C', start: 4, end: 8 },
				{ text: 'X', start: 8, end: 10 },
				{ text: '41', start: 10, end: 12 },
				{ text: 'J', start: 12, end: 16 },
			],
		],
		// A line continuation gives nothing
		[
			"<p>{'一\\\r\n二'}</p>",
			[
				{ text: '一', start: 2, end: 3 },
				{ text: '二', start: 6, end: 7 },
			],
		],
		// A line break in a template literal is a LF, however the source writes it
		[
			'<p>{`一\r\n二\n\\`三`}</p>',
			[
				{ text: '一', start: 2, end: 3 },
				{ text: '\n', start: 3, end: 5 },
				{ text: '二\n', start: 5, end: 7 },
				{ text: '`', start: 7, end: 9 },
				{ text: '三', start: 9, end: 10 },
			],
		],
	])('%j', (source, pieces) => {
		expect(blockOf(source).renderedText).toStrictEqual(pieces);
	});
});

test('no other node and no other block has the text', () => {
	const { nodeList } = parser.parse('<p title={"一"}>二{value}<b>三</b></p>');
	expect(nodeList.filter(node => 'renderedText' in node)).toStrictEqual([]);
});
