import { describe, expect, test, vi } from 'vitest';

import { createPretenderFinder } from './pretender-finder.js';

/** What the copy is for: `element-name-and-role.spec.ts` */
describe('a copy of the document', () => {
	test('is not made for names, attributes and combinators', () => {
		const pretendInCopy = vi.fn<() => void>();
		createPretenderFinder(
			[
				{ selector: 'Foo', as: 'p' },
				{ selector: 'Foo[bar="a"] > Baz, .qux', as: 'p' },
			],
			pretendInCopy,
		);
		expect(pretendInCopy).not.toHaveBeenCalled();
	});

	test('is made once when a selector has a pseudo-class', () => {
		const pretendInCopy = vi.fn<() => void>();
		createPretenderFinder(
			[
				{ selector: 'Foo:role(button)', as: 'p' },
				{ selector: 'Foo:has(> img)', as: 'p' },
			],
			pretendInCopy,
		);
		expect(pretendInCopy).toHaveBeenCalledOnce();
	});
});
