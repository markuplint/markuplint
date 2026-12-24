---
id: no-consecutive-br
description: Warns against the use of consecutive `<br>` tags
---

# `no-consecutive-br`

Warns against the use of consecutive `<br>` tags.

White space (a no-break space included) and a comment between two `<br>` do not separate them. An expression and a component that no [pretender](/docs/guides/beyond-html#pretenders) resolves may render something there, so they do. Two `<br>` in different branches of a condition are not consecutive, and one that a component renders by itself is reported on the component. See [what the rules read](/docs/guides/beyond-html#what-the-rules-read).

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
