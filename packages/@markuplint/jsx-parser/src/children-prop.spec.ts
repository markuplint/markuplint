import { expect, test } from 'vitest';

import { parser } from './index.js';

test('what is written in a component is its prop `children`', () => {
	expect(parser.hasChildrenProp).toBe(true);
});
