/**
 * Finds where a condition starts to hold in a list that is sorted by it, without reading the whole list.
 *
 * @param length - The length of the list
 * @param holds - Whether it holds for the element at an index. When it does, it holds for every one after it as well
 * @returns The index of the first element that it holds for, or the length of the list when there is none
 */
export function findFirstIndex(length: number, holds: (index: number) => boolean): number {
	let low = 0;
	let high = length;
	while (low < high) {
		const middle = Math.floor((low + high) / 2);
		if (holds(middle)) {
			high = middle;
		} else {
			low = middle + 1;
		}
	}
	return low;
}
