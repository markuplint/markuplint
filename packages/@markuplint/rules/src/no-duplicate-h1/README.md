---
id: no-duplicate-h1
description: Warn if there is more than one level-1 heading in the document.
---

# `no-duplicate-h1`

Warn if there is more than one level-1 heading in a tree.

A level-1 heading is an element whose accessibility heading level is `1`, or whose [HTML computed heading level](https://html.spec.whatwg.org/multipage/sections.html#get-an-element%27s-computed-heading-level) is `1` while its computed role is still `heading` — the same contract as [`require-h1`](/docs/rules/require-h1). A heading whose accessibility heading level is not `1` (an explicit `aria-level`) and whose HTML computed heading level only may be `1`, because the markup does not tell a `headingoffset` or `headingreset` (one known only at run time, `headingoffset={n}`, `headingreset={cond}` of a framework; or one that a spread attribute or a component that no pretender resolved may give), is not counted as a second one. When the rule is applied to a document fragment (`in-document-fragment`), the fragment is read as a document of its own: the offset of its usage site is not taken into account.

This rule is based on [Techniques H42](https://www.w3.org/WAI/WCAG22/Techniques/html/H42) for [Success Criterion 1.3.1](https://www.w3.org/TR/WCAG/#info-and-relationships) in WCAG, [Practices for skipping heading level](https://developer.mozilla.org/en-US/docs/Web/HTML/Element/Heading_Elements#Accessibility_concerns) and [Web Accessibility Tutorials - Headings](https://www.w3.org/WAI/tutorials/page-structure/headings/).

Level-1 headings are counted by tree: the content of a `template` element and a declarative shadow root are trees of their own, where it is not known from the markup where they are inserted, so a heading in them does not duplicate one of the document. In React and Vue, the children of a `template` element without a directive are in the tree of the document.

Headings in different branches of a condition (`{#if}` and `{:else}` of Svelte, `v-if` and `v-else` of Vue, `a ? … : …` of JSX and Astro, `<% if %>` and `<% else %>` of a [template language](/docs/guides/beyond-html#branches)) are never rendered together, so they are not compared with each other. A heading that a component renders by itself is counted, and is reported on the component. See [what the rules read](/docs/guides/beyond-html#what-the-rules-read).

Split out of the former `required-h1` rule, alongside [`require-h1`](/docs/rules/require-h1).

❌ Examples of **incorrect** code for this rule

```html
<html>
  <body>
    <h1>heading</h1>
    <main>
      <h1>another heading</h1>
    </main>
  </body>
</html>
```

```html
<html>
  <body>
    <h1>heading</h1>
    <div role="heading" aria-level="1">another</div>
  </body>
</html>
```

✅ Examples of **correct** code for this rule

```html
<html>
  <body>
    <h1>heading</h1>
    <main>
      <h2>subheading</h2>
    </main>
  </body>
</html>
```
