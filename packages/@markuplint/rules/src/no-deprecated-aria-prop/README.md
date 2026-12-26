---
id: no-deprecated-aria-prop
description: Warns when a deprecated ARIA property or state is used on a role.
---

# `no-deprecated-aria-prop`

Warns when a deprecated ARIA property or state is used on a role.

ARIA attribute names are compared in the same way as in [`no-unknown-attr`](/docs/rules/no-unknown-attr#attribute-name-case). Where the DOM treats attribute names as case-insensitive, such as on an HTML element, `ARIA-LABEL` is the same attribute as `aria-label`. Where it doesn't, such as on an `<svg>` element in JSX, they are different attributes.

The role of an element is unknown until it is rendered when:

- the value of its `role` attribute is dynamic (`role={props.role}`)
- it has a spread attribute (`{...props}`) after its `role` attribute
- it has a spread attribute and no `role` attribute

A spread attribute may set the role. This rule doesn't assume that such an element has its implicit role, and reports nothing on it.

❌ Examples of **incorrect** code for this rule

```html
<div role="img" aria-disabled="true"></div>
```

✅ Examples of **correct** code for this rule

```html
<div role="button" aria-pressed="true"></div>
```
