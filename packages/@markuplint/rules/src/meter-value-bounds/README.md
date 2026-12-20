---
id: meter-value-bounds
description: Enforce HTML LS inequalities between meter element attributes (min, max, value, low, high, optimum).
---

# `meter-value-bounds`

Enforce the inequalities required by [HTML Living Standard §4.10.14 (the meter element)](https://html.spec.whatwg.org/multipage/form-elements.html#the-meter-element):

- `min ≤ value ≤ max`
- `min ≤ low ≤ max` (when `low` is specified)
- `min ≤ high ≤ max` (when `high` is specified)
- `min ≤ optimum ≤ max` (when `optimum` is specified)
- `low ≤ high` (when both are specified)

When `min` is omitted it defaults to `0`; when `max` is omitted it defaults to `1`; when `value` is omitted it defaults to `min`. An omitted attribute that code may set (a spread attribute, or a framework component written with a bare `as` attribute) is not given its default, and a comparison that involves it is not made. An element with an attribute among these whose value the markup does not tell (a value known only when it is rendered, a prop that a framework component written with a bare `as` attribute may take for itself, or one that a spread attribute may override) is not judged. Authored-but-unparsable attribute values are deferred to [`no-invalid-attr-value`](../no-invalid-attr-value/) and skipped here to avoid compounding diagnostics.

❌ Examples of **incorrect** code for this rule

```html
<meter value="10" max="5">10 out of 5</meter>
<meter value="5" min="3" optimum="1">5</meter>
<meter value="5" low="8" high="3">5</meter>
```

✅ Examples of **correct** code for this rule

```html
<meter value="0.5">half</meter> <meter value="5" min="0" max="10" low="3" high="7" optimum="6">5</meter>
```
