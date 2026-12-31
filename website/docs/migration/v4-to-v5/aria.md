---
sidebar_position: 4
title: 'ARIA'
---

# ARIA

v5 adds ARIA 1.3 and makes it the default (v4 used 1.2). The v4 `wai-aria` rule is replaced by 21 independent rules.

## What changed

| Change                                      | Who is affected                                                  |
| ------------------------------------------- | ---------------------------------------------------------------- |
| Default ARIA version `"1.3"`                | Everyone                                                         |
| `generic` elements are skipped in 1.3       | Content that wraps required owned roles in a `<div>` / `<span>`  |
| `<aside>` conditional implicit role in 1.3  | Nested `<aside>`                                                 |
| `image` / `img` role synonym in 1.3         | `role="image"` on elements that permit `img`                     |
| Global `aria-*` prohibited on `none` in 1.3 | `role="none"` / `role="presentation"` with an `aria-*` attribute |
| No `role` where no role is permitted        | Explicit `role` matching the implicit role                       |
| `wai-aria` removed as a rule name           | Any config that named `wai-aria`                                 |

To set the version for all rules, see [Configuration](/docs/migration/v4-to-v5/config#rulecommonsettings). For the list of rules, see [Renames and splits](/docs/migration/v4-to-v5/rules/rule-names).

## ARIA version

The default is `"1.3"`. To keep 1.2:

```json
{
  "ruleCommonSettings": {
    "ariaVersion": "1.2"
  }
}
```

Only `require-accessible-name` and `no-refer-to-non-existent-id` still accept per-rule `options.ariaVersion`. The 21 rules that replace `wai-aria` have no options. Use `ruleCommonSettings.ariaVersion` instead of the v4 `wai-aria` option `options.version`.

## Intervening `generic` elements are skipped (ARIA 1.3) {#generic-role-transparency-aria-13}

Elements whose implicit or explicit role is `generic` (such as a plain `<div>` or `<span>`) are skipped when the rules look for a required parent role or a required child role.

```html
<!-- ARIA 1.2: fails list → listitem. ARIA 1.3: passes. -->
<ul>
  <div>
    <li>item</li>
  </div>
</ul>
```

| Behavior                                          | `1.1` / `1.2` | `1.3` |
| ------------------------------------------------- | ------------- | ----- |
| `generic` skipped when looking for child roles    | No            | Yes   |
| `generic` skipped when looking for a parent role  | No            | Yes   |
| `presentation` / `none` skipped for child roles   | Yes           | Yes   |
| `presentation` / `none` skipped for a parent role | Yes           | Yes   |

## `<aside>` conditional role (ARIA 1.3) {#aside-conditional-role-mapping-aria-13}

- Not a descendant of `<article>`, `<aside>`, `<blockquote>`, `<details>`, `<dialog>`, `<fieldset>`, `<figure>`, `<nav>`, `<section>`, or `<td>` → `complementary`
- Descendant of one of those → `generic`, unless the `<aside>` has an accessible name, in which case it stays `complementary`

`no-nested-top-level-landmark` does not treat `complementary` as a top-level landmark, because a selector cannot tell an `<aside>` whose role is `generic` from one whose role is `complementary`.

## `image` / `img` synonym (ARIA 1.3)

On elements whose permitted roles include `img`, `image` is also accepted (`<embed>`, `<iframe>`). `<img>` already has the implicit role `img`.

```html
<embed src="chart.svg" role="image" />
```

## Global `aria-*` attributes on `none` and `presentation` (ARIA 1.3) {#none-prohibits-global-attributes}

ARIA 1.3 prohibits every global `aria-*` attribute on `role="none"` and `role="presentation"`, so [`role-supports-aria-prop`](/docs/rules/role-supports-aria-prop) reports them. ARIA 1.2 prohibits only `aria-label` and `aria-labelledby`.

```html
<div role="none" aria-hidden="true"></div>
```

Remove either the `role` attribute or the `aria-*` attribute. To check against ARIA 1.2 instead, set `ariaVersion` to `"1.2"`.

## `role` on elements that permit no role {#no-role-permitted-is-strict}

When [ARIA in HTML](https://www.w3.org/TR/html-aria/) says no role is permitted, v5 reports any explicit `role`, even if it is the same as the implicit role. v4 allowed the same role.

```html
<figure role="figure">
  <img src="graph.png" alt="Sales by month" />
  <figcaption>Sales</figcaption>
</figure>
```

Remove the attribute. The implicit role from HTML-AAM still applies. Versions 5.0 to 5.11 also report `role="none"` and `role="presentation"` on an `<img>` without a name, such as `<img src="spacer.png" alt="" role="presentation">`. ARIA in HTML permits these two roles there, so [`permitted-roles`](/docs/rules/permitted-roles) of later versions accepts them. [`no-redundant-role`](/docs/rules/no-redundant-role) still warns about `role="presentation"` with an empty `alt`, because it is the implicit role.

## `wai-aria` is split into 21 rules {#umbrella-rule-removed}

In v4, `wai-aria` ran many checks, and boolean options turned some of them on or off.

`wai-aria: true` still works until v6. It gives you a deprecation warning and expands to all 21 rules with the same severity and reason. **The values of the old options are not carried over.** To turn a check off, disable its rule.

### Map of v4 options → v5 rules

| v4 option                        | v4 default | v5 rule                                                   |
| -------------------------------- | ---------- | --------------------------------------------------------- |
| `checkingValue`                  | `true`     | `no-invalid-aria-prop-value`                              |
| `checkingDeprecatedRole`         | `true`     | `no-deprecated-role`                                      |
| `checkingDeprecatedProps`        | `true`     | `no-deprecated-aria-prop`                                 |
| `permittedAriaRoles`             | `true`     | `permitted-roles`                                         |
| `checkingRequiredOwnedElements`  | `true`     | `require-owned-elements`                                  |
| `checkingPresentationalChildren` | `false`    | `no-aria-on-presentational-children`                      |
| `checkingInteractionInHidden`    | `false`    | `no-focusable-in-aria-hidden`                             |
| `disallowSetImplicitRole`        | `true`     | `no-redundant-role`                                       |
| `disallowSetImplicitProps`       | `true`     | `no-redundant-aria-prop` and `no-contradictory-aria-prop` |
| `disallowDefaultValue`           | `false`    | `no-default-aria-value`                                   |
| `version`                        | `"1.2"`    | `ruleCommonSettings.ariaVersion`                          |

These checks had no option and always ran in v4:

- ARIA attributes on elements that don't support them (`#ARIAAttrs: false`) → `no-aria-on-unsupported-element`
- Unknown and abstract roles → `no-unknown-role`, `no-abstract-role`
- Required ARIA properties → `require-aria-prop`
- Disallowed properties → `no-prohibited-naming`, `element-supports-aria-prop`, `role-supports-aria-prop`
- Global properties without a role → `aria-prop-requires-role`

The checks of `require-parent-role` and `tab-requires-tabpanel` did not exist in v4 `wai-aria`. The alias and `markuplint:a11y` still enable them.

### All 21 rules {#all-21-successor-rules}

If you extend `markuplint:a11y` (or `markuplint:recommended`), you don't need this list.
`"a11y/wai-aria/*": false` disables all of them at once (see
[Named rules in presets](/docs/guides/presets#named-rules)).

If your config has `wai-aria: true` and no preset, you have to disable each of the 21 rules by its
own name. You can also use these rule names to disable a single check of a preset (see
[Disabling by base rule name](/docs/configuration/properties#disable-by-base-rule-name)):

| Rule name                            | `markuplint:a11y` group name               |
| ------------------------------------ | ------------------------------------------ |
| `no-aria-on-unsupported-element`     | `a11y/wai-aria/unsupported-element`        |
| `no-unknown-role`                    | `a11y/wai-aria/non-existent-role`          |
| `no-abstract-role`                   | `a11y/wai-aria/abstract-role`              |
| `require-parent-role`                | `a11y/wai-aria/required-parent-role`       |
| `require-aria-prop`                  | `a11y/wai-aria/required-props`             |
| `no-deprecated-role`                 | `a11y/wai-aria/deprecated-role`            |
| `no-redundant-role`                  | `a11y/wai-aria/implicit-role`              |
| `permitted-roles`                    | `a11y/wai-aria/permitted-roles`            |
| `no-prohibited-naming`               | `a11y/wai-aria/prohibited-naming`          |
| `element-supports-aria-prop`         | `a11y/wai-aria/element-supports-aria-prop` |
| `role-supports-aria-prop`            | `a11y/wai-aria/disallowed-props`           |
| `no-deprecated-aria-prop`            | `a11y/wai-aria/deprecated-props`           |
| `no-redundant-aria-prop`             | `a11y/wai-aria/implicit-props`             |
| `no-contradictory-aria-prop`         | `a11y/wai-aria/contradictory-props`        |
| `no-invalid-aria-prop-value`         | `a11y/wai-aria/value`                      |
| `no-default-aria-value`              | `a11y/wai-aria/default-value`              |
| `aria-prop-requires-role`            | `a11y/wai-aria/no-global-prop`             |
| `require-owned-elements`             | `a11y/wai-aria/required-owned-elements`    |
| `no-aria-on-presentational-children` | `a11y/wai-aria/presentational-children`    |
| `no-focusable-in-aria-hidden`        | `a11y/wai-aria/interaction-in-hidden`      |
| `tab-requires-tabpanel`              | `a11y/wai-aria/tab-requires-tabpanel`      |

```json
{
  "rules": {
    "no-aria-on-unsupported-element": false,
    "no-unknown-role": false,
    "no-abstract-role": false,
    "require-parent-role": false,
    "require-aria-prop": false,
    "no-deprecated-role": false,
    "no-redundant-role": false,
    "permitted-roles": false,
    "no-prohibited-naming": false,
    "element-supports-aria-prop": false,
    "role-supports-aria-prop": false,
    "no-deprecated-aria-prop": false,
    "no-redundant-aria-prop": false,
    "no-contradictory-aria-prop": false,
    "no-invalid-aria-prop-value": false,
    "no-default-aria-value": false,
    "aria-prop-requires-role": false,
    "require-owned-elements": false,
    "no-aria-on-presentational-children": false,
    "no-focusable-in-aria-hidden": false,
    "tab-requires-tabpanel": false
  }
}
```

`no-aria-hidden-on-hidden-until-found` (`a11y/wai-aria/hidden-until-found`) is a related check that is
new in v5. The `wai-aria` alias does not expand to it, so it isn't in this list.

### Checks that v4 did not run by default {#extra-reports-vs-v4-defaults}

Because the old options are not carried over, `wai-aria: true` and `markuplint:a11y` now also run these rules:

- `no-aria-on-presentational-children` (off by default in v4)
- `no-focusable-in-aria-hidden` (off by default in v4)
- `no-default-aria-value` (off by default in v4)
- `require-parent-role` (new)
- `tab-requires-tabpanel` (new)

You can disable them individually:

```json
{
  "rules": {
    "no-aria-on-presentational-children": false,
    "no-focusable-in-aria-hidden": false,
    "no-default-aria-value": false,
    "require-parent-role": false,
    "tab-requires-tabpanel": false
  }
}
```

`markuplint:a11y` has them as named groups under `a11y/wai-aria/*`, so you can also disable them by group name, such as `a11y/wai-aria/presentational-children`.

The `wai-aria` alias does not cover the splits of `landmark-roles` and `required-h1`. For those, see [Renames and splits](/docs/migration/v4-to-v5/rules/rule-names).

## Terminology (custom rule authors)

These properties of `ARIARole` are renamed to follow ARIA 1.3. The old names remain as `@deprecated` aliases.

| ARIA 1.3                          | Former                  |
| --------------------------------- | ----------------------- |
| `requiredAccessibilityParentRole` | `requiredContextRole`   |
| `allowedAccessibilityChildRoles`  | `requiredOwnedElements` |
