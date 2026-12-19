import specs from '@markuplint/html-spec';
import { test, expect } from 'vitest';

/**
 * `isNothingContentModel` of `@markuplint/ml-spec`, which this rule reads, names the elements whose content model is
 * nothing by hand. When the data gains another palpable one, this fails, so that the list is checked. Only plain names
 * are compared: an element whose palpable entry is a selector (`input:not([type=hidden])`) is not matched here.
 */
test('the palpable elements of the bundled data whose content model is nothing are void or named by isNothingContentModel', () => {
	const palpable = specs.def['#contentModels']['#palpable'] ?? [];
	const names = specs.specs
		.filter(spec => spec.contentModel?.contents === false && palpable.includes(spec.name))
		.map(spec => spec.name);
	expect(names).toStrictEqual(['embed', 'fencedframe', 'iframe', 'img']);
});
