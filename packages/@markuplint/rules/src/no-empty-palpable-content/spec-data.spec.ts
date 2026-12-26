import specs from '@markuplint/html-spec';
import { test, expect } from 'vitest';

/**
 * This rule asks the data for the content model, and `isNothingContentModel` of `@markuplint/ml-spec`, which names the
 * elements whose content model is nothing by hand, for an element that the data does not tell it of (an `input` in an
 * `svg`). When the data gains another palpable one, this fails, so that the list is brought up to date. Only plain names are compared: an element whose palpable entry is a selector
 * (`input:not([type=hidden])`) is not matched here.
 */
test('the palpable elements of the bundled data whose content model is nothing are void or named by isNothingContentModel', () => {
	const palpable = specs.def['#contentModels']['#palpable'] ?? [];
	const names = specs.specs
		.filter(spec => spec.contentModel?.contents === false && palpable.includes(spec.name))
		.map(spec => spec.name);
	expect(names).toStrictEqual(['embed', 'fencedframe', 'iframe', 'img']);
});
