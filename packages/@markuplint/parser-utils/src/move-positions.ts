/** How far positions move */
export type Movement = {
	readonly offset: number;
	readonly line: number;
	readonly col: number;
	/** The line that the code starts on, before the move. The columns move only for a position on it. */
	readonly firstLine: number;
};

/**
 * Moves every position found in `value` later, in place: from where a code of its own starts to where it starts in
 * the source that it is a part of.
 *
 * A token (`offset`, `line`, `col`) and a parse error (`startOffset` … `endCol`)
 * are recognised by their keys, whatever plain object carries them, so it is only
 * safe on what the parser itself produced (the node list and the parse errors); an
 * instance of a class is not entered. A token that several nodes refer to is moved once.
 *
 * @param value - A node list, a node, a token or a list of parse errors
 * @param movement - How far the positions move
 */
export function movePositions(value: unknown, movement: Movement): void {
	walk(value, movement, new WeakSet());
}

function walk(value: unknown, movement: Movement, seen: WeakSet<object>): void {
	if (typeof value !== 'object' || value === null || seen.has(value)) {
		return;
	}
	seen.add(value);

	if (Array.isArray(value)) {
		for (const item of value) {
			walk(item, movement, seen);
		}
		return;
	}

	// A node and a token are plain objects; an instance of a class is state that something else holds
	const prototype = Object.getPrototypeOf(value) as unknown;
	if (prototype !== Object.prototype && prototype !== null) {
		return;
	}

	const record = value as Record<string, unknown>;
	move(record, 'offset', 'line', 'col', movement);
	move(record, 'startOffset', 'startLine', 'startCol', movement);
	move(record, 'endOffset', 'endLine', 'endCol', movement);

	for (const child of Object.values(record)) {
		walk(child, movement, seen);
	}
}

function move(record: Record<string, unknown>, offsetKey: string, lineKey: string, colKey: string, movement: Movement) {
	const { [offsetKey]: offset, [lineKey]: line, [colKey]: col } = record;
	if (typeof offset !== 'number' || typeof line !== 'number' || typeof col !== 'number') {
		return;
	}
	record[offsetKey] = offset + movement.offset;
	record[lineKey] = line + movement.line;
	if (line === movement.firstLine) {
		record[colKey] = col + movement.col;
	}
}
