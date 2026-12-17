---
id: no-deprecated-element
description: Warns when there is an element defined as deprecated.
---

# `no-deprecated-element`

Warns when there is an element defined as **deprecated**.

This rule reads the `deprecated` flag of the spec data in [`@markuplint/html-spec`](https://github.com/markuplint/markuplint/tree/main/packages/%40markuplint/html-spec/src): what a specification marks as deprecated (the [features the HTML Living Standard keeps conforming with a warning](https://html.spec.whatwg.org/multipage/obsolete.html#obsolete-but-conforming-features), SVG, MathML) and what browser vendors deprecate according to [@mdn/browser-compat-data](https://github.com/mdn/browser-compat-data).

An element the HTML Living Standard marks as a non-conforming, obsolete feature is [`no-obsolete-element`](/docs/rules/no-obsolete-element)'s concern.

:::note
The rule covers elements of HTML, SVG and MathML. In the current spec data, the elements that are deprecated without also being obsolete are the HTML element `<fencedframe>`, which browser vendors deprecate (@mdn/browser-compat-data), and the MathML elements `<maction>` and `<mfenced>`, so they are what this rule reports today. No SVG element is reported. An element that a future spec-data update deprecates is caught automatically, without needing a new rule.
:::

❌ Examples of **incorrect** code for this rule

```html
<fencedframe></fencedframe>

<math>
  <mfenced></mfenced>
</math>
```

✅ Examples of **correct** code for this rule

```html
<math>
  <mfrac>
    <mn>1</mn>
    <mn>2</mn>
  </mfrac>
</math>
```
