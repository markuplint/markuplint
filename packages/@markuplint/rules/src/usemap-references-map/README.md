---
id: usemap-references-map
description: Require that an img element's `usemap` attribute is a valid hash-name reference to a map element.
---

# `usemap-references-map`

Per the [HTML Living Standard](https://html.spec.whatwg.org/multipage/image-maps.html#attr-hyperlink-usemap), the `usemap` attribute on an `<img>` element "must be a valid [hash-name reference](https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#valid-hash-name-reference) to a `map` element". This is a `#` followed by a string that exactly matches the `name` attribute of a `<map>` element in the same tree.

The reference is matched by `name`, not `id`. [`no-refer-to-non-existent-id`](../no-refer-to-non-existent-id/) only checks `id` references, so it doesn't report a missing or misspelled `usemap` target. This rule does.

A file that is only a part of a page (a framework component, or an HTML file without a doctype and an `html` element) is not checked, because it is combined with another file, which may contain the target. A whole document (`<!doctype html><html>`, or a file that `parserOptions.documentMode` declares as `document`) is checked.

❌ Examples of **incorrect** code for this rule

```html
<img src="shapes.png" alt="" usemap="#nonexistent" />
```

✅ Examples of **correct** code for this rule

```html
<img src="shapes.png" alt="" usemap="#shapes" />
<map name="shapes">
  <area shape="rect" coords="25,25,125,125" href="red.html" alt="Red box." />
</map>
```
