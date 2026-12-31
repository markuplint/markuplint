/**
 * Specification foundation layer for markuplint.
 *
 * Type definitions, W3C specification algorithms (WAI-ARIA, HTML-AAM, AccName,
 * HTML content models), and JSON schemas live together in this single package
 * by design. Separating the "static schemas" from the "computing algorithms"
 * was considered and rejected: the algorithms are integral parts of the
 * specifications themselves — HTML elements define implicit ARIA roles, the
 * ARIA algorithms reference HTML semantics, and test cases validate
 * cross-specification behavior — so a split would create an artificial
 * boundary with no runtime benefit.
 *
 * The accessible name computation (`getAccname`) is implemented in-house with
 * no external dependency; this is intentional.
 *
 * Versioning policy: the schemas and spec data structures are not part of
 * markuplint's public API surface. Changes to schemas, generated types, or
 * algorithm behavior are released as minor versions.
 *
 * Several module-level caches (element spec lookup, namespace resolution,
 * version-resolved ARIA, allowed child roles, content-model category tables) are intentionally
 * never invalidated: spec data is immutable after merging and a lint run uses
 * a single configuration. Long-running embedders (e.g. language servers)
 * should be aware that spec data is cached at first access for the process
 * lifetime.
 *
 * @module @markuplint/ml-spec
 */

export { getAttrSpecs as getAttrSpecsByNames } from './utils/get-attr-specs-spec.js';
export * from './utils/aria-version.js';

// Constants
export { EMBEDDED_CONTROL_ROLES, LABELABLE_ELEMENTS, isNativeEmbeddedControl } from './const/index.js';

// ARIA algorithms
export * from './algorithm/aria/accname/index.js';
export * from './algorithm/aria/accname-computation.js';
export * from './algorithm/aria/get-computed-aria-props.js';
export * from './algorithm/aria/get-computed-role.js';
export * from './algorithm/aria/get-explicit-role.js';
export * from './algorithm/aria/get-implicit-role.js';
export * from './algorithm/aria/get-permitted-roles.js';
export { hasRequiredOwnedElement, isRequiredOwnedElement } from './algorithm/aria/has-required-owned-elements.js';
export * from './algorithm/aria/implicit-value.js';
export * from './algorithm/aria/is-aria-true.js';
export * from './algorithm/aria/is-exposed.js';
export * from './algorithm/aria/is-role-unknown.js';
export { mayMatchContextRole } from './algorithm/aria/matches-context-role.js';
export * from './algorithm/aria/aria-owns.js';
export * from './algorithm/aria/aria-specs.js';
export * from './algorithm/aria/get-aria.js';
export * from './algorithm/aria/get-role-spec.js';
export * from './algorithm/aria/is-presentational.js';
export * from './algorithm/aria/is-unchecked-by-markup.js';
export * from './algorithm/aria/is-valid-aria-value.js';
export * from './algorithm/aria/required-state.js';

// DOM algorithms
export { hasElementOfUnknownId, labelledbyMayReferToUnknownId } from './algorithm/dom/has-unknown-id.js';
export { hasUnrenderedChildren } from './algorithm/dom/has-unrendered-children.js';
export * from './algorithm/dom/tree-boundary.js';
export { isHiddenFromName } from './algorithm/aria/accname/is-hidden-from-name.js';
export { hasClosedText } from './algorithm/dom/is-closed-by-markup.js';
export { isHiddenByMarkup } from './algorithm/dom/is-hidden-by-markup.js';
export { isInvisibleByStyle } from './algorithm/dom/inline-style.js';

// HTML algorithms
export * from './algorithm/html/get-content-model.js';
export * from './algorithm/html/get-labelable-state.js';
export * from './algorithm/html/may-be-focusable.js';
export * from './algorithm/html/content-model-category-to-tag-names.js';
export * from './algorithm/html/get-selectors-by-content-model-category.js';
export * from './algorithm/html/is-nothing-content-model.js';
export * from './algorithm/html/is-palpable-elements.js';
export * from './algorithm/html/has-no-character-reference.js';
export * from './algorithm/html/is-void-element.js';
export { getSelectDisplaySize, parseNonNegativeInteger } from './algorithm/html/select-display-size.js';
export {
	getComputedHeadingLevel,
	getComputedHeadingOffset,
	getPossibleHeadingLevelPairs,
	getPossibleHeadingLevels,
} from './algorithm/html/computed-heading-level.js';
export type { PossibleHeadingLevelsOptions } from './algorithm/html/computed-heading-level.js';

// Shared utilities
export { answerForAnyName, hasNameOrAssumed, memoizeAnswer } from './utils/answer-memo.js';
export * from './utils/get-attr-specs.js';
export * from './utils/match-state.js';
export * from './utils/selector-attr-names.js';
export * from './utils/get-spec.js';
export * from './utils/get-spec-by-tag-name.js';
export * from './utils/schema-to-spec.js';
export * from './utils/resolve-namespace.js';
export * from './utils/validate-aria-version.js';
export * from './utils/directive-resolver.js';
export * from './utils/is-conditional-attribute-type.js';

// Type definitions
export * from './types/index.js';
export * from './types/aria.js';
export * from './types/attributes.js';
export * from './types/permitted-structures.js';
