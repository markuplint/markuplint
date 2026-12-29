---
id: no-refer-to-non-existent-id
description: Check that every ID specified in for, form, aria-*, and similar attributes exists in the same tree.
---

# `no-refer-to-non-existent-id`

Check that every **ID**, or each ID in a **list of IDs**, specified in `for`, `form`, `aria-*`, and similar attributes exists in the same tree. Character references are resolved before the IDs are compared.

A reference can't reach an ID in another tree. The document is one tree. The content of each `template` element is a tree of its own, and so is each declarative shadow root. In React and Vue, the children of a `template` element without a directive belong to the document tree.

A `template` element that attaches a declarative shadow root belongs to no tree, so its references are not checked. Neither are those of a `template` element that may attach one: its parent is not in the file or is a component, or `shadowrootmode` is a dynamic value.

The rule reports nothing for a tree that contains any of the following, because the missing ID may be there:

- An element whose `id` is set by code (`<h2 id={x}>`)
- An element with a spread attribute that may set or override the `id`: `<h2 {...props}>`, a template language block in place of an attribute (`<h2 <?= $attrs ?>>`), `&attributes` in Pug, or a Vue binding whose name is an expression (`:[key]`). A spread attribute before the `id` doesn't count, because the `id` overrides it
- An element with an attribute that replaces its children with markup (`v-html`, `x-html`, `dangerouslySetInnerHTML`, or `set:html` in Astro)
- A component without a matching [pretender](/docs/guides/beyond-html#pretenders). In Vue, this includes a kebab-case tag such as `<my-comp>`, which Vue resolves to a component unless the project configures it as a custom element. It doesn't include Vue's built-in components, which render what is written in them
- A component whose pretender has an unknown entry (`{ dynamic: true }`) in `contents`
- In JSX, MDX and Svelte, a component without written children that has a spread or a `children` attribute (`<Card {...props} />`), because these can give it the children. It doesn't include a component whose pretender renders none (`slots: null`)
- A component whose pretender declares an element that may have attributes that are not declared (`dynamicAttrs`)
- Unknown content: `{children}`, a template language block that is neither a condition nor a loop, such as an include, or a `slot` in Vue, Svelte, and Astro

A tree is still checked when the pretender of a component declares its `contents`. The IDs of the elements declared in `contents` and of the slot wrappers belong to the tree that the component is in, so you can refer to them. The exception is a component that a declarative shadow root is attached to, because the shadow root is rendered in their place. If a declared element has a dynamic `id`, takes over a spread attribute from the place where the component is used, or is itself a component name, the rule reports nothing for the tree, as in the list above.

A file that is only a part of a page (a framework component, or an HTML file without a doctype and an `html` element) is combined with another file, which may contain the ID. The rule reports nothing for the document tree of such a file. It checks a whole document (`<!doctype html><html>`) and a file that `parserOptions.documentMode` declares as `document`.

This rule doesn't check a hyperlink **fragment** (`<a href="#…">` / `<area href="#…">`). [`no-broken-fragment-link`](/docs/rules/no-broken-fragment-link) does. It is a separate rule because the HTML Living Standard doesn't treat a broken fragment link as a conformance violation, unlike the `DOMID`-typed attributes and ARIA ID references that this rule covers.

❌ Examples of **incorrect** code for this rule

```html
<label for="foo">Text Field</label><input id="bar" type="text" />
```

✅ Examples of **correct** code for this rule

```html
<label for="foo">Text Field</label><input id="foo" type="text" />
```
