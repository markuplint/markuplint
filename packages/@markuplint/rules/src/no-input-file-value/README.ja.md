---
id: no-input-file-value
description: '`<input type="file">`のvalue属性が空文字列でない場合に警告します。値にかかわらずvalue属性を報告するno-disallowed-attrに置き換わりました。'
---

# `no-input-file-value`

`<input type="file">`の`value`属性が空文字列でない場合に警告します。

:::caution
このルールは[`no-disallowed-attr`](/docs/rules/no-disallowed-attr)に置き換わりました。HTML Living Standardでは、`<input type="file">`に`value`属性を指定することは、空文字列であっても認められていません。`no-disallowed-attr`は値にかかわらず報告しますが、このルールは空文字列でない場合だけ報告します。このルールは、すでに設定で使っている場合のために残しており、v6で削除します。
:::

<!-- textlint-disable ja-technical-writing/ja-no-mixed-period, ja-technical-writing/no-unmatched-pair -->

> 要素のvalue属性は省略しなければならない。

[HTML Living Standard 4.10.5.1.17 File Upload状態(type=file)](<https://momdo.github.io/html/input.html#file-upload-state-(type=file)>)より引用

❌ 間違ったコード例

```html
<input type="file" value="document.pdf" />
```

✅ 正しいコード例

```html
<input type="file" />
```
