---
id: require-end-tag
description: Warn if there is not an end tag.
---

# `require-end-tag`

Warn if there is not an end tag. It doesn't warn about a self-closing tag that needs no end tag, or about a void element.

:::note

Currently, this rule doesn't take into account whether the end tag can be omitted.

:::

❌ Examples of **incorrect** code for this rule

```html
<div>
  <span>There is not an end tag.
</div>
```

✅ Examples of **correct** code for this rule

```html
<div>
  <span>There is an end tag.</span>
</div>
```
