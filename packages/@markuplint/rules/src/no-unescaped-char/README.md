---
id: no-unescaped-char
description: "Warns when a literal less-than sign (or, in strict mode, a greater-than sign, a double quote, or a bare ampersand) isn't escaped with a character reference in text content or an attribute value."
---

# `no-unescaped-char`

Warns when a literal `<` appears unescaped in a text node or attribute value. [HTML Living Standard §13.1.4–4](https://html.spec.whatwg.org/multipage/syntax.html#syntax-charref) requires authors to escape a literal `<` and an "ambiguous ampersand" — everything else (`>`, `"`, and a bare `&` that isn't shaped like a reference attempt) is conforming as-is.

A `&name;`-shaped sequence with an unrecognized name is [`no-malformed-character-reference`](/docs/rules/no-malformed-character-reference)'s concern, not this rule's — it mirrors parse5's own detection of that case.

The text of an element that has no character references (`script`, `style`, `xmp`, `iframe`, `noembed`, `noframes`, `plaintext`) is not checked, as `&lt;` in it is shown as it is written. The text of `title` and `textarea` may have a `<` in it ([escapable raw text elements](https://html.spec.whatwg.org/multipage/syntax.html#escapable-raw-text-elements)), so one is reported only in strict mode. The elements of SVG and MathML that have one of these names are checked as any other, except for what is in a [CDATA section](https://html.spec.whatwg.org/multipage/syntax.html#cdata-sections) (`<![CDATA[a < b]]>`), where nothing is to be escaped.

❌ Examples of **incorrect** code for this rule

<!-- prettier-ignore-start -->
```html
<div id="a"> < </div>
```
<!-- prettier-ignore-end -->

✅ Examples of **correct** code for this rule

<!-- prettier-ignore-start -->
```html
<div id="a"> &lt; </div>
<div id="a"> > & " </div>
<img src="path/to?a=b&c=d">
```
<!-- prettier-ignore-end -->

---

## Details

### Setting `strict` option {#setting-strict-option}

When `true`, also flags `>`, `"`, and every bare `&` (an entity-shaped sequence like `&amp;` is still exempt either way), and a `<` in the text of `title` and `textarea`. Off by default.

```json
{
  "no-unescaped-char": {
    "options": {
      "strict": true
    }
  }
}
```

❌ Examples of **incorrect** code with `strict: true`

<!-- prettier-ignore-start -->
```html
<div id="a"> > < & " </div>
<img src="path/to?a=b&c=d">
```
<!-- prettier-ignore-end -->
