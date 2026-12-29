import { expect, test } from 'vitest';

import { createUnknownElement, UNKNOWN_ELEMENT_NAME } from './unknown-element.js';

test('an unknown element is a component that is not written', () => {
	const token = { uuid: 'a', raw: '', offset: 3, line: 1, col: 4 };
	const position = { depth: 1, namespace: 'http://www.w3.org/1999/xhtml', parentNodeUuid: 'b' } as const;
	expect(createUnknownElement(token, position)).toStrictEqual({
		...token,
		...position,
		type: 'starttag',
		nodeName: UNKNOWN_ELEMENT_NAME,
		elementType: 'authored',
		attributes: [],
		childNodes: [],
		blockBehavior: null,
		pairNodeUuid: null,
		tagOpenChar: '',
		tagCloseChar: '',
		isGhost: true,
		isFragment: false,
	});
});
