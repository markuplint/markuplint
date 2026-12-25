---
id: no-invalid-aria-prop-value
description: Warns when an ARIA property or state value does not conform to its expected type.
---

# `no-invalid-aria-prop-value`

Warns when an ARIA property or state value does not conform to its expected type.

The value is checked according to its type:

- A keyword (`true`, `mixed`, a token of `aria-live`, …) is compared ASCII case-insensitively, as browsers do. White space around it is not allowed: `" true "` is not `true`.
- A number must be the whole value. ASCII white space around it is ignored.
- An ID reference must be a single ID that contains no white space.

An empty value is treated as if the attribute were absent, so it is not reported. The exception is a property that the element's explicit role requires, such as `aria-checked` for `role="checkbox"`. A property that an implicit role requires is not an exception, because the element itself satisfies the requirement. Neither is a property that a native attribute provides instead, such as the `checked` attribute of `<input type="checkbox" role="switch">`.

> Authors MAY specify a zero-length string ("") for any supported (but not required) state or property.

Cite: [WAI-ARIA — State and Property Attribute Processing](https://w3c.github.io/aria/#state_property_processing)

The names of ARIA attributes are compared in the same way as in [`no-unknown-attr`](/docs/rules/no-unknown-attr#attribute-name-case). Where the DOM treats attribute names as case-insensitive, such as on an HTML element, `ARIA-LABEL` is the same attribute as `aria-label`. Where it doesn't, such as on an `<svg>` element in JSX, it is a different attribute.

The role of an element is unknown at lint time when the value of its `role` attribute is an expression (`role={props.role}`), when a spread attribute (`{...props}`) comes after the `role` attribute, or when the element has a spread attribute and no `role` attribute, because the spread may set the role. For a property whose allowed values depend on the role (e.g. `mixed` for `aria-checked`), the value on such an element is reported only if no role allows it.

❌ Examples of **incorrect** code for this rule

```html
<div role="button" aria-pressed="hoge"></div>
```

✅ Examples of **correct** code for this rule

```html
<div role="button" aria-pressed="true"></div>
```
