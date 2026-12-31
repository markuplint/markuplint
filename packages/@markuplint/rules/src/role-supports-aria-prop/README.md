---
id: role-supports-aria-prop
description: Warns when an ARIA property or state is disallowed on the element's computed role.
---

# `role-supports-aria-prop`

Warns when the element's computed role doesn't support an ARIA property or state, according to the role definitions in [WAI-ARIA](https://w3c.github.io/aria/). For example, `aria-pressed` is not supported on `role="heading"`.

The attributes that `none` and `presentation` prohibit are reported on every element that has one of these roles in the source, even when browsers ignore the role because of the attribute or because the element is focusable. WAI-ARIA 1.3 prohibits every global `aria-*` attribute on these roles, so `<div role="none" aria-hidden="true">` is reported. Remove either the `role` attribute or the `aria-*` attribute. WAI-ARIA 1.2 prohibits only `aria-label` and `aria-labelledby`, and 1.1 prohibits none. Any other attribute is checked against the role that browsers use.

> Authors MUST NOT specify a prohibited state or property.

Cite: [WAI-ARIA 1.3, Prohibited States and Properties](https://w3c.github.io/aria/#prohibitedattributes)

[ARIA in HTML](https://www.w3.org/TR/html-aria/) lists the `aria-*` attributes that `<img alt="">`, `<br>`, `<wbr>` and `<picture>` accept. When one of them is presentational, [`element-supports-aria-prop`](/docs/rules/element-supports-aria-prop) checks its attributes instead of this rule.

ARIA attribute names are compared in the same way as in [`no-unknown-attr`](/docs/rules/no-unknown-attr#attribute-name-case) (see its "Attribute name case" section). Where the DOM ignores the case of attribute names, such as on an HTML element, `ARIA-LABEL` and `aria-label` are the same attribute. Where it doesn't, such as on an `<svg>` element in JSX, they are different attributes.

An element whose role is unknown until it is rendered is not reported, and Markuplint doesn't fall back to its implicit role. The role is unknown in these cases:

- The value of the `role` attribute is set by code (`role={props.role}`)
- A spread attribute (`{...props}`) comes after the `role` attribute
- The element has a spread attribute and no `role` attribute

A landmark role that requires a name (`role="region"`) falls back to `generic` when its `aria-labelledby` refers to no element. An element that a [pretender](/docs/guides/beyond-html#pretenders) declares in `contents` or as a slot wrapper is a valid target of the reference. The role doesn't fall back when the tree may contain an element whose `id` can't be determined from the source (`<h2 {...props}>`, or a component without a matching pretender). See [`no-refer-to-non-existent-id`](/docs/rules/no-refer-to-non-existent-id).

Split out of the former `wai-aria-disallowed-props` rule, alongside [`no-prohibited-naming`](/docs/rules/no-prohibited-naming) and [`element-supports-aria-prop`](/docs/rules/element-supports-aria-prop).

❌ Examples of **incorrect** code for this rule

```html
<div role="heading" aria-pressed="true"></div>
<div role="none" aria-hidden="true"></div>
```

✅ Examples of **correct** code for this rule

```html
<div role="button" aria-pressed="true"></div>
<div aria-hidden="true"></div>
```
