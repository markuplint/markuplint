---
description: ドキュメントにDOCTYPEが含まれていない場合に警告します。
id: require-doctype
---

# `require-doctype`

ドキュメントにDOCTYPEが含まれていない場合に警告します。ドキュメントの断片は対象外です。

廃止された形式であっても、DOCTYPEがあれば警告しません。廃止された公開識別子やシステム識別子を持つDOCTYPEは、[`no-obsolete-doctype`](/docs/rules/no-obsolete-doctype)が報告します。

❌ 間違ったコード例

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

✅ 正しいコード例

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
