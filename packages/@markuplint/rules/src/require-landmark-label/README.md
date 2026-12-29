---
id: require-landmark-label
description: Warns when a landmark role is used multiple times on a page without unique accessible names.
---

# `require-landmark-label`

Warns when a landmark role (`banner`, `main`, `complementary`, `contentinfo`, `form`, `navigation`, or `region`) appears more than once in a tree and one of them lacks a unique accessible name (`aria-label` or `aria-labelledby`), per [APG's Landmark Regions practice](https://www.w3.org/WAI/ARIA/apg/practices/landmark-regions/). A landmark with `aria-labelledby` and a descendant whose computed role is `heading` is also treated as labeled, because the ID reference is not resolved from the source alone. When a template language outputs the name of an element (`<h<%= level %>>`), the element may be a heading, so it is treated as one here.

Landmarks are counted separately for each tree. The document is one tree. The content of a `template` element and a declarative shadow root are separate trees, because it can't be determined from the source where they are inserted. In React and Vue, the children of a `template` element without a directive belong to the document tree. The content that a framework renders in another place of the page, such as that of a `<template x-teleport>` in Alpine.js, belongs to the document tree.

Landmarks in different branches of a condition are never rendered together, so they are not counted together. This applies to `{#if}` and `{:else}` in Svelte, `v-if` and `v-else` in Vue, `a ? … : …` in JSX and Astro, and `<% if %>` and `<% else %>` in a [template language](/docs/guides/beyond-html#branches). A landmark that a component itself renders is counted too, and is reported on the component. See [How rules interpret components and conditions](/docs/guides/beyond-html#what-the-rules-read).

Split out of the former `landmark-roles` rule, alongside [`no-nested-top-level-landmark`](/docs/rules/no-nested-top-level-landmark).

❌ Examples of **incorrect** code for this rule

```html
<!doctype html>
<html>
  <body>
    <nav>...</nav>
    <main>
      <nav>Duplicate navigation landmark without a label</nav>
    </main>
  </body>
</html>
```

✅ Examples of **correct** code for this rule

```html
<!doctype html>
<html>
  <body>
    <nav aria-label="main">...</nav>
    <main>
      <nav aria-label="sub">...</nav>
    </main>
  </body>
</html>
```
