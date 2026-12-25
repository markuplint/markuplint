---
id: no-broken-fragment-link
description: Checks whether the fragment of a hyperlink refers to an ID that exists in the same document.
---

# `no-broken-fragment-link`

Checks whether the fragment of a hyperlink (`<a href="#…">` or `<area href="#…">`) refers to an ID that exists in the same document, per [HTML Living Standard § Scrolling to a fragment](https://html.spec.whatwg.org/multipage/browsing-the-web.html#scrolling-to-a-fragment).

Split out of the former `no-refer-to-non-existent-id` rule. HTML LS does not treat a broken fragment link as a conformance violation: scrolling to a fragment does nothing when its target is absent. The default severity of this rule is therefore `warning`, while that of [`no-refer-to-non-existent-id`](/docs/rules/no-refer-to-non-existent-id) is `error`.

With the `fragmentRefersNameAttr` option, a fragment may also match the value of an element's `name` attribute.

A file that is only part of a page (a component of a framework, or an HTML file without a doctype and an `html` element) is not checked, because the target may be in another file of the page. A whole document is checked (`<!doctype html><html>`, or a file for which `parserOptions.documentMode` is set to `document`).

❌ Examples of **incorrect** code for this rule

```html
<a href="#baz">Fragment link</a>
<section id="qux">...</section>
```

✅ Examples of **correct** code for this rule

```html
<a href="#baz">Fragment link</a>
<section id="baz">...</section>
```
