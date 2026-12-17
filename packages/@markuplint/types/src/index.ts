/**
 * @module @markuplint/types
 *
 * Provides type checking utilities for HTML attribute values,
 * CSS syntax validation, and custom type definitions used by markuplint rules.
 */

export * from './whatwg/is-custom-element-name.js';
export * from './whatwg/check-link-type.js';
export { specifiesSourceSizeAuto } from './whatwg/source-size-list.js';
export * from './check.js';
export * from './check-base.js';
export { getCandidate } from './get-candidate.js';
export { checkPattern } from './pattern.js';
export { compareClockValues } from './w3c/check-smil-timing.js';
export type * from './types.js';
