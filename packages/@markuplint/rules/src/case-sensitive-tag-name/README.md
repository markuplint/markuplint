---
id: case-sensitive-tag-name
description: Warns if tag names are not consistently lowercase or uppercase.
---

# `case-sensitive-tag-name`

Warns if tag names are not consistently lowercase or uppercase. Unlike HTML elements, foreign elements (SVG or MathML) are case-sensitive, so this rule does not apply to them.

> Tags contain a **tag name**, giving the element's name. HTML elements all have names that only use ASCII alphanumerics. In the HTML syntax, tag names, even those for foreign elements, may be written with any mix of lower- and uppercase letters that, when converted to all-lowercase, matches the element's tag name; tag names are case-insensitive.

Cite: [HTML Living Standard 13.1.2 Elements](https://html.spec.whatwg.org/multipage/syntax.html#syntax-tag-name:~:text=Tags%20contain%20a,are%20case%2Dinsensitive.)

Markuplint's HTML parser doesn't distinguish the case of custom element names, and this rule treats them in the same way as standard HTML elements. However, a custom element name can't contain uppercase letters in the first place. Keep this in mind when you configure the rule.

A tag that is omitted in the source (`<tbody>`, for example) is not reported. An element whose name is given by a string (`<component is="p">` in Vue, `#{"p"}` in Pug) is not reported either.

❌ Examples of **incorrect** code for this rule

<!-- prettier-ignore-start -->
```html
<DIV><p>lorem</p></DIV>
<IMG src="path/to">
```
<!-- prettier-ignore-end -->

✅ Examples of **correct** code for this rule

<!-- prettier-ignore-start -->
```html
<div></div>
<svg><textPath></textPath></svg>
```
<!-- prettier-ignore-end -->
