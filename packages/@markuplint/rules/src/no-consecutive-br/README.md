---
id: no-consecutive-br
description: Warns against the use of consecutive `<br>` tags
---

# `no-consecutive-br`

Warns against the use of consecutive `<br>` tags.

`<br>` tags in different branches of a condition (`{#if}` and `{:else}` of Svelte, `v-if` and `v-else` of Vue, `a ? … : …` of JSX and Astro, `<% if %>` and `<% else %>` of a [template language](/docs/guides/beyond-html#branches)) are never rendered together, so they are not compared with each other.

White space and comments between two `<br>` tags are ignored. What a `<slot>` renders is not known, so a `<br>` in it is compared only with those in the same `<slot>`.

❌ Examples of **incorrect** code for this rule

```html
<p>
  A...<br />
  <br />
  B...
</p>
```

✅ Examples of **correct** code for this rule

```html
<p>A...</p>
<p>B...</p>
```
