---
id: no-unclosed-element-at-eof
description: Disallow an element that requires an end tag from being left open at the end of the document.
---

# `no-unclosed-element-at-eof`

It is a parse error to reach the end of the file while an element other than `dd`, `dt`, `li`, `optgroup`, `option`, `p`, `rb`, `rp`, `rt`, `rtc`, `tbody`, `td`, `tfoot`, `th`, `thead`, `tr`, `body`, or `html` is still open, per [HTML Living Standard §13.2.6.4.7 (the "in body" insertion mode, "An end-of-file token")](https://html.spec.whatwg.org/multipage/parsing.html#parsing-main-inbody).

An element in that list may be left open at the end of the file without a parse error. Any other element, such as `<picture>`, must have an explicit end tag.

An end tag that closes nothing is ignored, as in the HTML parser: in `<picture><img></span>`, the `picture` is still open at the end of the file.

In a template language, the end tag of an element may be in only one [branch of a condition](/docs/guides/beyond-html#branches) (`<div><?php if ($a): ?></div><?php endif; ?>`). The element is still open at the end of the file when another branch is rendered, so it is reported. It is not reported when another condition also has an end tag for it, because conditions are not compared with each other.

A self-closing tag closes an SVG or MathML element (`<svg />`), and any element or component in JSX, Vue, Svelte, Astro, and MDX (`<Footer />`). The HTML parser ignores the `/` on an HTML element, so in an HTML file `<div />` is still open.

❌ Examples of **incorrect** code for this rule

<!-- prettier-ignore -->
```html
<picture><img src="photo.jpg" alt="" />
```

✅ Examples of **correct** code for this rule

```html
<picture><img src="photo.jpg" alt="" /></picture>
```
