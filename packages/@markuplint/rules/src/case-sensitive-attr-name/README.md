---
id: case-sensitive-attr-name
description: Warns if attribute names are not consistently lowercase or uppercase.
---

# `case-sensitive-attr-name`

Warns if attribute names are not consistently lowercase or uppercase.

The attribute names of foreign elements (SVG or MathML) are case-sensitive in the DOM, so the letter case set in the option is not applied to them. The rule reports a name that differs only in case from the name in the specification (`viewbox` or `VIEWBOX` for `viewBox` on an `<svg>`) and fixes it to the spelling in the specification, regardless of the option. A name that isn't in the specification is not checked. To resolve a report on an SVG or MathML element in the HTML syntax, use the spelling in the specification (`viewBox`), or turn the rule off for those elements with a `nodeRules` selector.

JSX and MDX are not checked, because their attribute names are JavaScript identifiers (`onClick`). Vue templates are checked in the same way as the HTML syntax.

> Attributes have a name and a value. Attribute names must consist of one or more characters other than controls, U+0020 SPACE, U+0022 ("), U+0027 ('), U+003E (>), U+002F (/), U+003D (=), and noncharacters. In the HTML syntax, attribute names, even those for foreign elements, may be written with any mix of ASCII lower and ASCII upper alphas.

Cite: [HTML Living Standard 13.1.2.3 Attributes](https://html.spec.whatwg.org/multipage/syntax.html#attributes-2:~:text=Attributes%20have%20a,upper%20alphas.)

❌ Examples of **incorrect** code for this rule

```html
<div DATA-ATTR></div>
<div Data-Attr></div>
```

✅ Examples of **correct** code for this rule

```html
<div data-attr></div>
```
