export { withOutputOnly, withUnknownTop } from './combinator.js';
export { compareSpecificity } from './compare-specificity.js';
export {
	contentModelFirstChildBase,
	isContentModelFirstChild,
	isInterElementWhitespace,
} from './content-model-first-child.js';
export { matchSelector } from './match-selector.js';
export type { SelectorMatches } from './match-selector.js';
export { createSelector } from './create-selector.js';
export { Selector } from './selector.js';
export type { ExtendedPseudoClass, UnknownMatch } from './selector.js';
export { InvalidSelectorError } from './invalid-selector-error.js';
export { typeNameMatches } from './type-name.js';
export type * from './types.js';
