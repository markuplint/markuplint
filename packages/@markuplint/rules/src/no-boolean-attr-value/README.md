---
id: no-boolean-attr-value
description: Warns when a value is specified for a boolean attribute.
---

# `no-boolean-attr-value`

Warns when a value is specified for a boolean attribute.

:::info

Not included in any preset: the empty string and the name of the attribute (`required="required"`) are conforming values of a boolean attribute, so whether to leave out the value is a matter of project style. Any other value is non-conforming, and [`no-invalid-attr-value`](/docs/rules/no-invalid-attr-value) reports it ([HTML Standard](https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#boolean-attributes)).

:::

❌ Examples of **incorrect** code for this rule

```html
<input type="text" required="required" />
```

✅ Examples of **correct** code for this rule

```html
<input type="text" required />
```
