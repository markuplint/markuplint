---
id: no-default-aria-value
description: Warns when an ARIA property is explicitly set to its spec-defined default value.
---

# `no-default-aria-value`

Warns when an ARIA property is explicitly set to its spec-defined default value.

The value is compared with the one that the element would have without the attribute. If the role of the element has an implicit value for the property, that value is used (see "Implicit Value for Role" in [WAI-ARIA](https://w3c.github.io/aria/#implictValueForRole); for example, `aria-live` is `assertive` for `alert`). Otherwise, the default of the property is used. If a native attribute (`min`, `max`, `checked`) determines the value, [`no-redundant-aria-prop`](/docs/rules/no-redundant-aria-prop) makes the comparison instead. If the role of the element is unknown until it is rendered, a property that has an implicit value in some role is not checked.

ARIA attribute names are compared in the same way as in [`no-unknown-attr`](/docs/rules/no-unknown-attr#attribute-name-case). Where the DOM treats attribute names as case-insensitive, such as on an HTML element, `ARIA-LABEL` is the same attribute as `aria-label`. Where it doesn't, such as on an `<svg>` element in JSX, they are different attributes.

❌ Examples of **incorrect** code for this rule

```html
<div role="button" aria-expanded="undefined"></div>
<div role="alert" aria-live="assertive"></div>
```

✅ Examples of **correct** code for this rule

```html
<div role="button" aria-expanded="true"></div>
<div role="alert" aria-live="off"></div>
```
