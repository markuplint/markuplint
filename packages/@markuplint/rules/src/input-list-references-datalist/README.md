---
id: input-list-references-datalist
description: Requires the `list` attribute of an input element to be the ID of an actual datalist element.
---

# `input-list-references-datalist`

Per [HTML Living Standard §4.10.5.3.9](https://html.spec.whatwg.org/multipage/input.html#the-list-attribute), the `list` attribute on an `<input>` element identifies the element that lists predefined options to suggest to the user. If present, its value must be the ID of a `<datalist>` element in the same tree.

[`no-refer-to-non-existent-id`](../no-refer-to-non-existent-id/) checks whether the ID exists. This rule reports only when the ID refers to an element other than `<datalist>`.

The `shadowrootreferencetarget` attribute on the `<template>` element of a declarative shadow root forwards references from the host to an element inside the shadow root. It is a proposal ([whatwg/html#10995](https://github.com/whatwg/html/pull/10995)) and isn't part of the HTML Standard yet. If the reference points to such a host, this rule checks the element that it is forwarded to. It reports nothing when that element can't be determined from the source, because the attribute value is dynamic or no element in the shadow root has that ID.

❌ Examples of **incorrect** code for this rule

```html
<input type="text" list="notdatalist" />
<div id="notdatalist">Not a datalist</div>
```

✅ Examples of **correct** code for this rule

```html
<input type="text" list="colors" />
<datalist id="colors">
  <option value="Red"></option>
  <option value="Green"></option>
  <option value="Blue"></option>
</datalist>
```
