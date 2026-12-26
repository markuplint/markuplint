import { compileDirectivePatterns, resolveDirective } from '@markuplint/ml-spec';
import { describe, expect, test } from 'vitest';

import spec from './index.js';

const patterns = compileDirectivePatterns(spec.directivePatterns ?? []);

describe('directivePatterns: the bindings that give the content', () => {
	test.each([
		['bind:innerHTML', 'innerHTML', true, undefined],
		['bind:textContent', 'textContent', undefined, true],
		['bind:innerText', 'innerText', undefined, true],
		['bind:value', 'value', undefined, undefined],
		['bind:innerhtml', 'innerhtml', undefined, undefined],
	])('%s', (name, potentialName, isInnerHTML, isTextContent) => {
		const resolution = resolveDirective(name, patterns);
		expect([
			resolution?.potentialName,
			resolution?.isDynamicValue,
			resolution?.isInnerHTML,
			resolution?.isTextContent,
		]).toStrictEqual([potentialName, true, isInnerHTML, isTextContent]);
	});
});
