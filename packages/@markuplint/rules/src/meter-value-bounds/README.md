---
id: meter-value-bounds
description: Requires the attributes of a meter element (min, max, value, low, high, optimum) to satisfy the inequalities in the HTML Living Standard.
---

# `meter-value-bounds`

Checks the inequalities required by [HTML Living Standard §4.10.14 (the meter element)](https://html.spec.whatwg.org/multipage/form-elements.html#the-meter-element):

- `min ≤ value ≤ max`
- `min ≤ low ≤ max` (when `low` is specified)
- `min ≤ high ≤ max` (when `high` is specified)
- `min ≤ optimum ≤ max` (when `optimum` is specified)
- `low ≤ high` (when both are specified)

An omitted `min` defaults to `0`, an omitted `max` to `1`, and an omitted `value` to `min`. If a spread attribute may set the omitted attribute, or the element is a framework component that has an `as` attribute but no pretender, the default isn't used, and comparisons that involve the attribute are skipped.

An element is not checked if the value of any of these attributes can't be determined from the source. This happens when:

- the value is dynamic
- a spread attribute may override it
- it is a prop of a framework component that has an `as` attribute but no pretender, because the component may use the prop itself

Attribute values that can't be parsed are skipped too. [`no-invalid-attr-value`](../no-invalid-attr-value/) reports them.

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
