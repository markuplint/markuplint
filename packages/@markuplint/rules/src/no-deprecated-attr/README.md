---
id: no-deprecated-attr
description: Warns when there is an attribute defined as deprecated.
---

# `no-deprecated-attr`

Warns when there is an attribute defined as deprecated.

This rule uses the `deprecated` flag of the spec data in [`@markuplint/html-spec`](https://github.com/markuplint/markuplint/tree/main/packages/%40markuplint/html-spec/src). The flag covers what a specification marks as deprecated (the [features that conform to the HTML Living Standard but trigger a warning](https://html.spec.whatwg.org/multipage/obsolete.html#obsolete-but-conforming-features), SVG, MathML) and what browser vendors deprecate according to [@mdn/browser-compat-data](https://github.com/mdn/browser-compat-data). Some features of the HTML Living Standard are deprecated only on some elements: `maxlength` and `size` on an `<input>` whose `type` is `number`, and `type` on a `<script>` when it is empty or a JavaScript MIME type essence match. The spec data defines these with a selector (`deprecatedWhen`), and the attribute is reported only when the element matches it.

[`no-obsolete-attr`](/docs/rules/no-obsolete-attr) reports an attribute that the HTML Living Standard marks as a non-conforming, obsolete feature.

❌ Examples of **incorrect** code for this rule

```html
<a name="top">Top</a>
```

✅ Examples of **correct** code for this rule

```html
<a id="top">Top</a>
```
