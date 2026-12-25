---
id: no-consecutive-br
description: Warns against the use of consecutive `<br>` tags
---

# `no-consecutive-br`

Warns against the use of consecutive `<br>` tags.

`<br>` tags in different branches of a condition (`{#if}` and `{:else}` of Svelte, `v-if` and `v-else` of Vue, `a ? … : …` of JSX and Astro, `<% if %>` and `<% else %>` of a [template language](/docs/guides/beyond-html#branches)) are never rendered together, so they are not treated as consecutive.

Whitespace (including no-break spaces) and comments between two `<br>` tags are ignored. An expression, or a component without a matching [pretender](/docs/guides/beyond-html#pretenders), may render something between them, so tags on either side of it are not treated as consecutive. The content that a `<slot>` renders is also unknown, so a `<br>` in a `<slot>` is compared only with those in the same `<slot>`. A `<br>` that a component renders by itself is reported on the component. See [How rules interpret components and conditions](/docs/guides/beyond-html#what-the-rules-read).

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
