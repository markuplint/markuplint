---
id: heading-levels-match-aria
description: Warn when the HTML computed heading level and the accessibility heading level differ
---

# `heading-levels-match-aria`

Warns when an `h1`–`h6` element's [HTML computed heading level](https://html.spec.whatwg.org/multipage/sections.html#get-an-element%27s-computed-heading-level) differs from the accessibility-exposed heading level (`aria-level` of the heading role).

> Increment level by the result of getting an element's computed heading offset given element.

> If level is greater than 9, then return 9.

Cite: [HTML Living Standard — Get an element's computed heading level](https://html.spec.whatwg.org/multipage/sections.html#get-an-element%27s-computed-heading-level)

Under the current [HTML-AAM mapping for `h1`–`h6`](https://w3c.github.io/html-aam/#el-h1-h6), the implicit `aria-level` is still the tag-name rank, so `headingoffset` / `headingreset` can make the outline level and the AT-exposed level diverge. An explicit `aria-level` can diverge as well. HTML allows that split; this rule surfaces it as a warning so authors can decide.

When a `headingoffset` or `headingreset` is known only at run time (`headingoffset={n}` of a framework), the HTML level may be more than one value; the heading is reported only when the accessibility level is none of them. The same holds for an offset that a spread attribute (`{...props}`) or a component that no pretender resolved might give, and for the offset of the usage site above a file that is a part of a page (a component, a partial, a JSX file, an HTML file that does not begin with a doctype or an `html` element) or above the content of a `template` element: an offset only adds, so `<h2 aria-level="1">` of such a file is reported, and `<h2 aria-level="3">` is not.

❌ Examples of **incorrect** code for this rule

<!-- prettier-ignore -->
```html
<section headingoffset="1">
  <h1>Section</h1>
</section>
```

<!-- prettier-ignore -->
```html
<h1 aria-level="3">Title</h1>
```

✅ Examples of **correct** code for this rule

```html
<h2>Section</h2>
```

```html
<div headingoffset="2">
  <h1 headingreset>Title</h1>
</div>
```

Elements that are not HTML `h1`–`h6` (for example `<div role="heading" aria-level="2">`) have no HTML computed heading level, so this rule does not compare them.
