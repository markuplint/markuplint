---
id: no-duplicate-attr
description: Warns when an element has duplicate attributes. Names are compared in the same way as in the DOM or the framework.
---

# `no-duplicate-attr`

Warns when an element has duplicate **attributes**. Names are compared in the same way as in the DOM or the framework.

On an HTML element or a custom element, attribute names are compared without regard to ASCII case. They are compared as written on an SVG or MathML element whose attributes a framework sets through the DOM API (in JSX, for example). The props of a component are also compared as written, so `<Foo fooBar foobar />` is not a duplicate.

> There must never be two or more attributes on the same start tag whose names are an ASCII case-insensitive match for each other.

Cite: [HTML Living Standard 13.1.2.3 Attributes](https://html.spec.whatwg.org/multipage/syntax.html#attributes-2:~:text=There%20must%20never%20be%20two%20or%20more%20attributes%20on%20the%20same%20start%20tag%20whose%20names%20are%20an%20ASCII%20case%2Dinsensitive%20match%20for%20each%20other.)

Two attributes in different [branches of a condition](/docs/guides/beyond-html#branches) in a template language (`<p <?php if ($a): ?> class="a" <?php else: ?> class="b" <?php endif; ?>>`) are never on the same rendered tag, so they are not duplicates.

The auto-fix removes the attribute that has no effect: the later one in HTML and Vue, and the earlier one in JSX, MDX and on Astro components. It removes nothing when the other attribute is in a branch (`<p <?php if ($a): ?> class="a" <?php endif; ?> class="b">`), because either of them may take effect. It also removes nothing when one attribute is written under two names in JSX (`className` and `class`). In a browser the later one takes effect, but in server-rendered HTML the earlier one does.

A framework directive is not a DOM attribute, so its name is compared in the way that the framework detects duplicates:

- Vue and Svelte compare names as written, including modifiers. Two `@keydown.enter` or two `:class` are duplicates. `@keydown.enter` and `@keydown.space`, `@keydown` and `@KEYDOWN`, and `@click` and `v-on:click` are not. `:class` and `class` are not either, because Vue merges them.
- In Vue, bound attributes that resolve to the same key are also duplicates, because Vue keeps the first and drops the others without an error. Examples are `:id.prop` and `.id`, `:id.attr` and `v-bind:id.attr`, `:view-box.camel` and `:viewBox`, and `:id.foo` and `:id` (Vue ignores a modifier that it doesn't know).
- Svelte allows any number of the same `on:`, `use:` and `bind:this`.
- Alpine and htmx use the attributes that the browser's HTML parser creates, so names are case-insensitive. A different spelling (`@click` and `x-on:click`, `hx-on:click` and `hx-on-click`) is a different attribute.

❌ Examples of **incorrect** code for this rule

```html
<div data-attr="value" data-Attr="db"></div>
```

```vue
<template>
  <button @keydown.enter.stop="a" @keydown.enter.stop="b"></button>
</template>
```

✅ Examples of **correct** code for this rule

```html
<div data-attr="value" data-Attr2="db"></div>
```

```vue
<template>
  <button @keydown.enter="a" @keydown.space="b"></button>
</template>
```
