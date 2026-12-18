---
id: label-for-references-labelable
description: Require that a `label` element's `for` attribute references an actual labelable element by ID.
---

# `label-for-references-labelable`

Per [HTML Living Standard §4.10.4](https://html.spec.whatwg.org/multipage/forms.html#attr-label-for), the `for` attribute on a `<label>` element identifies the labeled control. If present, its value must be the ID of a [labelable element](https://html.spec.whatwg.org/multipage/forms.html#category-label) in the same tree — `button`, `input` (except when `type="hidden"`), `meter`, `output`, `progress`, `select`, or `textarea`.

ID existence itself is the responsibility of [`no-refer-to-non-existent-id`](../no-refer-to-non-existent-id/). This rule fires only when the referenced ID resolves to a non-labelable element.

The `shadowrootreferencetarget` attribute of the `template` of a declarative shadow root ([whatwg/html#10995](https://github.com/whatwg/html/pull/10995), a proposal that the HTML Standard does not have yet) forwards a reference to its host to the element in the shadow root that it names. For such a host this rule judges the element that the reference resolves to, and does not report when the markup does not tell it (a value known only when it is rendered, an ID that no element of the shadow root has).

❌ Examples of **incorrect** code for this rule

```html
<label for="notaformcontrol">Label</label>
<div id="notaformcontrol">Just a div</div>
```

✅ Examples of **correct** code for this rule

```html
<label for="username">Username</label> <input type="text" id="username" />
```
