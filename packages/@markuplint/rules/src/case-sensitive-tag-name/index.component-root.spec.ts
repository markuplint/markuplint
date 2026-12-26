import { mlRuleTest } from 'markuplint';
import { expect, test } from 'vitest';

import rule from './index.js';

// Vue alone of the languages of components has names of HTML whose case does not count.
test('[case-sensitive-tag-name-023] an element of SVG at the root of a component of Vue has the case of SVG', async () => {
	const { violations } = await mlRuleTest(rule, '<template><linearGradient></linearGradient></template>', {
		parser: { '.*': '@markuplint/vue-parser' },
	});
	expect(violations).toStrictEqual([]);
});
