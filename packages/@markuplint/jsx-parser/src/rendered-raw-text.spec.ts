import { expect, test } from 'vitest';

import { parser } from './parser.js';

function firstStartTag(source: string) {
	const [node] = parser.parse(source).nodeList;
	if (node?.type !== 'starttag') {
		throw new Error(`The first node of ${source} is not a start tag`);
	}
	return node;
}

// A JSX child is text, an expression or an element (https://react.github.io/jsx/#prod-JSXChild)
test.each([
	['<script type="importmap">{JSON.stringify(map)}</script>', null],
	['<script>{`a${b}`}</script>', null],
	['<style>{css}</style>', null],
	['<script><b>x</b></script>', null],
	['<script>{/x/}</script>', null],
	[`<script type="importmap">{'{"imports":{}}'}</script>`, '{"imports":{}}'],
	['<script>{`{"a":1}`}</script>', '{"a":1}'],
	['<script>a{1}{true}{null}{/* c */}b</script>', 'a1b'],
	['<script>a &amp; b</script>', 'a & b'],
	['<script>\n  a\n\n  b  \n</script>', 'a b'],
	['<script>a\t</script>', 'a '],
	['<script>\r\n  a\r\n  b\r\n</script>', 'a b'],
	['<script>a\rb</script>', 'a b'],
	['<script>a\t\tb</script>', 'a  b'],
	["<script>{''}</script>", ''],
	['<script><>x</></script>', null],
	['<script>{...x}</script>', null],
	['<script></script>', undefined],
])('the text that the raw text of %s renders', (source, expected) => {
	expect(firstStartTag(source).renderedRawText).toBe(expected);
});
