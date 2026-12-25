---
id: aria-prop-requires-role
description: Warns when a non-global ARIA property is used on an element without an explicit role.
---

# `aria-prop-requires-role`

Warns when a non-global ARIA property is used on an element without an explicit role.

ARIA attribute names are compared in the same way as in [`no-unknown-attr`](/docs/rules/no-unknown-attr#attribute-name-case). Where the DOM treats attribute names as case-insensitive, such as on an HTML element, `ARIA-LABEL` is the same attribute as `aria-label`. Where it doesn't, such as on an `<svg>` element in JSX, they are different attributes.

❌ Examples of **incorrect** code for this rule

```html
<div aria-pressed="true"></div>
```

✅ Examples of **correct** code for this rule

```html
<div aria-label="text"></div>
```
