---
id: no-duplicate-visible-main
description: Disallow more than one visible main element in a document.
---

# `no-duplicate-visible-main`

Disallow more than one visible `<main>` element in a document. Per the [HTML Living Standard](https://html.spec.whatwg.org/multipage/grouping-content.html#the-main-element), there must not be more than one visible `main` element in a document. A `<main>` element with the `hidden` attribute is not considered visible.

A `<main>` element whose `hidden` attribute can't be determined from the source may or may not be visible, so it is neither reported nor counted. This is the case when:

- the value of the attribute is only known at render time
- a spread attribute may set or override it
- it belongs to a framework component that has an `as` attribute but no matching pretender, so the component may set it or use the prop itself

Elements in different branches of a condition (`{#if}` and `{:else}` in Svelte, `v-if` and `v-else` in Vue, `a ? … : …` in JSX and Astro, `<% if %>` and `<% else %>` in a [template language](/docs/guides/beyond-html#branches)) are never rendered together, so they are not compared with each other. Those of two components in one file are not compared either. A `<main>` that a component itself renders is counted, and is reported on the component. The content of a `template` element and a shadow root are not in the document, so a `<main>` there is counted separately. The content that a framework renders in another place of the page, such as that of a `<template x-teleport>` in Alpine.js, is in the document. See [How rules interpret components and conditions](/docs/guides/beyond-html#what-the-rules-read).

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
