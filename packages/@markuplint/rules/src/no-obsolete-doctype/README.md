---
description: Warns when a document declares an obsolete DOCTYPE.
id: no-obsolete-doctype
---

# `no-obsolete-doctype`

Warns when a document declares an obsolete DOCTYPE: one with a public identifier, or one with a system identifier other than the single legacy string that the HTML Living Standard still permits.

[`require-doctype`](/docs/rules/require-doctype), not this rule, reports a missing DOCTYPE.

❌ Examples of **incorrect** code for this rule

```html
<!DOCTYPE html PUBLIC "-//W3C//DTD HTML 4.01//EN" "http://www.w3.org/TR/html4/strict.dtd">
```

✅ Examples of **correct** code for this rule

```html
<!doctype html>
```

:::note
[HTML Living Standard §13.1.1](https://html.spec.whatwg.org/multipage/syntax.html#the-doctype) permits exactly one legacy form, so that a document can be shared with old parsers that require a system identifier:

```html
<!DOCTYPE html SYSTEM "about:legacy-compat">
```

This rule does not report it.
:::
