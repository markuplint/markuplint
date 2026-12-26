---
id: no-skipped-heading-level
description: Warns for skipped heading levels
---

# `no-skipped-heading-level`

Warns for skipped heading levels.

> Each heading following another heading lead in the outline must have a heading level that is less than, equal to, or 1 greater than lead's heading level.

Cite: [HTML Living Standard 4.3.11 Headings and outlines](https://html.spec.whatwg.org/multipage/sections.html#headings-and-outlines-2:~:text=Each%20heading%20following%20another%20heading%20lead%20in%20the%20outline%20must%20have%20a%20heading%20level%20that%20is%20less%20than%2C%20equal%20to%2C%20or%201%20greater%20than%20lead%27s%20heading%20level.)

The rule compares the [HTML computed heading level](https://html.spec.whatwg.org/multipage/sections.html#get-an-element%27s-computed-heading-level): the native rank of `h1`–`h6` plus the `headingoffset` / `headingreset` on the element and its ancestors. It is neither the tag name alone nor the level exposed to accessibility APIs. An explicit `aria-level` is ignored.

When the value of `headingoffset` or `headingreset` is known only at run time (`headingoffset={n}` in a framework), a heading may have more than one level. The rule reports it only if a level is skipped at every level that the two headings may have. An offset only adds to the level, so an `h3` under `headingoffset={n}` after an `h1` is reported, but an `h4` after an `h2` under `headingoffset={n}` is not.

An offset is also unknown in these cases:

- A spread attribute (`{...props}`) or a component without a matching [pretender](/docs/guides/beyond-html#pretenders) may set it
- It may be set above the file, when the file is part of a page: a component, a partial, a JSX file, or an HTML file that doesn't begin with a doctype or an `html` element
- It may be set above the content of a `template` element

Two headings under the same ancestor share its offset, so a skip between them is still reported: `<section {...props}><h1>…</h1><h3>…</h3></section>`. A heading outside that ancestor is not reported when it follows one inside, because the offset of the one inside can be anything from 0 to 8. In a file that is part of a page, a heading inside that ancestor is not reported either when it follows one outside. The spread attribute may also set `headingreset`, and then the offset set above the file applies only to the heading outside.

When the previous heading depends on which branch of a condition is rendered, a heading is reported only if it skips a level after every heading that may come before it.

A component without a matching pretender, an expression, a slot or an attribute that gives the content (`v-html`) between two headings may render a heading that can't be determined from the source. The rule reports nothing for the second heading then: `<h1>…</h1>{children}<h3>…</h3>`. This doesn't apply to code that never renders a heading there: code in an element that can't contain headings (`<p>{text}</p>`), or an output that is only text (`{text}` in Svelte, `{{ text }}` in Vue, `<%= text %>` in EJS; in eRuby, `<%= %>` may render elements). A custom element (`<my-el>`) is not treated as one that may render a heading either.

A heading that a component itself renders is part of the sequence, at the position where the component renders it. If `Section` renders an `h2` before its children, the `h3` in `<h1>…</h1><Section><h3>…</h3></Section>` skips no level. A violation of such a heading is reported on the component. See [How rules interpret components and conditions](/docs/guides/beyond-html#what-the-rules-read).

When a template language outputs the element name (`<h<%= level %>>`), the level is unknown. The next heading is compared neither with that element nor with the headings before it.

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

The constraint applies only to a heading that _follows another heading lead_. The first heading of a document (or fragment) has no lead, so it may have any level. The content of a `template` element and a declarative shadow root are separate trees, and it can't be determined from the source where they are inserted, so the headings of each tree are a separate sequence. In React and Vue, the children of a `template` element without a directive belong to the document tree.

```html
<!-- Article fragment whose first heading is h3 -->
<h3>Section heading</h3>
<h4>Sub heading</h4>
```
