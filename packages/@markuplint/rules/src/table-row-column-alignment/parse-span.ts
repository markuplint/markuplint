import { parseNonNegativeInteger } from '@markuplint/ml-spec';

/**
 * HTML LS [§4.9.12.1 *Forming a table*](https://html.spec.whatwg.org/multipage/tables.html#forming-a-table)
 * Step 8 clamps `colspan` to the range 1–1000.
 */
const MAX_COLSPAN = 1000;

/**
 * HTML LS [§4.9.12.1 *Forming a table*](https://html.spec.whatwg.org/multipage/tables.html#forming-a-table)
 * Step 9 clamps `rowspan` to the range 0–65534.
 */
const MAX_ROWSPAN = 65_534;

/**
 * Parses a `colspan` attribute, or the `span` of a `<col>` or a `<colgroup>`.
 *
 * @param value - The raw attribute value.
 * @returns The effective span.
 */
export function parseColspan(value: string | null | undefined) {
	return parseSpan(value, 1, MAX_COLSPAN);
}

/**
 * Parses a `rowspan` attribute.
 *
 * @param value - The raw attribute value.
 * @returns The effective span, or `Infinity` for `0`: the cell grows downward to the end of its row group (Step 10).
 */
export function parseRowspan(value: string | null | undefined) {
	return parseSpan(value, 0, MAX_ROWSPAN) || Number.POSITIVE_INFINITY;
}

/** A value that is missing or fails to parse is `1`, and a parsed one is clamped to the range that the spec allows. */
function parseSpan(value: string | null | undefined, min: number, max: number) {
	const parsed = value == null ? null : parseNonNegativeInteger(value);
	return parsed === null ? 1 : Math.min(Math.max(parsed, min), max);
}
