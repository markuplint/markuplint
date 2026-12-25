---
id: heading-levels-match-aria
description: Warns when the HTML computed heading level and the accessibility heading level differ
---

# `heading-levels-match-aria`

Warns when an `h1`–`h6` element's [HTML computed heading level](https://html.spec.whatwg.org/multipage/sections.html#get-an-element%27s-computed-heading-level) differs from the accessibility-exposed heading level (`aria-level` of the heading role).

> Increment level by the result of getting an element's computed heading offset given element.

> If level is greater than 9, then return 9.

Cite: [HTML Living Standard — Get an element's computed heading level](https://html.spec.whatwg.org/multipage/sections.html#get-an-element%27s-computed-heading-level)

Under the current [HTML-AAM mapping for `h1`–`h6`](https://w3c.github.io/html-aam/#el-h1-h6), the implicit `aria-level` is still the rank given by the tag name, so `headingoffset` or `headingreset` can make the outline level differ from the level exposed to assistive technologies. An explicit `aria-level` can differ as well. HTML allows this, so the rule only warns and leaves the decision to you.

If the value of `headingoffset` or `headingreset` is known only at run time (`headingoffset={n}` in a framework), the heading may have more than one possible HTML level. It is reported only when the accessibility level matches none of them. The same applies to an offset that may come from:

- a spread attribute (`{...props}`) or a component without a matching pretender
- the page or component that uses the file, if the file is only part of a page (a component, a partial, a JSX file, or an HTML file that doesn't begin with a doctype or an `html` element)
- the place where the content of a `template` element is inserted

An offset can only increase the level, so in such a file `<h2 aria-level="1">` is reported and `<h2 aria-level="3">` is not.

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
