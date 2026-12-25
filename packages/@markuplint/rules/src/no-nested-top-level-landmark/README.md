---
id: no-nested-top-level-landmark
description: Warns when banner, main, or contentinfo is nested inside another landmark.
---

# `no-nested-top-level-landmark`

Warns when a `banner`, `main`, or `contentinfo` landmark is nested inside another landmark, per [APG's Landmark Regions practice](https://www.w3.org/WAI/ARIA/apg/practices/landmark-regions/): these roles should be top-level landmarks.

Whether a landmark is nested is determined within its own tree. The content of a `template` element and a declarative shadow root are separate trees, so a landmark in them is not nested in a landmark outside them. In React and Vue, the children of a `template` element without a directive belong to the document tree.

Split out of the former `landmark-roles` rule, alongside [`require-landmark-label`](/docs/rules/require-landmark-label).

APG also requires `complementary` to be top-level, but this rule intentionally doesn't check it. In ARIA 1.3, the implicit role of `<aside>` is conditional: inside certain sectioning elements it is `generic`, not `complementary`. This rule detects landmarks with selectors, which can't tell the two apart. See the [ARIA migration guide](/docs/migration/v4-to-v5/aria#aside-conditional-role-mapping-aria-13) for the history of that decision.

❌ Examples of **incorrect** code for this rule

```html
<!doctype html>
<html>
  <body>
    <header></header>
    <main>
      <main>Nested main landmark</main>
    </main>
  </body>
</html>
```

✅ Examples of **correct** code for this rule

```html
<!doctype html>
<html>
  <body>
    <header></header>
    <main>...</main>
    <aside>...</aside>
  </body>
</html>
```

## `ignoreRoles`

Type: `("banner" | "main" | "complementary" | "contentinfo" | "form" | "navigation" | "region")[]`
Default: `[]`

Excludes the specified landmark roles from the check. Only `banner`, `main`, and `contentinfo` have any effect, because this rule checks no other roles.
