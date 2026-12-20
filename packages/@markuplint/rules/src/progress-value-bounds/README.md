---
id: progress-value-bounds
description: Enforce HTML LS inequalities for the progress element (value ≤ max; value ≤ 1 when max is absent).
---

# `progress-value-bounds`

Enforce the inequalities required by [HTML Living Standard §4.10.13 (the progress element)](https://html.spec.whatwg.org/multipage/form-elements.html#the-progress-element):

- `value ≤ max` when both attributes are present.
- `value ≤ 1` when only `value` is specified (the implicit maximum).

An element whose `value` or `max` the markup does not tell (a value known only when it is rendered, a prop that a framework component written with a bare `as` attribute may take for itself, or one that a spread attribute may override) is not judged, and neither is one with `max` omitted where code may set it (a spread attribute, or a framework component written with a bare `as` attribute), as the implicit maximum may not apply.

Authored-but-unparsable attribute values, an out-of-range `max` (`≤ 0`), and a negative `value` are deferred to [`no-invalid-attr-value`](../no-invalid-attr-value/) and skipped here to avoid compounding diagnostics.

❌ Examples of **incorrect** code for this rule

```html
<progress value="10" max="5">10 of 5</progress> <progress value="1.5">150%</progress>
```

✅ Examples of **correct** code for this rule

```html
<progress value="0.5">50%</progress> <progress value="30" max="100">30%</progress>
```
