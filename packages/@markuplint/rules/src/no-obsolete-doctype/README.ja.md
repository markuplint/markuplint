---
description: 廃止されたDOCTYPEがドキュメントで宣言されている場合に警告します。
id: no-obsolete-doctype
---

# `no-obsolete-doctype`

廃止されたDOCTYPEがドキュメントで宣言されている場合に警告します。public識別子を持つDOCTYPEと、HTML Living Standardが例外として認めている1つのレガシー文字列以外のsystem識別子を持つDOCTYPEが該当します。

DOCTYPEがない場合は、このルールではなく[`require-doctype`](/docs/rules/require-doctype)が警告します。

❌ 間違ったコード例

```html
<!DOCTYPE html PUBLIC "-//W3C//DTD HTML 4.01//EN" "http://www.w3.org/TR/html4/strict.dtd">
```

✅ 正しいコード例

```html
<!doctype html>
```

:::note
[HTML Living Standard §13.1.1](https://momdo.github.io/html/syntax.html#the-doctype)は、system識別子を必要とする古いパーサーともドキュメントを共有できるように、次の1つの形式だけを例外として認めています。

```html
<!DOCTYPE html SYSTEM "about:legacy-compat">
```

このルールは、この形式を報告しません。
:::
