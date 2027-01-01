---
id: no-duplicate-h1
description: Warn if there is more than one level-1 heading in the document.
---

# `no-duplicate-h1`

Warn if there is more than one level-1 heading in a tree.

An element is a level-1 heading in either of these cases. [`require-h1`](/docs/rules/require-h1) uses the same definition.

- Its accessibility heading level is `1`. This includes a component whose pretender is an `h1`.
- Its [HTML computed heading level](https://html.spec.whatwg.org/multipage/sections.html#get-an-element%27s-computed-heading-level) is `1` and its computed role is still `heading`.

A heading that only _may_ be level 1 is not counted. This is the case when its accessibility heading level is not `1` (it has an explicit `aria-level`) and its HTML computed heading level is unknown, because `headingoffset` or `headingreset` can't be determined from the source: the value is only known at run time (`headingoffset={n}`, `headingreset={cond}` in a framework), or a spread attribute or a component without a matching pretender may set it. It is also the case of a heading whose HTML computed heading level is not `1` and whose `aria-level` is not known.

When the rule is applied to a document fragment (`in-document-fragment`), the fragment is treated as a document of its own. The heading offset at the place where it is used is not taken into account.

This rule is based on [Techniques H42](https://www.w3.org/WAI/WCAG22/Techniques/html/H42) for [Success Criterion 1.3.1](https://www.w3.org/TR/WCAG/#info-and-relationships) in WCAG, [Practices for skipping heading level](https://developer.mozilla.org/en-US/docs/Web/HTML/Element/Heading_Elements#Accessibility_concerns) and [Web Accessibility Tutorials - Headings](https://www.w3.org/WAI/tutorials/page-structure/headings/).

Level-1 headings are counted per tree. The content of a `template` element and a declarative shadow root are separate trees, and it can't be determined from the source where they are inserted. A heading in them is therefore not a duplicate of one in the document. In React and Vue, the children of a `template` element without a directive belong to the document tree. The content that a framework renders in another place of the page, such as that of a `<template x-teleport>` in Alpine.js, belongs to the document tree.

Headings in different branches of a condition (`{#if}` and `{:else}` in Svelte, `v-if` and `v-else` in Vue, `a ? … : …` in JSX and Astro, `<% if %>` and `<% else %>` in a [template language](/docs/guides/beyond-html#branches)) are never rendered together, so they are not compared with each other. A heading that a component itself renders is counted, and is reported on the component. See [How rules interpret components and conditions](/docs/guides/beyond-html#what-the-rules-read).

Split out of the former `required-h1` rule, alongside [`require-h1`](/docs/rules/require-h1).

❌ Examples of **incorrect** code for this rule

```html
<html>
  <body>
    <h1>heading</h1>
    <main>
      <h1>another heading</h1>
    </main>
  </body>
</html>
```

```html
<html>
  <body>
    <h1>heading</h1>
    <div role="heading" aria-level="1">another</div>
  </body>
</html>
```

✅ Examples of **correct** code for this rule

```html
<html>
  <body>
    <h1>heading</h1>
    <main>
      <h2>subheading</h2>
    </main>
  </body>
</html>
```
