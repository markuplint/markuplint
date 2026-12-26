---
description: Warns when a document doesn't include a DOCTYPE.
id: require-doctype
---

# `require-doctype`

Warns when a document doesn't include a DOCTYPE. Document fragments are not checked.

Any DOCTYPE satisfies this rule, even an obsolete one. [`no-obsolete-doctype`](/docs/rules/no-obsolete-doctype) reports a DOCTYPE with an obsolete public or system identifier.

❌ Examples of **incorrect** code for this rule

<!-- prettier-ignore-start -->
```html
<html>
  <head>
    <title>Any Page</title>
  </head>
  <body>
    <h1>Any Page</h1>
    <p>Anonymous</p>
  </body>
</html>
```
<!-- prettier-ignore-end -->

✅ Examples of **correct** code for this rule

<!-- prettier-ignore-start -->
```html
<!doctype html>
<html>
  <head>
    <title>Any Page</title>
  </head>
  <body>
    <h1>Any Page</h1>
    <p>Anonymous</p>
  </body>
</html>
```
<!-- prettier-ignore-end -->
