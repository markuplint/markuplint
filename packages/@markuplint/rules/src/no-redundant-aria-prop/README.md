---
id: no-redundant-aria-prop
description: Warns when an ARIA property repeats the semantics of an equivalent native HTML attribute.
---

# `no-redundant-aria-prop`

Warns when an ARIA property has the same value as an equivalent native HTML attribute, or as the implicit default when the attribute is absent. [ARIA in HTML §4](https://www.w3.org/TR/html-aria/#docconformance) recommends using the native attribute. Values are compared according to the value type of the native attribute: numbers as numbers (`max="10.0"` and `aria-valuemax="10"` are the same value), keywords ASCII case-insensitively, and any other value as written. Nothing is reported where the value of the native attribute is known only at run time (`disabled={a}`, `checked={a}`).

The names of ARIA attributes are compared in the same way as in [`no-unknown-attr`](/docs/rules/no-unknown-attr#attribute-name-case). Where the DOM treats attribute names as case-insensitive, such as on an HTML element, `ARIA-LABEL` is the same attribute as `aria-label`. Where it doesn't, such as on an `<svg>` element in JSX, it is a different attribute.

Split out of the former `wai-aria-implicit-props` rule, alongside [`no-contradictory-aria-prop`](/docs/rules/no-contradictory-aria-prop). This rule is `should`-level (`warning`), and `no-contradictory-aria-prop` is `must`-level (`error`).

❌ Examples of **incorrect** code for this rule

```html
<input type="checkbox" checked aria-checked="true" />
```

✅ Examples of **correct** code for this rule

```html
<input type="checkbox" checked />
```
