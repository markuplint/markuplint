---
id: no-duplicate-dt
description: No duplicate names in `<dl>`
---

# `no-duplicate-dt`

No duplicate names in `<dl>`.

Names in different branches of a condition (`{#if}` and `{:else}` of Svelte, `v-if` and `v-else` of Vue, `a ? … : …` of JSX and Astro, `<% if %>` and `<% else %>` of a [template language](/docs/guides/beyond-html#branches)) are never rendered together, so they are not compared with each other. See [what the rules read](/docs/guides/beyond-html#what-the-rules-read).

:::info

Not included in any preset: `markuplint:html-standard` only admits rules for a HTML LS MUST; this is a SHOULD.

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
