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

When [ARIA in HTML](https://www.w3.org/TR/html-aria/) declares "No role permitted" for an element state, even a role that matches the implicit role is reported. For example, `<img alt="">` has the implicit role `presentation`, but an explicit `role` attribute is never allowed:

```html
<img src="spacer.png" alt="" role="presentation" /> <img src="spacer.png" alt="" role="none" />
```

✅ Examples of **correct** code for this rule

```html
<a href="path/to" role="button">text</a> <img src="spacer.png" alt="" />
```
