import { nodeListToDebugMaps } from '@markuplint/parser-utils';
import { describe, test, expect } from 'vitest';

import { parser } from './parser.js';

const parse = parser.parse.bind(parser);

describe('Node list', () => {
	test('a code', () => {
		const doc = parse('<div>abc<?= efg ?>hij</div>');
		expect(nodeListToDebugMaps(doc.nodeList)).toStrictEqual([
			'[1:1]>[1:6](0,5)div: <div>',
			'[1:6]>[1:9](5,8)#text: abc',
			'[1:9]>[1:19](8,18)#ps:php-echo: <?=␣efg␣?>',
			'[1:19]>[1:22](18,21)#text: hij',
			'[1:22]>[1:28](21,27)div: </div>',
		]);
	});

	test('two codes', () => {
		const doc = parse('<div>abc<?= efg ?>hij<?= klm ?></div>');
		expect(nodeListToDebugMaps(doc.nodeList)).toStrictEqual([
			'[1:1]>[1:6](0,5)div: <div>',
			'[1:6]>[1:9](5,8)#text: abc',
			'[1:9]>[1:19](8,18)#ps:php-echo: <?=␣efg␣?>',
			'[1:19]>[1:22](18,21)#text: hij',
			'[1:22]>[1:32](21,31)#ps:php-echo: <?=␣klm␣?>',
			'[1:32]>[1:38](31,37)div: </div>',
		]);
	});

	test('two codes2', () => {
		const doc = parse('<div>abc<?= efg ?>hij<?= klm ?>nop</div>');
		expect(nodeListToDebugMaps(doc.nodeList)).toStrictEqual([
			'[1:1]>[1:6](0,5)div: <div>',
			'[1:6]>[1:9](5,8)#text: abc',
			'[1:9]>[1:19](8,18)#ps:php-echo: <?=␣efg␣?>',
			'[1:19]>[1:22](18,21)#text: hij',
			'[1:22]>[1:32](21,31)#ps:php-echo: <?=␣klm␣?>',
			'[1:32]>[1:35](31,34)#text: nop',
			'[1:35]>[1:41](34,40)div: </div>',
		]);
	});

	test('two codes2 on bare', () => {
		const doc = parse('abc<?= efg ?>hij<?= klm ?>nop');
		expect(nodeListToDebugMaps(doc.nodeList)).toStrictEqual([
			'[1:1]>[1:4](0,3)#text: abc',
			'[1:4]>[1:14](3,13)#ps:php-echo: <?=␣efg␣?>',
			'[1:14]>[1:17](13,16)#text: hij',
			'[1:17]>[1:27](16,26)#ps:php-echo: <?=␣klm␣?>',
			'[1:27]>[1:30](26,29)#text: nop',
		]);
	});

	test('nest block', () => {
		const doc = parse('<? if (foo) { ?>abcdef<? } ?>');
		expect(nodeListToDebugMaps(doc.nodeList)).toStrictEqual([
			'[1:1]>[1:17](0,16)#ps:php-short-tag: <?␣if␣(foo)␣{␣?>',
			'[1:17]>[1:23](16,22)#text: abcdef',
			'[1:23]>[1:30](22,29)#ps:php-short-tag: <?␣}␣?>',
		]);
	});

	test('nest block', () => {
		const doc = parse('<? if (foo) { ?>abc<?= foo ?>def<? } ?>');
		expect(nodeListToDebugMaps(doc.nodeList)).toStrictEqual([
			'[1:1]>[1:17](0,16)#ps:php-short-tag: <?␣if␣(foo)␣{␣?>',
			'[1:17]>[1:20](16,19)#text: abc',
			'[1:20]>[1:30](19,29)#ps:php-echo: <?=␣foo␣?>',
			'[1:30]>[1:33](29,32)#text: def',
			'[1:33]>[1:40](32,39)#ps:php-short-tag: <?␣}␣?>',
		]);
	});

	test('nest block', () => {
		const doc = parse(`<? if (user) { ?>
<div><?= user.name ?></div>
<? } ?>
`);
		expect(nodeListToDebugMaps(doc.nodeList)).toStrictEqual([
			'[1:1]>[1:18](0,17)#ps:php-short-tag: <?␣if␣(user)␣{␣?>',
			'[1:18]>[2:1](17,18)#text: ⏎',
			'[2:1]>[2:6](18,23)div: <div>',
			'[2:6]>[2:22](23,39)#ps:php-echo: <?=␣user.name␣?>',
			'[2:22]>[2:28](39,45)div: </div>',
			'[2:28]>[3:1](45,46)#text: ⏎',
			'[3:1]>[3:8](46,53)#ps:php-short-tag: <?␣}␣?>',
			'[3:8]>[4:1](53,54)#text: ⏎',
		]);

		const el = doc.nodeList[3];
		const parent = doc.nodeList.find(n => n.uuid === doc.nodeList[3]?.parentNodeUuid);
		const el2 = parent && 'childNodes' in parent ? parent.childNodes?.[0] : undefined;
		expect(el?.nodeName).toBe(el2?.nodeName);
		expect(el?.uuid).toBe(el2?.uuid);
	});

	test('omitted close tag', () => {
		const doc = parse('<div></div><?php include("path/to")');
		expect(nodeListToDebugMaps(doc.nodeList)).toStrictEqual([
			'[1:1]>[1:6](0,5)div: <div>',
			'[1:6]>[1:12](5,11)div: </div>',
			'[1:12]>[1:36](11,35)#ps:php-tag: <?php␣include("path/to")',
		]);
	});
});

describe('Tags', () => {
	test('php-tag', () => {
		expect(parse('<?php any; ?>').nodeList[0]?.nodeName).toBe('#ps:php-tag');
		expect(parse('<?php any;').nodeList[0]?.nodeName).toBe('#ps:php-tag');
	});

	test('php-echo', () => {
		expect(parse('<?= any ?>').nodeList[0]?.nodeName).toBe('#ps:php-echo');
	});

	test('php-short-tag', () => {
		expect(parse('<? any; ?>').nodeList[0]?.nodeName).toBe('#ps:php-short-tag');
		expect(parse('<? any;').nodeList[0]?.nodeName).toBe('#ps:php-short-tag');
	});
});

describe('parserOptions.documentMode propagation (#3844)', () => {
	test('documentMode "fragment" suppresses missing-doctype on bare <head> PHP templates', () => {
		const doc = parser.parse('<head><meta charset="utf-8"><?php do_thing(); ?></head>', {
			documentMode: 'fragment',
		});
		const codes = (doc.parseErrors ?? []).map(e => e.code);
		expect(codes).not.toContain('missing-doctype');
	});

	test('documentMode "document" surfaces missing-doctype on the same PHP template', () => {
		const doc = parser.parse('<head><meta charset="utf-8"><?php do_thing(); ?></head>', {
			documentMode: 'document',
		});
		const codes = (doc.parseErrors ?? []).map(e => e.code);
		expect(codes).toContain('missing-doctype');
	});
});

describe('a block in a start tag', () => {
	test('is a spread attribute, and the attributes after it are parsed', () => {
		const doc = parse('<div <?= $attrs ?> class="a"></div>');
		expect(nodeListToDebugMaps(doc.nodeList, true)).toStrictEqual([
			'[1:1]>[1:30](0,29)div: <div␣<?=␣$attrs␣?>␣class="a">',
			'[1:6]>[1:19](5,18)#spread: <?=␣$attrs␣?>',
			'  #spread: <?=␣$attrs␣?>',
			'[1:20]>[1:29](19,28)class: class="a"',
			'  [1:19]>[1:20](18,19)bN: ␣',
			'  [1:20]>[1:25](19,24)name: class',
			'  [1:25]>[1:25](24,24)bE: ',
			'  [1:25]>[1:26](24,25)equal: =',
			'  [1:26]>[1:26](25,25)aE: ',
			'  [1:26]>[1:27](25,26)sQ: "',
			'  [1:27]>[1:28](26,27)value: a',
			'  [1:28]>[1:29](27,28)eQ: "',
			'  isDirective: false',
			'  isDynamicValue: false',
			'[1:30]>[1:36](29,35)div: </div>',
		]);
	});
});

describe('blocks in a start tag', () => {
	const attrsOf = (code: string) =>
		(parse(code).nodeList[0] as { attributes: readonly { type: string; raw: string }[] }).attributes.map(attr => [
			attr.type,
			attr.raw,
		]);

	test.each([
		[
			'<div <?= $a > 1 ? "x" : "" ?> <?php echo $b; ?> class="a"></div>',
			[
				['spread', '<?= $a > 1 ? "x" : "" ?>'],
				['spread', '<?php echo $b; ?>'],
				['attr', 'class="a"'],
			],
		],
		[
			'<div <?php\n echo $a;\n ?> class="b"></div>',
			[
				['spread', '<?php\n echo $a;\n ?>'],
				['attr', 'class="b"'],
			],
		],
		[
			'<div <?php\r\n echo $a;\r\n ?> class="b"></div>',
			[
				['spread', '<?php\r\n echo $a;\r\n ?>'],
				['attr', 'class="b"'],
			],
		],
		['<div title=<?php\necho 1\n?>>x</div>', [['attr', 'title=<?php\necho 1\n?>']]],
		[
			'<div data-<?= $k ?>="v" <?php if ($c): ?>checked<?php endif; ?>></div>',
			[
				['spread', 'data-<?= $k ?>="v"'],
				['spread', '<?php if ($c): ?>checked<?php endif; ?>'],
			],
		],
	])('%j', (code, attributes) => {
		expect(attrsOf(code)).toStrictEqual(attributes);
	});

	test('a block that the name of the tag goes on into is not a bogus comment', () => {
		expect(parse('<div<?= $a ?>>x</div>').nodeList[0]?.raw.startsWith('<div<!')).toBe(false);
	});

	test('masks a large file in time that grows as the code does, not as its square of squares', () => {
		const code = '<li class="a" data-x="<?= $x ?>"><a <?= $attrs ?> title="t"><?= $y ?></a></li>\n'.repeat(1000);
		const start = performance.now();
		parse(code);
		expect(performance.now() - start).toBeLessThan(5000);
	});
});

test.each([
	['<?= $a ?>', [null]],
	['<?php a(); ?>', [null]],
	['<?php if ($a): ?><?php else: ?><?php endif; ?>', [], [], []],
	['<?php if ($a): ?><?php a(); endif; ?>', [], [null]],
	['<?php if ($a): ?>', undefined],
	['<? if ($a): ?>', undefined],
])('what the blocks render, as far as their code tells: %s', (code, ...renderedTexts) => {
	const blocks = parse(code).nodeList.map(node => (node.type === 'psblock' ? node.renderedText : node.raw));
	expect(blocks).toStrictEqual(renderedTexts);
});

test.each([
	['<?php', [['psblock', 0, '<?php']]],
	[
		'a<?php',
		[
			['text', 0, 'a'],
			['psblock', 1, '<?php'],
		],
	],
	[
		'<p><?php',
		[
			['starttag', 0, '<p>'],
			['psblock', 3, '<?php'],
		],
	],
	[
		'<p><?= $a',
		[
			['starttag', 0, '<p>'],
			['psblock', 3, '<?= $a'],
		],
	],
])('a block that the file ends in: %s', (code, expected) => {
	expect(parse(code).nodeList.map(({ type, offset, raw }) => [type, offset, raw])).toStrictEqual(expected);
});
