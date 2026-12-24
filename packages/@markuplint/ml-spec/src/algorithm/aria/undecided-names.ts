/**
 * @module
 *
 * The role of an element and its accessible name each depend on the other. The spec data gives a `section` its role by
 * whether it has a name (`:aria(has name)`), and the computation of a name asks the role of every element that it reads:
 * whether its name comes from its content, whether it is an embedded control, whether it is presentational.
 *
 * The name comes first. For the role that the computation of a name asks, no name is decided: `:aria()` of
 * `@markuplint/selector` reads {@link areNamesUndecided} and does not ask for the name, so the condition is not met and
 * the role is the one that the spec data gives without it. So the computation of a name never starts another one. It
 * loses nothing by that: the roles that a condition on the name decides between answer the three questions in the same
 * way, and none of them is a parent that another role requires (`undecided-names.spec.ts` holds the spec data to it).
 * One difference is left: in ARIA 1.3, an `aside` without a name may be `generic`, through which a descendant is an
 * accessibility child of an element outside it. A descendant whose role needs that parent keeps its role, and so its
 * name from content, though the `aside` has a name.
 *
 * The state is of the module, as the condition is evaluated by the element (`Element#matches`), far from the function
 * that asks for the role.
 */

let depth = 0;

/**
 * Leaves every name undecided while `read` runs, which must not be asynchronous.
 *
 * @template T - What is read
 * @param read - Reads the roles of elements
 * @returns What `read` returns
 */
export function withNamesUndecided<T>(read: () => T): T {
	depth++;
	try {
		return read();
	} finally {
		depth--;
	}
}

/**
 * Whether a condition on the accessible name of an element is not to be decided now. What is computed of an element at
 * such a time must not be kept as what the element has.
 *
 * @returns `true` while {@link withNamesUndecided} runs
 */
export function areNamesUndecided(): boolean {
	return depth > 0;
}
