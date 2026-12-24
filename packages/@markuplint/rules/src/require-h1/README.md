---
id: require-h1
description: Warn if there is no level-1 heading in the document.
---

# `require-h1`

Warn if there is no level-1 heading in the document.

A level-1 heading is an element whose accessibility heading level is `1`, or whose [HTML computed heading level](https://html.spec.whatwg.org/multipage/sections.html#get-an-element%27s-computed-heading-level) is `1` while its computed role is still `heading`. Under the current HTML-AAM mapping, an `h1` with `headingoffset` still exposes accessibility level 1, so it still satisfies this rule; the HTML↔a11y mismatch is covered by [`heading-levels-match-aria`](/docs/rules/heading-levels-match-aria). A heading whose accessibility heading level is not `1` (an explicit `aria-level`) and whose HTML computed heading level may be `1`, because the markup does not tell a `headingoffset` or `headingreset` (one known only at run time, `headingoffset={n}`, `headingreset={cond}` of a framework; or one that a spread attribute or a component that no pretender resolved may give), is taken for a level-1 heading.

This rule is based on [Techniques H42](https://www.w3.org/WAI/WCAG22/Techniques/html/H42) for [Success Criterion 1.3.1](https://www.w3.org/TR/WCAG/#info-and-relationships) in WCAG, [Practices for skipping heading level](https://developer.mozilla.org/en-US/docs/Web/HTML/Element/Heading_Elements#Accessibility_concerns) and [Web Accessibility Tutorials - Headings](https://www.w3.org/WAI/tutorials/page-structure/headings/).

The level-1 heading of the document is what is required: the content of a `template` element and a declarative shadow root are trees of their own, where it is not known from the markup where they are inserted, so a heading in them does not satisfy it. In React and Vue, the children of a `template` element without a directive are in the tree of the document.

An element whose name a template language gives (`<h<%= level %>>`) may be an `h1`, so a document that has one is not reported. An `h1` that a component renders by itself is one of the document. See [what the rules read](/docs/guides/beyond-html#what-the-rules-read).

Split out of the former `required-h1` rule, alongside [`no-duplicate-h1`](/docs/rules/no-duplicate-h1).

❌ Examples of **incorrect** code for this rule

```html
<html>
  <head>
    <title>page</title>
  </head>
  <body>
    <main>
      <p>text</p>
    </main>
  </body>
</html>
```

✅ Examples of **correct** code for this rule

```html
<html>
  <head>
    <title>page</title>
  </head>
  <body>
    <main>
      <h1>heading</h1>
      <p>text</p>
    </main>
  </body>
</html>
```

```html
<html>
  <body>
    <div role="heading" aria-level="1">heading</div>
  </body>
</html>
```
