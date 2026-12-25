---
id: form-attr-references-form
description: Requires the `form` attribute of a form-associated element to be the ID of an actual form element.
---

# `form-attr-references-form`

Per [HTML Living Standard §4.10.18.3](https://html.spec.whatwg.org/multipage/form-control-infrastructure.html#attr-fae-form), the `form` attribute on a form-associated element (`button`, `fieldset`, `input`, `label`, `meter`, `object`, `output`, `progress`, `select`, `textarea`) must, when specified, be the ID of a `<form>` element in the element's tree.

[`no-refer-to-non-existent-id`](../no-refer-to-non-existent-id/) checks whether the ID exists. This rule reports only when the ID refers to an element other than `<form>`.

The `shadowrootreferencetarget` attribute on the `<template>` element of a declarative shadow root forwards references from the host to an element inside the shadow root. It is a proposal ([whatwg/html#10995](https://github.com/whatwg/html/pull/10995)) and isn't part of the HTML Standard yet. If the reference points to such a host, this rule checks the element that it is forwarded to. It reports nothing when that element can't be determined from the source, because the attribute value is dynamic or no element in the shadow root has that ID.

❌ Examples of **incorrect** code for this rule

```html
<div id="notaform">Not a form</div>
<input type="text" form="notaform" />
```

✅ Examples of **correct** code for this rule

```html
<form id="form1"><!-- ... --></form>
<input type="text" form="form1" />
```
