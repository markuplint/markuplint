---
id: label-for-references-labelable
description: Requires the `for` attribute of a `label` element to be the ID of an actual labelable element.
---

# `label-for-references-labelable`

Per [HTML Living Standard §4.10.4](https://html.spec.whatwg.org/multipage/forms.html#attr-label-for), the `for` attribute on a `<label>` element identifies the labeled control. If present, its value must be the ID of a [labelable element](https://html.spec.whatwg.org/multipage/forms.html#category-label) in the same tree. The labelable elements are `button`, `input` (except when `type="hidden"`), `meter`, `output`, `progress`, `select`, and `textarea`.

[`no-refer-to-non-existent-id`](../no-refer-to-non-existent-id/) checks whether the ID exists. This rule reports only when the ID refers to a non-labelable element.

The `shadowrootreferencetarget` attribute on the `<template>` element of a declarative shadow root forwards references from the host to an element inside the shadow root. It is a proposal ([whatwg/html#10995](https://github.com/whatwg/html/pull/10995)) and isn't part of the HTML Standard yet. If the reference points to such a host, this rule checks the element that it is forwarded to. It reports nothing when that element can't be determined from the source, because the attribute value is dynamic or no element in the shadow root has that ID.

❌ Examples of **incorrect** code for this rule

```html
<label for="notaformcontrol">Label</label>
<div id="notaformcontrol">Just a div</div>
```

✅ Examples of **correct** code for this rule

```html
<label for="username">Username</label> <input type="text" id="username" />
```
