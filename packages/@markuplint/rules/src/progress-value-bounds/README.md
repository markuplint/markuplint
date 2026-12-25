---
id: progress-value-bounds
description: Check that the value of a progress element does not exceed its maximum (value ≤ max; value ≤ 1 when max is absent).
---

# `progress-value-bounds`

Check the inequalities that [HTML Living Standard §4.10.13 (the progress element)](https://html.spec.whatwg.org/multipage/form-elements.html#the-progress-element) requires:

- `value ≤ max` when both attributes are present.
- `value ≤ 1` when only `value` is specified (the implicit maximum).

An element is not checked when its `value` or `max` can't be determined from the source: the value is known only when it is rendered, a spread attribute may override it, or a framework component that is treated as `progress` only because of its `as` attribute may keep it as its own prop. An element without `max` is not checked either when code may set it (a spread attribute, or such a component), because the implicit maximum may not apply.

This rule also skips a value that can't be parsed, an out-of-range `max` (`≤ 0`), and a negative `value`. [`no-invalid-attr-value`](../no-invalid-attr-value/) reports them, so the same problem is not reported twice.

❌ Examples of **incorrect** code for this rule

```html
<progress value="10" max="5">10 of 5</progress> <progress value="1.5">150%</progress>
```

✅ Examples of **correct** code for this rule

```html
<progress value="0.5">50%</progress> <progress value="30" max="100">30%</progress>
```
