---
id: label-for-references-labelable
description: '`label`要素の`for`属性が、実在するラベル付け可能要素のIDを参照しているかを検証します。'
---

# `label-for-references-labelable`

[HTML Living Standard §4.10.4](https://momdo.github.io/html/forms.html#attr-label-for)によれば、`<label>`要素の`for`属性は、ラベルを付けるコントロールを示します。指定する場合、その値は同じツリー内の[ラベル付け可能要素](https://momdo.github.io/html/forms.html#category-label)のIDでなければなりません。ラベル付け可能要素は、`button`、`input`（`type="hidden"`を除く）、`meter`、`output`、`progress`、`select`、`textarea`です。

IDが存在するかどうかは[`no-refer-to-non-existent-id`](../no-refer-to-non-existent-id/)ルールが検査します。このルールは、IDの参照先がラベル付け可能要素以外の要素の場合にだけ報告します。

宣言的シャドウルートの`<template>`要素に`shadowrootreferencetarget`属性を指定すると、ホストへの参照がシャドウルート内の要素に転送されます。この属性は提案段階で（[whatwg/html#10995](https://github.com/whatwg/html/pull/10995)）、HTML Standardにはまだ含まれていません。参照先がこのようなホストの場合、このルールは転送先の要素を検査します。属性の値が動的な場合や、そのIDを持つ要素がシャドウルートにない場合は、転送先を判別できないため報告しません。

❌ 間違ったコード例

```html
<label for="notaformcontrol">Label</label>
<div id="notaformcontrol">Just a div</div>
```

✅ 正しいコード例

```html
<label for="username">Username</label> <input type="text" id="username" />
```
