---
id: permitted-roles
description: Warns when a role is not permitted on the element according to ARIA in HTML.
---

# `permitted-roles`

Warns when a role is not permitted on the element according to ARIA in HTML.

The rule doesn't check a `role` attribute whose value is set by code (`role={props.role}`) or that is followed by a spread attribute (`{...props}`), because the role is unknown until the element is rendered. When the permitted roles depend on an attribute that is set by code or may be set by a spread attribute (`<input type={t}>`), the role is checked against the permitted roles of every type that the element may have.

❌ Examples of **incorrect** code for this rule

```html
<select role="textbox"></select>
```

When [ARIA in HTML](https://www.w3.org/TR/html-aria/) permits no role for an element, even a role that matches the implicit role is reported. For example, a `<figure>` with a `<figcaption>` has the implicit role `figure`, but no `role` attribute is allowed on it:

```html
<figure role="figure">
  <img src="graph.png" alt="Sales by month" />
  <figcaption>Sales</figcaption>
</figure>
```

An `<img>` that has no name, with an empty `alt` or without an `alt`, may have only the roles `none` and `presentation`. Without an `alt`, `img` is permitted as well. Any other role is reported:

```html
<img src="spacer.png" alt="" role="button" />
```

✅ Examples of **correct** code for this rule

```html
<a href="path/to" role="button">text</a> <img src="spacer.png" alt="" />
```
