---
id: no-disallowed-ancestor
description: Warns when an element appears as a descendant of an ancestor its content model forbids, or whose ancestors its content model limits.
---

# `no-disallowed-ancestor`

Warns when an element appears as a descendant of an ancestor element its content model explicitly forbids (`forbiddenAncestors`), or when one of its ancestors is not among those its content model limits it to (`permittedAncestors`), according to the [HTML Living Standard](https://html.spec.whatwg.org/). It has settings in [`@markuplint/html-spec`](https://github.com/markuplint/markuplint/tree/main/packages/%40markuplint/html-spec/src).

Whether a child is allowed by the parent's own content model at all is [`permitted-contents`](/docs/rules/permitted-contents)'s concern, not this rule's — some elements are additionally forbidden from appearing anywhere further down the tree under a specific ancestor, not just as its direct child.

The `main` element is limited to the ancestors the specification lists:

> A hierarchically correct main element is one whose ancestor elements are limited to html, body, div, form without an accessible name, and autonomous custom elements. Each main element must be a hierarchically correct main element.

Cite: [HTML Living Standard: The main element](https://html.spec.whatwg.org/multipage/grouping-content.html#the-main-element)

A component counts as a custom element, and a component that a [pretender](/docs/guides/beyond-html#pretenders) stands for is judged by the element it stands for. The accessible name of a `form` is computed with the recommended ARIA version. Where the name is not known until it is rendered (a dynamic value of `aria-label` or `title`: an expression or a template tag, or an `aria-labelledby` that may refer to an element the markup does not tell: `aria-labelledby={id}`, a token that refers to no element in a tree that has `<p id={id}>`, or a token that refers to an element whose text the markup does not tell: an element that a pretender declares, or one whose content is not known; an `aria-label`, `title` or `aria-labelledby` that a framework component written with a bare `as` attribute may take for itself, or that a spread attribute after it may override; or an `aria-labelledby` that is not written but a spread attribute may set), the `form` may have a name or not at runtime, so a `main` element in it is not reported.

An element that a component renders by itself is judged where the component is used, and is reported on the component: `<article><Layout /></article>` is reported when `Layout` renders a `<main>`. See [what the rules read](/docs/guides/beyond-html#what-the-rules-read).

The content of a `template` element belongs to a separate document fragment, so the elements in it have no ancestors: the check does not go beyond a `template` element. A `template` element that the template engine or the framework renders away (a directive of a template engine, or Vue's `<template v-if>`, `v-else-if`, `v-else`, `v-for` and `v-slot`) is not an HTML `template` element, and the check looks through it. In React and Vue, a `template` element that is not rendered away (one without a directive, or with Vue's `v-show`) is an ordinary element whose children are in the document, so the check goes through it as through any other element.

The content of a declarative shadow root (`<template shadowrootmode>`) is likewise judged by the elements inside it: the check does not go on to the host or to the ancestors of the host. The content model says "ancestor elements", which in the DOM does not include the host of a shadow tree (the [shadow-including ancestor](https://dom.spec.whatwg.org/#concept-shadow-including-ancestor) does), so `<article><div><template shadowrootmode="open"><main></main></template></div></article>` is not reported. The rules about the accessibility tree, such as [`require-parent-role`](/docs/rules/require-parent-role), go on to the host, as that tree is built from the flat tree.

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
