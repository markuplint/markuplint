import { expect, test } from 'vitest';

import { parser } from './index.js';

// The content of a raw-text element is the source between the tags, which a rule reads there
test.each(['<script>{"a":1}</script>', '<style>a{}</style>', '<script></script>'])(
	'the HTML parser says nothing of the text that %s renders',
	source => {
		const node = parser.parse(source).nodeList.find(node => node.type === 'starttag');
		expect(node?.type === 'starttag' ? node.renderedRawText : null).toBeUndefined();
	},
);
