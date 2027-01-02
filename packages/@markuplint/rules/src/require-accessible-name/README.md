---
id: require-accessible-name
description: Warn if the element has no accessible name.
---

# `require-accessible-name`

Warn if the element has no accessible name. For an element with an ARIA role, whether a name is required depends on the role.

No ARIA role corresponds to an `input` of the types `color`, `date`, `datetime-local`, `file`, `month`, `password`, `time` and `week`. These need a name too, as every form control does ([WCAG 4.1.2](https://www.w3.org/TR/WCAG/#name-role-value)).

A `label` names only its [labeled control](https://html.spec.whatwg.org/multipage/forms.html#labeled-control): the first element in tree order that has the ID in its `for`, or, without `for`, the first labelable element in the `label`. A second control in a `label`, and a control in a `label` whose `for` refers to another element, are reported when nothing else names them. When it can't be determined from the source which control the `label` names, the control is treated as named. This is the case when the value of a `for` or an `id` is known only when it is rendered, or when a component comes before the control.

`placeholder` and `aria-placeholder` name only a `textarea` and the text field types of `input` that `placeholder` applies to. An `input` of another type, such as `checkbox`, needs another name.

Whether an element is hidden is determined on the accessibility tree. A `label` that wraps a control is searched for in the tree that the control belongs to.

Text that is not shown is not part of an accessible name. This is the content of:

- An element with `aria-hidden="true"` or `hidden`
- An element whose `style` attribute sets `display: none`, `content-visibility: hidden`, or `visibility` to `hidden` or `collapse`, and an SVG element with such a value in its `display` or `visibility` attribute
- `noscript`, `script`, `style` and `rp`, and the SVG elements that are never rendered, such as `defs`, `symbol` and `metadata`
- A `dialog` without `open`, an element with `popover`, and a `details` without `open`, except for its `summary`
- `video`, `audio`, `iframe`, `meter` and `progress`, and an `object` that has a `data` attribute with a value: it is for browsers that do not support the element, or for when the resource of the `object` cannot be shown. The content of a `canvas` is part of a name, as it stands for the element in the accessibility tree

An element with `visibility: visible` inside an invisible one is shown again. A `label` or an element referred to by `aria-labelledby` gives its text even when it is hidden itself, and so does a `legend`, a `caption` or a `figcaption`.

A `display` in the `style` attribute, such as `display: block`, shows an element with `hidden`, a closed `dialog` or a `popover`. When it can't be determined from the source whether an element is shown, such as with `open={x}` or `v-show`, it is treated as shown.

A `dialog`, a `popover` and a `details` can be opened. The rule therefore checks the elements in them, with the names that they have when they are shown. The style sheets of the page aren't read, so a closed `dialog` that a style sheet shows is treated as closed.

A [`datalist`](https://html.spec.whatwg.org/multipage/form-elements.html#the-datalist-element) and its content are not rendered; the browser shows its options as suggestions. The rule therefore checks neither the `datalist` nor the elements in it, and their content is not part of the accessible name of an ancestor.

The content of a `template` element is not rendered where it is written, and it can't be determined from the source where it is inserted. Therefore:

- An `aria-hidden` or a `hidden` outside the `template` element doesn't hide the elements in its content
- A `label` outside the `template` element doesn't name a control in its content. The exception is a `label` of the host of a declarative shadow root whose `shadowrootreferencetarget` refers to the control. This is a proposal ([whatwg/html#10995](https://github.com/whatwg/html/pull/10995))
- The content is not part of the accessible name of an ancestor

A declarative shadow root is rendered in its host when it is attached, that is, when the host can have a shadow root and `shadowrootmode` is `open` or `closed`. In that case, whatever hides the host also hides the elements in the shadow root, and the content is the name of the host if the host takes its name from its content. A `template` that is not attached, such as one in a `button`, adds nothing to the name. If it can't be determined from the source whether it is attached, the ancestor is not reported.

A `slot` of that shadow root adds the light DOM children assigned to it by name (the `slot` attribute) to the name, or its own children when none are assigned. A light DOM child that no `slot` takes is not part of the name. The rule reports nothing when the assignment is unknown: a `slot` outside a shadow root or in a framework component, manual slot assignment, or template syntax among the light DOM children.

It can't be determined from the source which branch of a conditional block is rendered (`{#if}` in Svelte, `<template x-if>` in Alpine.js, and an element with `v-if`, `v-else-if`, `v-else` or `v-for` in Vue). A name in any branch is therefore treated as a name. Unknown content in a branch, such as a component or an expression, is handled in the same way as outside the block. The rule reports the element when no branch gives it a name.

An attribute whose value is known only when it is rendered prevents the report only if it may give the element a name:

- An attribute that gives the element no name for any value doesn't prevent the report. Examples are `disabled={a}`, `type={a}` on a `button`, `value={a}` on a text field or a checkbox, `aria-expanded={a}`, `data-a={b}`, `onClick={a}`, `key`, `ref`, `class` and `style`
- An `a` whose `href` is unknown is treated as a link: when it is one, it needs a name. An element whose `hidden`, `aria-hidden`, `inert` or `popover` is unknown is treated as shown, whether it is the element itself or one in its content. In a template language, `hidden="{{ a }}"` always hides the element, because the attribute is in the output for every value
- An `id` of a form control prevents the report, because a `label` in another file may refer to it (`<input id={id}>`). An `id` of a `button` prevents it only if the button has a `role`, or if the same file may have a `label` that refers to it: a `label` whose `for` matches no other element, a component without a matching [pretender](/docs/guides/beyond-html#pretenders), or unknown content
- An attribute that may give the name (`title={a}`, `aria-label={a}`, `value={a}` on an `<input type="submit">`), a spread attribute, and an attribute that is not known for the element, such as a custom directive of Vue (`v-foo="a"`), prevent the report

Unknown content is ignored where the content can't give the name: `<select>{options}</select>` is reported when nothing else names it.

An `aria-labelledby` whose value is unknown until it is rendered (`aria-labelledby={id}` in JSX) is not reported, because the element it refers to is unknown. An ID in `aria-labelledby` that matches no element in the same tree is not reported either if the tree contains an element that may have it: one whose `id` can't be determined from the source (`<h2 id={x}>`, `<h2 {...props}>`), a component without a matching [pretender](/docs/guides/beyond-html#pretenders), or unknown content. See [`no-refer-to-non-existent-id`](/docs/rules/no-refer-to-non-existent-id) for the full list. A value that contains only white space is treated as an empty one.

When `aria-labelledby` refers to an element that a component itself renders, the name is the text that the pretender declares for that element. If the pretender doesn't declare what the element contains, the name is unknown and the rule reports nothing.

❌ Examples of **incorrect** code for this rule

```html
<button>
  <span></span>
  <span></span>
  <span></span>
</button>
```

✅ Examples of **correct** code for this rule

```html
<button>
  <span class="visually-hidden">Menu</span>
  <span></span>
  <span></span>
  <span></span>
</button>
```
