---
id: require-h1
description: Warn if there is no level-1 heading in the document.
---

# `require-h1`

Warn if there is no level-1 heading in the document.

A level-1 heading is an element whose accessibility heading level is `1`, or whose [HTML computed heading level](https://html.spec.whatwg.org/multipage/sections.html#get-an-element%27s-computed-heading-level) is `1` while its computed role is still `heading`. A component whose [pretender](/docs/guides/beyond-html#pretenders) is an `h1` is also a level-1 heading. Under the current HTML-AAM mapping, an `h1` with `headingoffset` still has accessibility level 1, so it satisfies this rule. [`heading-levels-match-aria`](/docs/rules/heading-levels-match-aria) reports the mismatch between the two levels.

A heading whose accessibility heading level is not `1` (because of an explicit `aria-level`) is also treated as a level-1 heading when its HTML computed heading level may be `1`. This happens when a `headingoffset` or `headingreset` can't be determined from the source: its value is known only at run time (`headingoffset={n}`, `headingreset={cond}` in a framework), or a spread attribute or a component without a matching [pretender](/docs/guides/beyond-html#pretenders) may set it. A heading whose `aria-level` itself is known only at run time (`aria-level={a}`), or may be overridden by a spread attribute, is treated as a level-1 heading too.

This rule is based on [Techniques H42](https://www.w3.org/WAI/WCAG22/Techniques/html/H42) for [Success Criterion 1.3.1](https://www.w3.org/TR/WCAG/#info-and-relationships) in WCAG, [Practices for skipping heading level](https://developer.mozilla.org/en-US/docs/Web/HTML/Element/Heading_Elements#Accessibility_concerns) and [Web Accessibility Tutorials - Headings](https://www.w3.org/WAI/tutorials/page-structure/headings/).

The document itself must have the level-1 heading. The content of a `template` element and a declarative shadow root are separate trees, and it can't be determined from the source where they are inserted, so a heading in them doesn't satisfy the rule. In React and Vue, the children of a `template` element without a directive belong to the document tree.

When a template language outputs the element name (`<h<%= level %>>`), the element may be an `h1`, so a document that contains one is not reported. Neither is a document in which a component without a matching pretender, an expression or a slot may render the heading (`<body><%= yield %></body>` in eRuby), or one with an attribute that gives the content (`v-html`), unless it is in an element that can't contain headings (`<title>`, `<p>`). Code that outputs only text (`{text}` in Svelte, `{{ text }}` in Vue, `<%= text %>` in EJS) and a custom element (`<my-el>`) are not treated as ones that may render a heading. An `h1` that a component itself renders is treated as a heading of the document. See [How rules interpret components and conditions](/docs/guides/beyond-html#what-the-rules-read).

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
