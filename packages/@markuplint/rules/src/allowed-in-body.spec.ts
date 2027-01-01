import specs from '@markuplint/html-spec';
import { createSelector } from '@markuplint/selector';
import { createJSDOMElement } from '@markuplint/test-tools';
import { ALLOWED_LINK_TYPE_MICROFORMATS, DEF_LINK_TYPE_PROPOSALS, DEF_LINK_TYPE_WHATWG } from '@markuplint/types';
import { test, expect } from 'vitest';

/*
 * `:allowed-in-body` of `@markuplint/selector`, which the content models read, and the `link-types` rule, which reads the
 * table of `@markuplint/types`, say which keywords are body-ok each on their own. They are held to each other here.
 */

function isAllowedInBody(keyword: string) {
	const el = createJSDOMElement(`<link rel="${keyword}">`);
	return createSelector('link:allowed-in-body', specs).match(el) !== false;
}

test.each([...DEF_LINK_TYPE_WHATWG, ...DEF_LINK_TYPE_PROPOSALS])(
	'$keyword is body-ok as the table of link types says',
	({ keyword, bodyOk }) => {
		expect(isAllowedInBody(keyword)).toBe(bodyOk === 'Yes');
	},
);

// The registry of extension keywords has no body-ok column, so none of them is (`pingback` and others are in both tables)
test('no keyword of the registry alone is body-ok', () => {
	const defined = new Set(DEF_LINK_TYPE_WHATWG.map(def => def.keyword));
	const allowed = ALLOWED_LINK_TYPE_MICROFORMATS.filter(
		def => !defined.has(def.keyword) && isAllowedInBody(def.keyword),
	);
	expect(allowed).toStrictEqual([]);
});
