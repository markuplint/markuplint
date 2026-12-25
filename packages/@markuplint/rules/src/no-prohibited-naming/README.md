---
id: no-prohibited-naming
description: Warns when aria-label, aria-labelledby, or aria-braillelabel is used on a naming-prohibited element.
---

# `no-prohibited-naming`

Warns when `aria-label`, `aria-labelledby`, or `aria-braillelabel` is used on an element where [ARIA in HTML](https://www.w3.org/TR/html-aria/#dfn-naming-prohibited) prohibits naming. Elements without an implicit role (`<cite>`, `<abbr>`, `<figcaption>`, etc.) and autonomous custom elements (`<my-widget>`, etc.) must not have these attributes unless they have an explicit role that supports naming. A customized built-in element (`<button is="x-y">`) uses the spec data of its host element and is checked in the same way as that element.

The role of an element is unknown at lint time when the value of its `role` attribute is an expression (`role={props.role}`), when a spread attribute (`{...props}`) comes after the `role` attribute, or when the element has a spread attribute and no `role` attribute, because the spread may set the role. Such an element is not reported as an element without a role, because its role may be one that supports naming.

The names of ARIA attributes are compared in the same way as in [`no-unknown-attr`](/docs/rules/no-unknown-attr#attribute-name-case). Where the DOM treats attribute names as case-insensitive, such as on an HTML element, `ARIA-LABEL` is the same attribute as `aria-label`. Where it doesn't, such as on an `<svg>` element in JSX, it is a different attribute.

Split out of the former `wai-aria-disallowed-props` rule, alongside [`element-supports-aria-prop`](/docs/rules/element-supports-aria-prop) and [`role-supports-aria-prop`](/docs/rules/role-supports-aria-prop).

❌ Examples of **incorrect** code for this rule

```html
<cite aria-label="x">y</cite> <my-widget aria-label="x">y</my-widget>
```

✅ Examples of **correct** code for this rule

```html
<cite role="button" aria-label="x">y</cite> <my-widget role="button" aria-label="x">y</my-widget>
```
