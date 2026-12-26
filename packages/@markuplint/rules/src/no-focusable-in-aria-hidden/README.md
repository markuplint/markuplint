---
id: no-focusable-in-aria-hidden
description: Warns when focusable interactive elements are placed inside an aria-hidden subtree.
---

# `no-focusable-in-aria-hidden`

Warns when focusable interactive elements are placed inside an aria-hidden subtree.

Ancestors with `aria-hidden` are searched for along the accessibility tree. The content of a `template` element is not rendered where it is written, and it can't be determined from the source where it is inserted, so an `aria-hidden` outside the `template` element doesn't apply to the elements in its content. The content of a declarative shadow root (`<template shadowrootmode>`) is rendered in its host, so the `aria-hidden` of the host and its ancestors does apply.

❌ Examples of **incorrect** code for this rule

```html
<div aria-hidden="true"><button>click</button></div>
```

✅ Examples of **correct** code for this rule

```html
<div aria-hidden="true"><span>text</span></div>
```
