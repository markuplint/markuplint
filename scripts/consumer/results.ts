/** What markuplint prints of a violation with `--format JSON`. */
interface Violation {
	readonly filePath: string;
	readonly ruleId: string;
	readonly severity: string;
	readonly line: number;
	readonly message: string;
}

/**
 * The violations in the output of markuplint that are errors, and all that say that something was not found: a rule or a
 * plugin that is not found is a warning.
 *
 * @param output - What `--format JSON` prints
 * @returns The violations, in the form that {@link import('./cases.ts').Case.violations} has
 * @throws When the output is not JSON, as when markuplint ended early
 */
export function violationsIn(output: string): readonly string[] {
	return (JSON.parse(output) as readonly Violation[])
		.filter(({ severity, ruleId }) => severity === 'error' || ruleId === 'config-error')
		.map(({ filePath, ruleId, line, message }) =>
			[filePath.split(/[/\\]/).at(-1), ruleId, ruleId === 'config-error' ? message : line].join(' '),
		);
}

/**
 * The components in the file that `pretenders` writes.
 *
 * @param text - The text of the file
 * @returns The name of each component, and the element that it is
 */
export function componentsIn(text: string): readonly string[] {
	const { data } = JSON.parse(text) as {
		readonly data: readonly { readonly selector: string; readonly as: string | { readonly element: string } }[];
	};
	return data.map(({ selector, as }) => `${selector} ${typeof as === 'string' ? as : as.element}`);
}

/**
 * Says how what was found differs from what is to be found. The order does not count.
 *
 * @param what - What was run
 * @param expected - What is to be found
 * @param find - Finds it. What it throws is a difference
 * @returns The difference, or nothing
 */
export function compare(what: string, expected: readonly string[], find: () => readonly string[]): readonly string[] {
	let found: readonly string[];
	try {
		found = find();
	} catch (error) {
		return [`${what}: ${String(error)}`];
	}
	const [a, b] = [expected, found].map(list => list.toSorted().join('\n'));
	return a === b ? [] : [`${what} found:\n${b}\nand not:\n${a}`];
}
