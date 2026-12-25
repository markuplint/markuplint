---
id: no-obsolete-element
description: Warns when there is an element the HTML Living Standard marks as a non-conforming, obsolete feature, or an SVG element that SVG 2 and its modules do not define.
---

# `no-obsolete-element`

Warns when there is an element the [HTML Living Standard](https://html.spec.whatwg.org/multipage/obsolete.html#non-conforming-features) marks as a non-conforming, obsolete feature. Authors must not use it.

The SVG 1.1 elements that [SVG 2](https://w3c.github.io/svgwg/svg2-draft/changes.html) and [SVG Animations](https://w3c.github.io/svgwg/specs/animations/#ChangesSinceSVG11) removed (`tref`, `font-face`, `cursor`, `animateColor`, ...) are also reported. So is `discard`: SVG 2 [moved](https://w3c.github.io/svgwg/svg2-draft/changes.html#structure) it to SVG Animations, but that module does not define it. It is defined only in SVG Tiny 1.2.

The rule uses the `obsolete` flag in the spec data bundled with Markuplint for HTML, SVG and MathML elements. No MathML element has this flag today.

[`no-deprecated-element`](/docs/rules/no-deprecated-element) reports an element that is merely marked deprecated (not yet removed from the spec).

❌ Examples of **incorrect** code for this rule

```html
<font></font>
<big></big>
<marquee></marquee>
<svg>
  <text><tref xlink:href="#t" /></text>
</svg>
```

✅ Examples of **correct** code for this rule

```html
<span style="font-size: larger"></span>
```
