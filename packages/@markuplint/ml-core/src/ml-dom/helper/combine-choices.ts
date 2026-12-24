/**
 * The ways to take one of the choices of each part, one after the other.
 *
 * The choices multiply. Past the limit the ways are only so many that each choice is in one of them: the first of every
 * part, the second of every part, and so on. Each is a way that they can be taken, so what is wrong in one is wrong, but not
 * every combination of the choices is there.
 *
 * @template N - The type of what a choice has
 * @param parts - The choices of each part, one at least
 * @param limit - How many ways there are at most, unless a part has more choices
 * @returns The ways
 */
export function combineChoices<N>(parts: readonly (readonly (readonly N[])[])[], limit: number): N[][] {
	let combinations = 1;
	let mostChoices = 1;
	for (const choices of parts) {
		combinations = Math.min(combinations * choices.length, limit + 1);
		mostChoices = Math.max(mostChoices, choices.length);
	}

	if (combinations > limit) {
		return Array.from({ length: mostChoices }, (_, index) =>
			parts.flatMap(choices => choices[index % choices.length]!),
		);
	}

	let ways: N[][] = [[]];
	for (const choices of parts) {
		if (choices.length === 1) {
			for (const way of ways) {
				way.push(...choices[0]!);
			}
		} else {
			ways = ways.flatMap(way => choices.map(choice => [...way, ...choice]));
		}
	}
	return ways;
}
