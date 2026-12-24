---
id: no-duplicate-visible-main
description: Disallow more than one visible main element in a document.
---

# `no-duplicate-visible-main`

Disallow more than one visible `<main>` element in a document. Per the [HTML Living Standard](https://html.spec.whatwg.org/multipage/grouping-content.html#the-main-element), there must not be more than one visible `main` element in a document. A `<main>` element with the `hidden` attribute is not considered visible. A `<main>` element whose `hidden` attribute the markup does not tell (a value known only when it is rendered, a spread attribute may set or override it, or a framework component written with a bare `as` attribute may set it or take it for itself) may or may not be visible, so it is neither reported nor counted.

Elements in different branches of a condition (`{#if}` and `{:else}` of Svelte, `v-if` and `v-else` of Vue, `a ? … : …` of JSX and Astro, `<% if %>` and `<% else %>` of a [template language](/docs/guides/beyond-html#branches)) are never rendered together, so they are not compared with each other. The same goes for those of two components in one file. A `<main>` that a component renders by itself is counted, and is reported on the component. The content of a `template` element and a shadow root are not in the document, so a `<main>` there is counted apart. See [what the rules read](/docs/guides/beyond-html#what-the-rules-read).

❌ Examples of **incorrect** code for this rule

```html
<body>
  <main>First content</main>
  <main>Second content</main>
</body>
```

✅ Examples of **correct** code for this rule

```html
<body>
  <main>Visible content</main>
  <main hidden>Hidden content</main>
</body>
```
