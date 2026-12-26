---
id: no-duplicate-sibling-attr
description: Warns when an attribute that must be unique among siblings appears on more than one element of the same type within the same parent.
---

# `no-duplicate-sibling-attr`

Warns when an attribute that must be unique among siblings (`uniqueAttrs`) appears on more than one element of the same type within the same parent, according to the content models of the [HTML Living Standard](https://html.spec.whatwg.org/). The settings are in [`@markuplint/html-spec`](https://github.com/markuplint/markuplint/tree/main/packages/%40markuplint/html-spec/src).

Elements in different branches of a condition (`{#if}` and `{:else}` in Svelte, `v-if` and `v-else` in Vue, `a ? … : …` in JSX and Astro) are never rendered together, so they are not compared with each other. See [How rules interpret components and conditions](/docs/guides/beyond-html#what-the-rules-read).

❌ Examples of **incorrect** code for this rule

```html
<video>
  <track default src="a.vtt" />
  <track default src="b.vtt" />
</video>
```

✅ Examples of **correct** code for this rule

```html
<video>
  <track default src="a.vtt" />
  <track src="b.vtt" />
</video>
```
