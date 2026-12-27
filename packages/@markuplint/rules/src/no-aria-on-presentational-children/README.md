---
id: no-aria-on-presentational-children
description: Warns when ARIA attributes are set on descendants of roles with presentational children.
---

# `no-aria-on-presentational-children`

Warns when ARIA attributes are set on descendants of roles with presentational children.

ARIA attribute names are compared in the same way as in [`no-unknown-attr`](/docs/rules/no-unknown-attr#attribute-name-case). Where the DOM treats attribute names as case-insensitive, such as on an HTML element, `ARIA-LABEL` is the same attribute as `aria-label`. Where it doesn't, such as on an `<svg>` element in JSX, they are different attributes.

These descendants are excluded from the accessibility tree, but their text isn't:

> However, the text content of any excluded descendants is included.

Cite: [WAI-ARIA §7.1 Excluding Elements from the Accessibility Tree](https://w3c.github.io/aria/#tree_exclusion)

That text is used when a name or a description is computed from content. It contributes to the accessible name of an ancestor whose role takes its name from its content (such as `button`, `checkbox`, `option`, `radio`, `switch` or `tab`), and to the text of an ancestor that `aria-labelledby` or `aria-describedby` refers to, whatever its role. The rule does not report the following attributes when they change what a descendant contributes to that text:

- `aria-hidden="true"`, unless the `hidden` attribute already hides the descendant
- a non-empty `aria-label` on a descendant that is neither hidden nor an embedded control (such as a text field). The computation ignores the `aria-label` of an embedded control
- an `aria-labelledby` that refers to an element, except while the text is itself being collected for an `aria-labelledby`
- `role="none"` or `role="presentation"` that removes the text alternative of a descendant, such as the `alt` of an `<img>` or the `<title>` of an `<svg>`

The rule does report them when the computation doesn't reach the descendant. This happens when the ancestor, or an element in between, is hidden or is named by `aria-label` or another source that takes precedence over its content. It also happens for what is written in an element that doesn't render it, such as a `video` or an `iframe`.

The ancestors here are those in the accessibility tree. The content of a `template` element is not rendered where it is written, and the source doesn't show where it is inserted. An element outside the `template` element is therefore not treated as an ancestor of the elements in its content. Its role doesn't exclude them, and their text isn't used for its name or description. The content of a declarative shadow root (`<template shadowrootmode>`) is rendered in its host, so the host and its ancestors are ancestors of the elements in it.

If the role of an ancestor is unknown until it is rendered (`<button role={props.role}>`, `<button role="button" {...props}>`, or `<button {...props}>`), the rule doesn't treat it as having presentational children and goes on to the ancestors above it.

❌ Examples of **incorrect** code for this rule

The button is named by its `aria-label`, so neither its content nor the `aria-hidden` on the icon affects the name.

```html
<div role="img"><span aria-label="text"></span></div>
<button type="button" aria-label="Save"><svg aria-hidden="true"></svg></button>
```

✅ Examples of **correct** code for this rule

```html
<div role="img"><span>text</span></div>
<button type="button"><svg aria-hidden="true" focusable="false"></svg>Save</button>
```
