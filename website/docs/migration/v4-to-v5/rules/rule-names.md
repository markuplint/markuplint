---
sidebar_position: 0
title: 'Renames and splits'
---

# Rule renames and splits

This page lists every rule of the last stable v4 (`v4.18.3`) that was renamed or split. If the format of a rule's options changed too, the rule has its own page in this section. For the ARIA version and the options of `wai-aria`, see [ARIA](/docs/migration/v4-to-v5/aria).

v5 reorganizes the built-in rules. Many rule names now start with a verb prefix (`no-`, `require-`), each independent check is a rule of its own, and rules have metadata about spec conformance. The 38 built-in rules of v4 become 112 in v5: 12 were renamed, 10 were split, `wai-aria` became 21 independent rules, and the rest are new checks that v4 didn't have.

Old names that were renamed or split still work as aliases: Markuplint reports a deprecation warning and expands your config to the new rules. The aliases will be removed in v6. Rules whose name **did not change** have no alias, even if some of their checks moved to another rule. See [Checks you must add yourself](#known-migration-gap).

## Categories

v4 used five categories (`validation`, `a11y`, `naming-convention`, `maintainability`, `style`). v5 uses nine, taken from `category` in each rule's `meta.ts`. They only group the rules on the rules index and do not appear in config files.

| Category          | What it covers                                      |
| ----------------- | --------------------------------------------------- |
| `syntax`          | Conformance at the parsing level                    |
| `structure`       | Content model, ancestors, doctype, table model      |
| `attributes`      | Attribute name/value conformance                    |
| `references`      | ID and fragment references                          |
| `forms`           | Form-control checks                                 |
| `a11y`            | ARIA and accessibility                              |
| `style`           | Opinionated formatting/naming                       |
| `maintainability` | Maintainability of the markup                       |
| `compat`          | browserslist × BCD, experimental/non-standard flags |

`naming-convention`, which only had `class-naming`, is merged into `style`.

## 1:1 renames

These 12 rules of stable v4 only changed their names:

| Old name (v4)               | New name                   |
| --------------------------- | -------------------------- |
| `attr-duplication`          | `no-duplicate-attr`        |
| `id-duplication`            | `no-duplicate-id`          |
| `required-attr`             | `require-attr`             |
| `required-element`          | `require-element`          |
| `ineffective-attr`          | `no-ineffective-attr`      |
| `end-tag`                   | `require-end-tag`          |
| `disallowed-element`        | `no-restricted-element`    |
| `heading-levels`            | `no-skipped-heading-level` |
| `neighbor-popovers`         | `require-adjacent-popover` |
| `no-hard-code-id`           | `no-hardcoded-id`          |
| `no-use-event-handler-attr` | `no-event-handler-attr`    |
| `use-list`                  | `no-pseudo-list`           |

`require-attr` still matches `{ name, value }` as `required-attr` did. See [Scope changes](#scope-changes).

## Splits

These 10 rules of stable v4 were split. You can configure each new rule independently.

| Old name (v4)                 | Split into                         | What each checks                                                                                                 |
| ----------------------------- | ---------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `invalid-attr`                | `no-unknown-attr`                  | Name not defined by the spec                                                                                     |
|                               | `no-disallowed-attr`               | Name defined but disallowed here (`noUse`, unmet condition, `is` on an autonomous custom element)                |
|                               | `no-invalid-attr-value`            | Value type/grammar                                                                                               |
|                               | `no-restricted-attr`               | User `disallowAttrs` only. Omitted from the alias unless `disallowAttrs` was set                                 |
| `doctype`                     | `require-doctype`                  | Missing DOCTYPE                                                                                                  |
|                               | `no-obsolete-doctype`              | Legacy public/system identifier (`about:legacy-compat` still allowed). Omitted if `denyObsoleteType` was `false` |
| `character-reference`         | `no-malformed-character-reference` | Malformed character references                                                                                   |
|                               | `no-unescaped-char`                | Unescaped `<` / ambiguous `&`                                                                                    |
| `deprecated-attr`             | `no-obsolete-attr`                 | HTML LS obsolete attributes (`error`)                                                                            |
|                               | `no-deprecated-attr`               | Deprecated attributes of the specifications/BCD (`warning`)                                                      |
| `deprecated-element`          | `no-obsolete-element`              | Obsolete elements (`error`)                                                                                      |
|                               | `no-deprecated-element`            | Deprecated elements (`warning`)                                                                                  |
| `landmark-roles`              | `no-nested-top-level-landmark`     | Nested `banner` / `main` / `contentinfo` (`ignoreRoles` carried over)                                            |
|                               | `require-landmark-label`           | Duplicate landmark without an accessible name. Omitted if `labelEachArea` was `false`                            |
| `no-refer-to-non-existent-id` | `no-refer-to-non-existent-id`      | `DOMID` / ARIA ID-reference (name unchanged, [no alias](#known-migration-gap))                                   |
|                               | `no-broken-fragment-link`          | `a[href]` / `area[href]` fragment (`fragmentRefersNameAttr` moved here)                                          |
| `permitted-contents`          | `permitted-contents`               | Child content model (name unchanged, [no alias](#known-migration-gap))                                           |
|                               | `no-disallowed-ancestor`           | `forbiddenAncestors`                                                                                             |
|                               | `require-ancestor`                 | `descendantOf`                                                                                                   |
|                               | `no-duplicate-sibling-attr`        | Sibling-unique attributes (e.g. `track[default]`)                                                                |
| `required-h1`                 | `require-h1`                       | Missing `<h1>`                                                                                                   |
|                               | `no-duplicate-h1`                  | Duplicate `<h1>`. Omitted if `expected-once` was `false`                                                         |
| `table-row-column-alignment`  | `no-table-cell-overlap`            | Cell overlap (`error`)                                                                                           |
|                               | `no-table-span-overflow`           | Span past row-group/table (`error`)                                                                              |
|                               | `no-empty-table-track`             | Row/column with no anchored cell (`error`)                                                                       |
|                               | `consistent-table-row-length`      | Uneven column count (`warning`)                                                                                  |

Of the four rules that replace `invalid-attr`, the three that check against the spec ignore `aria-*` and `role`. The ARIA rules check those.

### Splits that depend on the old options {#option-routed-splits}

For most splits, the alias copies the old setting to every new rule. These are the exceptions:

- `doctype`: `no-obsolete-doctype` is left out if `denyObsoleteType` was `false`.
- `landmark-roles`: `require-landmark-label` is left out if `labelEachArea` was `false`.
- `required-h1`: `no-duplicate-h1` is left out if `expected-once` was `false`.
- `invalid-attr`: `no-restricted-attr` is added only if `disallowAttrs` was set. For which rule takes which option, see [`invalid-attr`](/docs/migration/v4-to-v5/rules/invalid-attr).

The alias does this automatically. Do the same when you rewrite your config by hand.

## New in v5 (no v4 equivalent)

v4 had no rule for these checks, so there is nothing to migrate. The presets enable some of them (see [Preset changes](#preset-changes)).

`attr-order`, `form-attr-references-form`, `head-element-order`, `input-list-references-datalist`, `itemprop-requires-itemscope`, `label-for-references-labelable`, `label-no-multiple-controls`, `link-types`, `map-id-name-match`, `meta-charset-position`, `meter-value-bounds`, `no-always-matching-source`, `no-aria-hidden-on-hidden-until-found`, `no-content-after-body`, `no-duplicate-autofocus`, `no-duplicate-visible-main`, `no-experimental-features`, `no-extra-selected-options`, `no-input-file-value`, `no-mismatched-aspect-ratio`, `no-mixed-srcset-descriptors`, `no-nonstandard-features`, `no-redundant-accessible-name`, `no-stray-head-or-body-tag`, `no-stray-start-tag-or-doctype`, `no-unclosed-element-at-eof`, `no-unpaired-srcset-sizes`, `no-unsupported-browser-features`, `progress-value-bounds`, `require-dialog-autofocus`, `sizes-auto-requires-lazy-loading`, `usemap-references-map`, `valid-importmap`, `valid-speculation-rules`.

`label-no-multiple-controls` is a new rule name, but in v4 its check was part of `label-has-control`. See [Checks you must add yourself](#known-migration-gap).

Two ARIA rules, `require-parent-role` and `tab-requires-tabpanel`, are also new, because v4 `wai-aria` didn't have these checks. The `wai-aria` alias still expands to them. See [ARIA](/docs/migration/v4-to-v5/aria).

## Deletions

`wai-aria` is the only built-in rule of v4 that is removed. Until v6, its alias expands to the 21 rules that replace it.

## Scope changes

- `require-attr`: same scope as `required-attr` in v4, including `{ name, value }` patterns.
- `label-has-control`: only reports a `<label>` with no associated control. `label-no-multiple-controls` reports a second descendant control.

## Checks you must add yourself {#known-migration-gap}

:::danger
The rules in this table still exist under the same name, so you get **no deprecation warning**. If your config enables only these rules without a preset, the checks that moved to a new rule no longer run.
:::

| Rule you already use          | Rules you must add                                                        |
| ----------------------------- | ------------------------------------------------------------------------- |
| `permitted-contents`          | `no-disallowed-ancestor`, `require-ancestor`, `no-duplicate-sibling-attr` |
| `no-refer-to-non-existent-id` | `no-broken-fragment-link`                                                 |
| `label-has-control`           | `label-no-multiple-controls`                                              |

If you use presets, `markuplint:html-standard` already enables `label-no-multiple-controls` and the three rules split from `permitted-contents`. `markuplint:a11y` enables `no-broken-fragment-link` and `label-has-control`. `markuplint:recommended` extends both.

A check is still missing if you extend only one of these presets:

- `markuplint:html-standard` enables `no-refer-to-non-existent-id` but not `no-broken-fragment-link`, which is only in `a11y`.
- `markuplint:a11y` does not enable `label-no-multiple-controls`, which is only in `html-standard`. In v4, `a11y` ran that check as part of `label-has-control`.

## Severity changes

These are the default severities. In v4, a rule was `error` unless it set `defaultSeverity`.

| Rule                                                                        | v4                                                    | v5        |
| --------------------------------------------------------------------------- | ----------------------------------------------------- | --------- |
| `no-table-cell-overlap` / `no-table-span-overflow` / `no-empty-table-track` | `warning` (as `table-row-column-alignment`)           | `error`   |
| `consistent-table-row-length`                                               | `warning` (same rule as above)                        | `warning` |
| `no-duplicate-dt`                                                           | `error`                                               | `warning` |
| `no-obsolete-attr` / `no-obsolete-element`                                  | `error` (as `deprecated-attr` / `deprecated-element`) | `error`   |
| `no-deprecated-attr` / `no-deprecated-element`                              | `error` (same rules as above)                         | `warning` |
| `no-broken-fragment-link`                                                   | `error` (as part of `no-refer-to-non-existent-id`)    | `warning` |
| `require-h1` / `no-duplicate-h1`                                            | `error` (as `required-h1`)                            | `warning` |
| `require-adjacent-popover`                                                  | `error` (as `neighbor-popovers`)                      | `warning` |

`no-consecutive-br` stays `warning`, because it also reports legitimate line breaks.

:::caution
The three table-model rules that are now `error` can fail your CI on markup that only caused warnings in v4.
:::

## Preset changes

- `markuplint:code-styles` was empty in v4. It now enables `case-sensitive-attr-name` and `case-sensitive-tag-name`.
- `markuplint:security` was empty in v4. It now enables `no-event-handler-attr`.
- `markuplint:compat` is new. It enables `no-unsupported-browser-features` and `no-nonstandard-features`, and `markuplint:recommended` extends it. `no-experimental-features` stays opt-in.
- `markuplint:performance` now also enables `head-element-order` and `no-mismatched-aspect-ratio`. Its `nodeRules` (charset, `defer`, img dimensions, iframe `loading`) check the same things as before.
- `markuplint:html-standard` no longer enables `no-duplicate-dt` and `no-ineffective-attr`, which were on in v4. It now enables `no-unknown-attr`, `no-disallowed-attr` and `no-invalid-attr-value`. (v4's `html-standard` did not include `invalid-attr`.) It also adds many new checks of MUST requirements: parse structure, srcset, forms, `itemprop-requires-itemscope`, and the rules split from `permitted-contents`.
- `markuplint:a11y` still covers what `wai-aria` checked, now as named groups. This includes checks that were off by default in v4 `wai-aria`, and two checks that it didn't have. See [ARIA](/docs/migration/v4-to-v5/aria).
- `no-refer-to-non-existent-id` and `no-duplicate-id` are still in both `a11y` and `html-standard`.
- `markuplint:recommended` still extends code-styles, html-standard, a11y, performance, security and rdfa. It now also extends compat.

These rules are intentionally not in any preset: `attr-order`, `attr-value-quotes`, `class-naming`, `no-boolean-attr-value`, `no-default-value`, `no-empty-palpable-content`, `no-duplicate-dt`, `no-ineffective-attr`, `no-experimental-features`.
