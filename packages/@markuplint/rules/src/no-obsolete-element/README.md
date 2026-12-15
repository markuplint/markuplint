---
id: no-obsolete-element
description: Warns when there is an element the HTML Living Standard marks as a non-conforming, obsolete feature, or an SVG element that SVG 2 and its modules do not define.
---

# `no-obsolete-element`

Warns when there is an element the [HTML Living Standard](https://html.spec.whatwg.org/multipage/obsolete.html#non-conforming-features) marks as a non-conforming, obsolete feature — authors must not use it. The elements of SVG 1.1 that [SVG 2](https://w3c.github.io/svgwg/svg2-draft/changes.html) and [SVG Animations](https://w3c.github.io/svgwg/specs/animations/#ChangesSinceSVG11) removed (`tref`, `font-face`, `cursor`, `animateColor`, ...) are reported in the same way, and so is `discard`, which SVG 2 [moved](https://w3c.github.io/svgwg/svg2-draft/changes.html#structure) to SVG Animations, a module that does not define it (SVG Tiny 1.2 is its only definition).

The rule reads the `obsolete` flag of the spec data bundled with markuplint, for elements of HTML, SVG and MathML. No MathML element carries it today.

An element merely marked deprecated (not yet removed from the spec) is [`no-deprecated-element`](/docs/rules/no-deprecated-element)'s concern.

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
