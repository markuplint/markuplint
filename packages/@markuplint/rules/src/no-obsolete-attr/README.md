---
id: no-obsolete-attr
description: Warns when there is an attribute the HTML Living Standard marks as a non-conforming, obsolete feature.
---

# `no-obsolete-attr`

Warns when there is an attribute the [HTML Living Standard](https://html.spec.whatwg.org/multipage/obsolete.html#non-conforming-features) marks as a non-conforming, obsolete feature. Authors must not use it. The attributes that [SVG 2](https://w3c.github.io/svgwg/svg2-draft/changes.html) removed (`xlink:type`, `baseProfile`, `version` of `<svg>`, ...) are also reported on SVG elements.

[`no-deprecated-attr`](/docs/rules/no-deprecated-attr) reports an attribute that is merely marked deprecated (not yet removed from the spec).

❌ Examples of **incorrect** code for this rule

```html
<link rel="alternate" href="/feed" charset="utf-8" />
```

✅ Examples of **correct** code for this rule

```html
<link rel="alternate" href="/feed" />
```
