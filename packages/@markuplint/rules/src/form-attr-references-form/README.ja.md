---
id: form-attr-references-form
description: フォーム関連要素の`form`属性が、実在する`form`要素のIDを参照しているかを検証します。
---

# `form-attr-references-form`

[HTML Living Standard §4.10.18.3](https://momdo.github.io/html/form-control-infrastructure.html#attr-fae-form)によれば、フォーム関連要素（`button`、`fieldset`、`input`、`label`、`meter`、`object`、`output`、`progress`、`select`、`textarea`）に`form`属性を指定する場合、その値は、要素のツリー内にある`<form>`要素のIDでなければなりません。

IDが存在するかどうかは[`no-refer-to-non-existent-id`](../no-refer-to-non-existent-id/)ルールが検査します。このルールは、IDの参照先が`<form>`以外の要素の場合にだけ報告します。

宣言的シャドウルートの`<template>`要素に`shadowrootreferencetarget`属性を指定すると、ホストへの参照がシャドウルート内の要素に転送されます。この属性は提案段階で（[whatwg/html#10995](https://github.com/whatwg/html/pull/10995)）、HTML Standardにはまだ含まれていません。参照先がこのようなホストの場合、このルールは転送先の要素を検査します。属性の値が動的な場合や、そのIDを持つ要素がシャドウルートにない場合は、転送先を判別できないため報告しません。

❌ 間違ったコード例

```html
<div id="notaform">Not a form</div>
<input type="text" form="notaform" />
```

✅ 正しいコード例

```html
<form id="form1"><!-- ... --></form>
<input type="text" form="form1" />
```
