---
id: no-contradictory-aria-prop
description: Warns when an ARIA property's value contradicts an equivalent native HTML attribute.
---

# `no-contradictory-aria-prop`

Warns when an ARIA property's value contradicts the current or implicit value of an equivalent native HTML attribute, per [ARIA in HTML §4.2](https://www.w3.org/TR/html-aria/#docconformance-attr): native HTML attributes must take precedence over their ARIA equivalents.

When the element has a Boolean native attribute (`required`, `disabled`, `readonly`, `checked`), only `aria-*="false"` contradicts it, apart from `aria-checked="mixed"` (below). `aria-colspan` and `aria-rowspan` contradict `colspan` and `rowspan` when the values differ. Values are compared according to the type of the native attribute: numbers as numbers, keywords ASCII case-insensitively, and any other value as written. Where the value of the native attribute is known only at run time (`disabled={a}`, `colSpan={a}`), nothing is reported against it.

`aria-placeholder`, `aria-valuemax` and `aria-valuemin` are reported whenever `placeholder`, `max` or `min` respectively is also present, even if the values are the same:

> Authors MUST NOT use the aria-placeholder attribute on any element which also has a placeholder attribute.

Cite: [ARIA in HTML §4.2 Requirements for use of ARIA attributes in place of equivalent HTML attributes](https://www.w3.org/TR/html-aria/#docconformance-attr)

`aria-readonly="true"` on an element that is editable (by its own `contenteditable` or by the closest ancestor that has one) is reported too:

> Authors MUST NOT set aria-readonly="true" on an element that has isContentEditable="true".

Cite: [ARIA in HTML §4.2 Requirements for use of ARIA attributes in place of equivalent HTML attributes](https://www.w3.org/TR/html-aria/#docconformance-attr)

When the element doesn't have the native attribute, you can use `aria-required`, `aria-disabled` and `aria-readonly` in place of `required`, `disabled` and `readonly`, so `<input type="text" aria-required="true">` is not reported. `aria-checked` is the exception: on a checkbox or radio button, `aria-checked="true"`, or `"mixed"` where the role takes it (`radio` and `switch` don't), without `checked` is reported as contradicting the implicit `checked`, because the checkedness of the element can differ from it. `"mixed"` is reported beside `checked` as well, unless the element has `defaultindeterminate`. What is missing from the markup is not reported against where code may decide the state, such as with React's `defaultChecked`, Vue's `v-model`, a reference to the element (`ref`, `use:`, a custom directive) or a spread attribute:

> Authors MAY use the aria-required attribute on any element that is allowed the required attribute in HTML, or any element with a WAI-ARIA role which allows the aria-required attribute.

Cite: [ARIA in HTML §4.2 Requirements for use of ARIA attributes in place of equivalent HTML attributes](https://www.w3.org/TR/html-aria/#docconformance-attr)

> Authors MUST NOT use the aria-checked attribute on any element where the checkedness, or the indeterminate checked value of the element can be in opposition to the current value of the aria-checked attribute.

Cite: [ARIA in HTML §4.2 Requirements for use of ARIA attributes in place of equivalent HTML attributes](https://www.w3.org/TR/html-aria/#docconformance-attr)

ARIA attribute names are compared in the same way as in [`no-unknown-attr`](/docs/rules/no-unknown-attr#attribute-name-case). Where the DOM treats attribute names as case-insensitive, such as on an HTML element, `ARIA-LABEL` is the same attribute as `aria-label`. Where it doesn't, such as on an `<svg>` element in JSX, they are different attributes.

Split out of the former `wai-aria-implicit-props` rule, alongside [`no-redundant-aria-prop`](/docs/rules/no-redundant-aria-prop). This rule is `must`-level (`error`), and `no-redundant-aria-prop` is `should`-level (`warning`).

❌ Examples of **incorrect** code for this rule

```html
<input type="checkbox" checked aria-checked="false" />
```

```html
<input type="checkbox" aria-checked="true" />
```

✅ Examples of **correct** code for this rule

```html
<input type="checkbox" checked />
```

```html
<input type="text" aria-required="true" />
```
