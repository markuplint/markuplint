import { describe, test, expect } from 'vitest';

import { parser } from './index.js';

const nodesOf = (code: string) =>
	parser
		.parse(code)
		.nodeList.filter(node => node.raw !== '')
		.map(node => `${node.type} ${node.raw}`);

// The tree construction drops these, but they are written in the source, so the node list has them
describe('what the tree has no node for', () => {
	test.each(['script', 'style', 'xmp'])('is a node before `%s`', name => {
		expect(nodesOf(`</i><${name}>x</${name}>\n<html>`).slice(0, 3)).toStrictEqual([
			'invalid </i>',
			`starttag <${name}>`,
			`endtag </${name}>`,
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

	// It would be a text, in which each `<` is reported as a character to escape
	test.each(['<frame>', '<html/>', '</i><frame>', '<frameset></frameset>'])(
		'is no node when a start tag is in a source that the tree has no node for: %s',
		code => {
			expect(nodesOf(code)).toStrictEqual([]);
		},
	);

	test('is not a node when it is the content of `script`', () => {
		expect(nodesOf('<script></i> </script>')).toStrictEqual(['starttag <script>', 'endtag </script>']);
	});
});
