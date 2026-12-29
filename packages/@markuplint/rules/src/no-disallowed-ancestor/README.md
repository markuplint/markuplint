---
id: no-disallowed-ancestor
description: Warns when an element is a descendant of an element that its content model forbids, or has an ancestor that its content model does not permit.
---

# `no-disallowed-ancestor`

Warns when an element is a descendant of an element that its content model explicitly forbids as an ancestor (`forbiddenAncestors`), or when one of its ancestors is not in the list that its content model permits (`permittedAncestors`), according to the [HTML Living Standard](https://html.spec.whatwg.org/). The settings are in [`@markuplint/html-spec`](https://github.com/markuplint/markuplint/tree/main/packages/%40markuplint/html-spec/src).

[`permitted-contents`](/docs/rules/permitted-contents) checks whether the content model of the parent allows a child. This rule is for elements that are also forbidden anywhere under a specific ancestor, not only as its direct child.

The specification limits the ancestors of the `main` element:

> A hierarchically correct main element is one whose ancestor elements are limited to html, body, div, form without an accessible name, and autonomous custom elements. Each main element must be a hierarchically correct main element.

Cite: [HTML Living Standard: The main element](https://html.spec.whatwg.org/multipage/grouping-content.html#the-main-element)

A component is treated as a custom element. A component with a matching [pretender](/docs/guides/beyond-html#pretenders) is checked as the element that the pretender specifies.

The accessible name of a `form` is computed with the recommended ARIA version. If it can't be determined from the source whether the `form` has a name, a `main` element in it is not reported. This happens when:

- the value of `aria-label` or `title` is dynamic (an expression or a template tag)
- it is unknown which element `aria-labelledby` refers to: its value is dynamic (`aria-labelledby={id}`), or a token matches no element in a tree that has an element with a dynamic `id` (`<p id={id}>`)
- `aria-labelledby` refers to an element whose text is unknown: an element that a pretender declares, or one whose content can't be determined
- a spread attribute after `aria-label`, `title` or `aria-labelledby` may override it, or a spread attribute may set an `aria-labelledby` that isn't written
- `aria-label`, `title` or `aria-labelledby` is a prop of a framework component that has an `as` attribute but no matching pretender, because the component may use the prop itself

An element that a component renders by itself is checked at the place where the component is used, and is reported on the component. For example, `<article><Layout /></article>` is reported when `Layout` renders a `<main>`. See [How rules interpret components and conditions](/docs/guides/beyond-html#what-the-rules-read).

The content of a `template` element belongs to a separate document fragment, so the elements in it have no ancestors outside the fragment, and the check stops at the `template` element. A `template` element that the template engine or the framework doesn't output as an element (one with a directive that renders its content, such as `x-if` of Alpine.js, or Vue's `<template v-if>`, `v-else-if`, `v-else`, `v-for` and `v-slot`) is not an HTML `template` element, so the check ignores it and continues with its ancestors. In React and Vue, any other `template` element (one without a directive, or with Vue's `v-show`) is an ordinary element whose children are in the document, so the check continues through it as through any other element.

The content of a declarative shadow root (`<template shadowrootmode>`) is handled in a similar way: the check covers only the elements inside it, not the host or the ancestors of the host. The content model says "ancestor elements", which in the DOM does not include the host of a shadow tree (the [shadow-including ancestor](https://dom.spec.whatwg.org/#concept-shadow-including-ancestor) does), so `<article><div><template shadowrootmode="open"><main></main></template></div></article>` is not reported. Rules about the accessibility tree, such as [`require-parent-role`](/docs/rules/require-parent-role), do continue to the host, because that tree is built from the flat tree.

❌ Examples of **incorrect** code for this rule

```html
<address>
  <div>
    <address>Nested address</address>
  </div>
</address>
```

```html
<section>
  <main>Main content</main>
</section>
```

```html
<form aria-label="Search">
  <main>Main content</main>
</form>
```

✅ Examples of **correct** code for this rule

```html
<address>Contact information</address>
```

```html
<body>
  <div>
    <main>Main content</main>
  </div>
</body>
```

```html
<x-layout>
  <main>Main content</main>
</x-layout>
```
