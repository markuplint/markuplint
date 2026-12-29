---
id: no-duplicate-autofocus
description: Disallow multiple elements with the autofocus attribute sharing the same autofocus scoping root.
---

# `no-duplicate-autofocus`

Disallow multiple elements with the `autofocus` attribute specified within the same [autofocus scoping root](https://html.spec.whatwg.org/multipage/interaction.html#nearest-ancestor-autofocus-scoping-root-element). Per the [HTML Living Standard](https://html.spec.whatwg.org/multipage/interaction.html#the-autofocus-attribute), there must not be two elements with the `autofocus` attribute specified that share the same nearest ancestor autofocus scoping root element.

The scoping root of an element is the element itself if it is a `dialog` element or has a `popover` attribute. Otherwise it is the nearest ancestor that is one of these, or the whole document if there is none. Two `dialog` or `popover` elements can therefore each have their own `autofocus` target.

An `autofocus` that can't be determined from the source is neither reported nor counted. An `autofocus` is not checked either when it is unknown whether the element or an ancestor has the `popover` attribute, because its scoping root is then unknown. The same applies to content that a framework renders in another place (`<template x-teleport>` in Alpine.js, `createPortal()` in JSX), unless a `dialog` or `popover` element in that content contains it. An attribute can't be determined when:

- its value is only known at render time
- a spread attribute may set or override it
- it belongs to a framework component that has an `as` attribute but no matching pretender, so the component may set it or use the prop itself

Elements in different branches of a condition (`{#if}` and `{:else}` in Svelte, `v-if` and `v-else` in Vue, `a ? … : …` in JSX and Astro) are never rendered together, so they are not compared with each other. An `autofocus` that a component itself renders is counted, and is reported on the component. See [How rules interpret components and conditions](/docs/guides/beyond-html#what-the-rules-read).

❌ Examples of **incorrect** code for this rule

```html
<input autofocus /> <button autofocus>Submit</button>
```

```html
<dialog>
  <input autofocus />
  <button autofocus>Submit</button>
</dialog>
```

✅ Examples of **correct** code for this rule

```html
<input autofocus /> <button>Submit</button>
```

```html
<dialog>
  <input autofocus />
</dialog>
<dialog>
  <button autofocus>Submit</button>
</dialog>
```
