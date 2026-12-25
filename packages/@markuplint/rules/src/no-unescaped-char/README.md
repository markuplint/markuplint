---
id: no-unescaped-char
description: "Warns when a literal less-than sign (or, in strict mode, a greater-than sign, a double quote, or a bare ampersand) isn't escaped with a character reference in text content or an attribute value."
---

# `no-unescaped-char`

Warns when a literal `<` appears unescaped in a text node or attribute value. [HTML Living Standard §13.1.4–4](https://html.spec.whatwg.org/multipage/syntax.html#syntax-charref) requires authors to escape a literal `<` and an "ambiguous ampersand". Everything else (`>`, `"`, and a bare `&` that isn't shaped like a reference) is conforming as is.

This rule doesn't check a `&name;`-shaped sequence with an unrecognized name. [`no-malformed-character-reference`](/docs/rules/no-malformed-character-reference) reports it, following parse5's own detection.

The rule doesn't check the text of an element where character references don't work (`script`, `style`, `xmp`, `iframe`, `noembed`, `noframes`, `plaintext`), because `&lt;` would be shown as written. The text of `title` and `textarea` may contain a `<` ([escapable raw text elements](https://html.spec.whatwg.org/multipage/syntax.html#escapable-raw-text-elements)), so it is reported only in strict mode. SVG and MathML elements with one of these names are checked like any other element. The content of a [CDATA section](https://html.spec.whatwg.org/multipage/syntax.html#cdata-sections) (`<![CDATA[a < b]]>`) is not checked, because nothing in it needs to be escaped.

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

When `true`, the rule also reports `>`, `"`, every bare `&`, and a `<` in the text of `title` and `textarea`. An entity-shaped sequence like `&amp;` is not reported in either mode. The default is `false`.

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
