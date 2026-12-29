import { expect, test } from 'vitest';

import { parser } from './index.js';

test('what is written in a component is no prop', () => {
	expect(parser.hasChildrenProp).toBe(false);
});
