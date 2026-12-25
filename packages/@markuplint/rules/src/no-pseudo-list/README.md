---
id: no-pseudo-list
description: Prompts you to use a list element when a text node starts with a bullet character.
---

# `no-pseudo-list`

Prompts you to use a list element when a text node starts with a bullet character.

❌ Examples of **incorrect** code for this rule

```html
<div>
  •Apple<br />
  •Banana<br />
  •Citrus
</div>
```

✅ Examples of **correct** code for this rule

```html
<ul>
  <li>Apple</li>
  <li>Banana</li>
  <li>Citrus</li>
</ul>
```
