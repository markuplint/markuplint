---
id: no-deprecated-element
description: Warns when there is an element defined as deprecated.
---

# `no-deprecated-element`

Warns when there is an element defined as deprecated.

This rule uses the `deprecated` flag of the spec data in [`@markuplint/html-spec`](https://github.com/markuplint/markuplint/tree/main/packages/%40markuplint/html-spec/src). The flag covers what a specification marks as deprecated (the [features that conform to the HTML Living Standard but trigger a warning](https://html.spec.whatwg.org/multipage/obsolete.html#obsolete-but-conforming-features), SVG, MathML) and what browser vendors deprecate according to [@mdn/browser-compat-data](https://github.com/mdn/browser-compat-data).

[`no-obsolete-element`](/docs/rules/no-obsolete-element) reports an element that the HTML Living Standard marks as a non-conforming, obsolete feature.

:::note
The rule covers HTML, SVG and MathML elements. In the current spec data, only three elements are deprecated but not obsolete: the HTML element `<fencedframe>`, which browser vendors deprecate (@mdn/browser-compat-data), and the MathML elements `<maction>` and `<mfenced>`. These are what this rule reports today. No SVG element is reported. When an update of the spec data marks another element as deprecated, this rule reports it as well.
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
