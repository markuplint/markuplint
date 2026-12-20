import type { Element } from '@markuplint/ml-core';

import { isAttrUnknown } from '../helpers.js';

/**
 * Whether the markup does not tell the `colspan` or the `rowspan` of a cell: a written one that is not known
 * (`isAttrUnknown`: a value known only when it is rendered, a prop that a component may take for itself, one that a
 * spread may override), or one that is not written and that code may set (`MLElement#attributeMayBeSetByCode`), as
 * the default of `1` would be taken. The slot grid (`Grid`) reads every span as it is written, so a rule that judges
 * a table by it does not judge one with such a cell.
 *
 * @param cell - A `th` or `td` element
 * @returns `true` if either span is not known
 */
export function hasUnknownSpan(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	cell: Element<boolean>,
): boolean {
	return ['colspan', 'rowspan'].some(name => {
		const attr = cell.getAttributeNode(name);
		return attr ? isAttrUnknown(attr) : cell.attributeMayBeSetByCode(name);
	});
}
