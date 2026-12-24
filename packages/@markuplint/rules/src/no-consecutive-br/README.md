---
id: no-consecutive-br
description: Warns against the use of consecutive `<br>` tags
---

# `no-consecutive-br`

Warns against the use of consecutive `<br>` tags.

`<br>` tags in different branches of a condition (`{#if}` and `{:else}` of Svelte, `v-if` and `v-else` of Vue, `a ? … : …` of JSX and Astro, `<% if %>` and `<% else %>` of a [template language](/docs/guides/beyond-html#branches)) are never rendered together, so they are not compared with each other.

White space (a no-break space included) and comments between two `<br>` tags are ignored. An expression and a component that no [pretender](/docs/guides/beyond-html#pretenders) resolves may render something there, so they separate the two. What a `<slot>` renders is not known either, so a `<br>` in it is compared only with those in the same `<slot>`. A `<br>` that a component renders by itself is reported on the component. See [what the rules read](/docs/guides/beyond-html#what-the-rules-read).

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
