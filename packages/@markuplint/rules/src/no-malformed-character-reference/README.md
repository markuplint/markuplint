---
id: no-malformed-character-reference
description: Warns when a character reference is malformed, such as an unknown name, a missing semicolon, or a numeric reference to a NULL, surrogate, control, noncharacter, or out-of-range code point.
---

# `no-malformed-character-reference`

Warns when a `&...;`-shaped character reference is malformed: an unrecognized name, a missing terminating semicolon, or a numeric reference to a NULL, surrogate, control, noncharacter, or out-of-Unicode-range code point.

> In certain cases described in other sections, text may be mixed with **character references**. These can be used to escape characters that couldn't otherwise legally be included in text.

Cite: [HTML Living Standard 13.1.4 Character references](https://html.spec.whatwg.org/multipage/syntax.html#syntax-charref:~:text=In%20certain%20cases%20described%20in%20other%20sections%2C%20text%20may%20be%20mixed%20with%20character%20references.%20These%20can%20be%20used%20to%20escape%20characters%20that%20couldn%27t%20otherwise%20legally%20be%20included%20in%20text.)

This rule reports the errors of the parse5 tokenizer that the built-in `parseError` check can also report. They are reported under the name of this rule, so you can enable or disable them and set the severity and the reason in the same way as for any other rule.

[`no-unescaped-char`](/docs/rules/no-unescaped-char), not this rule, reports a literal `<` and an ambiguous ampersand that isn't written as a `&...;`-shaped sequence.

An unrecognized name is also reported in an attribute value (`<a href="?a=1&b;c">`). The HTML parser raises no error there, but the syntax doesn't allow it. A number that a template language outputs (`&#<%= code %>;`) is unknown, so it is not reported.

❌ Examples of **incorrect** code for this rule

```html
<p>&xyz;</p>
<p>&amp text</p>
<p>&#;</p>
<p>&#x110000;</p>
<a href="?a=1&b;c">text</a>
```

✅ Examples of **correct** code for this rule

```html
<p>&amp; text</p>
<p>&#65;</p>
```
