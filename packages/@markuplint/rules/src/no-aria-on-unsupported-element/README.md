---
id: no-aria-on-unsupported-element
description: Disallows ARIA attributes on elements that don't support ARIA at all.
---

# `no-aria-on-unsupported-element`

Disallows the `role` attribute and any `aria-*` attribute on an element that Markuplint's HTML specification data marks as not supporting ARIA attributes at all, per [ARIA in HTML's document conformance requirements](https://www.w3.org/TR/html-aria/#docconformance).

ARIA attribute names are compared in the same way as in [`no-unknown-attr`](/docs/rules/no-unknown-attr#attribute-name-case). Where the DOM treats attribute names as case-insensitive, such as on an HTML element, `ARIA-LABEL` is the same attribute as `aria-label`. Where it doesn't, such as on an `<svg>` element in JSX, they are different attributes.

:::info

Split out of the former `wai-aria` rule (#3989), which always ran this check before its other checks.

:::

## Examples

This rule reports any `role` or `aria-*` attribute on an element whose spec data disallows ARIA attributes entirely. Currently, no element in Markuplint's bundled HTML, SVG, or MathML spec data disallows ARIA attributes in this way, so there is no example of incorrect code to show. The rule is for a future update of the specifications that adds such an element.

✅ Examples of **correct** code for this rule

```html
<div role="button" aria-pressed="false"></div>
```
