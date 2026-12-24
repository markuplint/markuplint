---
id: no-skipped-heading-level
description: Warns for skipped  heading levels
---

# `no-skipped-heading-level`

Warns for skipped heading levels.

> Each heading following another heading lead in the outline must have a heading level that is less than, equal to, or 1 greater than lead's heading level.

Cite: [HTML Living Standard 4.3.11 Headings and outlines](https://html.spec.whatwg.org/multipage/sections.html#headings-and-outlines-2:~:text=Each%20heading%20following%20another%20heading%20lead%20in%20the%20outline%20must%20have%20a%20heading%20level%20that%20is%20less%20than%2C%20equal%20to%2C%20or%201%20greater%20than%20lead%27s%20heading%20level.)

The heading level compared here is the [HTML computed heading level](https://html.spec.whatwg.org/multipage/sections.html#get-an-element%27s-computed-heading-level) (the native rank of `h1`–`h6` plus `headingoffset` / `headingreset` on inclusive ancestors), not the tag name alone and not the accessibility-exposed level. Explicit `aria-level` is ignored for this rule.

When a `headingoffset` or `headingreset` is known only at run time (`headingoffset={n}` of a framework), a heading may have more than one level. It is reported only when the skip holds for every level the two headings may have: an offset only adds, so an `h3` under `headingoffset={n}` after an `h1` is still reported, while an `h4` after an `h2` that is under `headingoffset={n}` is not. An offset that a spread attribute (`{...props}`) or a component that no pretender resolved might give is not known either, and neither is the offset of the usage site above a file that is a part of a page (a component, a partial, a JSX file, an HTML file that does not begin with a doctype or an `html` element) or above the content of a `template` element. Two headings below the same such ancestor have the same offset, so it does not hide a skip between them: `<section {...props}><h1>…</h1><h3>…</h3></section>` is reported. A heading outside that ancestor that follows one inside it is not reported, as the offset of the one inside is any of 0 to 8. In a file that is a part of a page, a heading inside that ancestor that follows one outside it is not reported either, as the spread may also set `headingreset`, which leaves the heading without the offset of the usage site that the one before it has.

When the heading before it depends on which branch of a condition is rendered, a heading is reported only when it skips a level after each of the headings that may come before it.

A heading that a component renders by itself is one of the sequence, where the component renders it: the `h3` of `<h1>…</h1><Section><h3>…</h3></Section>` skips no level when `Section` renders an `h2` before its children. Such a heading is reported on the component. See [what the rules read](/docs/guides/beyond-html#what-the-rules-read).

The level of an element whose name a template language gives (`<h<%= level %>>`) is not known, so the heading that follows it is not compared with it, nor with the headings before it.

<!-- prettier-ignore-end -->

❌ Examples of **incorrect** code for this rule

```html
<h1>Heading 1</h1>
<h3>Heading 3<!-- SKIPPED --></h3>
<h4>Heading 3</h4>
```

```html
<h1>Title</h1>
<section headingoffset="2">
  <h1>Section<!-- computed level 3: SKIPPED --></h1>
</section>
```

✅ Examples of **correct** code for this rule

```html
<h1>Heading 1</h1>
<h2>Heading 2</h2>
<h3>Heading 3</h3>
```

```html
<h1 headingoffset="1">Title</h1>
<h3>Section<!-- computed levels 2 then 3 --></h3>
```

The constraint applies only to a heading that _follows another heading lead_. A document (or fragment) whose first heading is at any level has no lead, so it is correct. The content of a `template` element and a declarative shadow root are trees of their own, where it is not known from the markup where they are inserted, so the headings of each tree are a sequence of their own. In React and Vue, the children of a `template` element without a directive are in the tree of the document.

```html
<!-- Article fragment whose first heading is h3 -->
<h3>Section heading</h3>
<h4>Sub heading</h4>
```
