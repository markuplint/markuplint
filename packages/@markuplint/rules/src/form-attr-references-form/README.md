---
id: form-attr-references-form
description: Require that a form-associated element's `form` attribute references an actual form element by ID.
---

# `form-attr-references-form`

Per [HTML Living Standard §4.10.18.3](https://html.spec.whatwg.org/multipage/form-control-infrastructure.html#attr-fae-form), the `form` attribute on a form-associated element (`button`, `fieldset`, `input`, `label`, `meter`, `object`, `output`, `progress`, `select`, `textarea`) must, when specified, be the ID of a `<form>` element in the element's tree.

ID existence itself is the responsibility of [`no-refer-to-non-existent-id`](../no-refer-to-non-existent-id/). This rule fires only when the referenced ID resolves to a non-`<form>` element.

The `shadowrootreferencetarget` attribute of the `template` of a declarative shadow root ([whatwg/html#10995](https://github.com/whatwg/html/pull/10995), a proposal that the HTML Standard does not have yet) forwards a reference to its host to the element in the shadow root that it names. For such a host this rule judges the element that the reference resolves to, and does not report when the markup does not tell it (a value known only when it is rendered, an ID that no element of the shadow root has).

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
