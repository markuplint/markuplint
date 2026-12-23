interface Location {
	line: number;
	col: number;
	raw: string;
}

/**
 * Finds the characters in the text, a character outside the Basic Multilingual Plane included. A column counts UTF-16
 * code units, as that of every other location does.
 */
export function getLocationFromChars(
	searches: readonly string[],
	text: string,
	currentLine: number,
	currentCol: number,
) {
	const lines = text.split(/\r?\n/);
	const foundLocations: Location[] = [];
	for (const [i, lineText] of lines.entries()) {
		let offset = 0;
		for (const char of lineText) {
			if (searches.includes(char)) {
				const line = i + currentLine;
				const col = i === 0 ? +offset + currentCol : +offset + 1;

				// for debug
				// console.log({ lineText, currentLine, currentCol, char, i, offset, line, col });
				// console.log(`${'_'.repeat(currentCol)}${lineText}`);
				// console.log(`${'_'.repeat(col)}${char}`);

				foundLocations.push({
					line,
					col,
					raw: char,
				});
			}
			offset += char.length;
		}
	}
	return foundLocations;
}
