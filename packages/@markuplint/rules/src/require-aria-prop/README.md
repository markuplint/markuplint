---
id: require-aria-prop
description: Warns when required ARIA properties for a role are missing.
---

# `require-aria-prop`

Warns when required ARIA properties for a role are missing.

ARIA attribute names are compared in the same way as in [`no-unknown-attr`](/docs/rules/no-unknown-attr#attribute-name-case) (see its "Attribute name case" section). Where the DOM ignores the case of attribute names, such as on an HTML element, `ARIA-LABEL` and `aria-label` are the same attribute. Where it doesn't, such as on an `<svg>` element in JSX, they are different attributes.

❌ Examples of **incorrect** code for this rule

```html
<div role="slider"></div>
```

✅ Examples of **correct** code for this rule

```html
<div role="slider" aria-valuenow="50" aria-valuemin="0" aria-valuemax="100"></div>
```

:::note[Conditionally required: `separator`]

For the `separator` role, `aria-valuenow` is required only when the element is focusable (e.g. it has `tabindex`, or is interactive content like `<button>` / `<a href>`). A non-focusable `<div role="separator">` is treated as a static structural separator per [WAI-ARIA](https://w3c.github.io/aria/#separator) and doesn't require `aria-valuenow`. `aria-valuemin` and `aria-valuemax` are not required in any version of WAI-ARIA. The table in WAI-ARIA 1.1 lists them, but the text of the role requires them only when they differ from their implicit values, `0` and `100`.

```html
<!-- ✅ Static structural separator -->
<div role="separator"></div>

<!-- ❌ Focusable separator missing aria-valuenow -->
<div role="separator" tabindex="0"></div>

<!-- ✅ Focusable separator with aria-valuenow -->
<div role="separator" tabindex="0" aria-valuenow="50"></div>
```

:::
