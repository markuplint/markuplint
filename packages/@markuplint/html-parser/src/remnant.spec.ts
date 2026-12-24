import { describe, test, expect } from 'vitest';

import { parser } from './index.js';

const nodesOf = (code: string) =>
	parser
		.parse(code)
		.nodeList.filter(node => node.raw !== '')
		.map(node => `${node.type} ${node.raw}`);

// The tree construction drops these, but they are written in the source, so the node list has them
describe('what the tree has no node for', () => {
	test.each([
		['script', 'endtag </script>'],
		['style', 'endtag </style>'],
		['xmp', 'text x'],
	])('is a node before `%s`', (name, content) => {
		expect(nodesOf(`</i><${name}>x</${name}>\n<html>`).slice(0, 3)).toStrictEqual([
			'invalid </i>',
			`starttag <${name}>`,
			content,
		]);
		expect(nodesOf(`<html>  <${name}></${name}>`).slice(0, 3)).toStrictEqual([
			'starttag <html>',
			'text   ',
			`starttag <${name}>`,
		]);
	});

	test('is a node when the tree has no other', () => {
		expect(nodesOf('</i>')).toStrictEqual(['invalid </i>']);
		expect(nodesOf('</i></b>')).toStrictEqual(['invalid </i>', 'invalid </b>']);
	});

	// They are elements of the page that has the fragment in a `frameset`, or in the place of its `body`
	test.each([
		['<frame>', []],
		['<html/>', ['starttag <html/>']],
		['</i><frame>', ['invalid </i>']],
		['<frameset></frameset>', []],
	])('is no node when it is a `frame` or a `frameset` at the top of a fragment: %s', (code, nodes) => {
		expect(nodesOf(code)).toStrictEqual(nodes);
	});

	test('is not a node when it is the content of `script`', () => {
		expect(nodesOf('<script></i> </script>')).toStrictEqual(['starttag <script>', 'endtag </script>']);
	});
});
