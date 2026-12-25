---
id: no-duplicate-dt
description: No duplicate names in `<dl>`
---

# `no-duplicate-dt`

No duplicate names in `<dl>`.

Names in different branches of a condition (`{#if}` and `{:else}` in Svelte, `v-if` and `v-else` in Vue, `a ? … : …` in JSX and Astro, `<% if %>` and `<% else %>` in a [template language](/docs/guides/beyond-html#branches)) are never rendered together, so they are not compared with each other. See [How rules interpret components and conditions](/docs/guides/beyond-html#what-the-rules-read).

:::info

This rule isn't included in any preset. `markuplint:html-standard` contains only rules for requirements that the HTML Living Standard states as MUST, and this one is a SHOULD.

:::

❌ Examples of **incorrect** code for this rule

```html
<dl>
  <dt>Name 1</dt>
  <dd>Content 1</dd>
  <dt>Name 1</dt>
  <dd>Content 2</dd>
  <div>
    <dt>Name 1</dt>
    <dd>Content 3</dd>
  </div>
</dl>
```

✅ Examples of **correct** code for this rule

```html
<dl>
  <dt>Name 1</dt>
  <dd>Content 1</dd>
  <dt>Name 2</dt>
  <dd>Content 2</dd>
  <div>
    <dt>Name 3</dt>
    <dd>Content 3</dd>
  </div>
</dl>
```
