---
id: require-landmark-label
description: Warns when a landmark role used multiple times on a page lacks a unique accessible name.
---

# `require-landmark-label`

Warns when a landmark role (`banner`, `main`, `complementary`, `contentinfo`, `form`, `navigation`, or `region`) appears more than once in a tree and an occurrence lacks a unique accessible name (`aria-label` or `aria-labelledby`), per [APG's Landmark Regions practice](https://www.w3.org/WAI/ARIA/apg/practices/landmark-regions/). A descendant whose computed role is `heading` together with `aria-labelledby` also counts as labeled (the id reference is not resolved from the markup alone). An element whose name a template language gives (`<h<%= level %>>`) may be a heading, so it is taken for one here.

The document is one tree, and the content of a `template` element and a declarative shadow root are trees of their own, where it is not known from the markup where they are inserted: the landmarks of each tree are counted by themselves. In React and Vue, the children of a `template` element without a directive are in the tree of the document.

Landmarks in different branches of a condition (`{#if}` and `{:else}` of Svelte, `v-if` and `v-else` of Vue, `a ? … : …` of JSX and Astro, `<% if %>` and `<% else %>` of a [template language](/docs/guides/beyond-html#branches)) are never rendered together, so they are not counted with each other. A landmark that a component renders by itself is counted, and is reported on the component. See [what the rules read](/docs/guides/beyond-html#what-the-rules-read).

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
