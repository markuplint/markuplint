---
id: no-duplicate-autofocus
description: Disallow multiple elements with the autofocus attribute sharing the same autofocus scoping root.
---

# `no-duplicate-autofocus`

Disallow multiple elements with the `autofocus` attribute specified within the same [autofocus scoping root](https://html.spec.whatwg.org/multipage/interaction.html#nearest-ancestor-autofocus-scoping-root-element). Per the [HTML Living Standard](https://html.spec.whatwg.org/multipage/interaction.html#the-autofocus-attribute), there must not be two elements with the `autofocus` attribute specified that share the same nearest ancestor autofocus scoping root element.

The scoping root for an element is the element itself if it is a `dialog` element or has a `popover` attribute; otherwise it is the nearest such ancestor, or the document as a whole if there is none. Two `dialog` or `popover` elements can therefore each carry their own `autofocus` target without conflict. When the markup does not tell whether an element has the `popover` attribute (a value known only when it is rendered, a spread attribute may set or override it, or a framework component written with a bare `as` attribute may set it or take it for itself), the scoping root of an `autofocus` in it is not known, and that `autofocus` is not judged. An `autofocus` that the markup does not tell is neither reported nor counted.

Elements in different branches of a condition (`{#if}` and `{:else}` of Svelte, `v-if` and `v-else` of Vue, `a ? … : …` of JSX and Astro) are never rendered together, so they are not compared with each other. An `autofocus` that a component renders by itself is counted, and is reported on the component. See [what the rules read](/docs/guides/beyond-html#what-the-rules-read).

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
