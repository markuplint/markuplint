---
id: input-list-references-datalist
description: '`input`要素の`list`属性が、実在する`datalist`要素のIDを参照しているかを検証します。'
---

# `input-list-references-datalist`

[HTML Living Standard §4.10.5.3.9](https://momdo.github.io/html/input.html#the-list-attribute)によれば、`<input>`要素の`list`属性は、ユーザーに提示する候補の一覧を持つ要素を示します。指定する場合、その値は同じツリー内の`<datalist>`要素のIDでなければなりません。

IDが存在するかどうかは[`no-refer-to-non-existent-id`](../no-refer-to-non-existent-id/)ルールが検査します。このルールは、IDの参照先が`<datalist>`以外の要素の場合にだけ報告します。

宣言的シャドウルートの`<template>`要素に`shadowrootreferencetarget`属性を指定すると、ホストへの参照がシャドウルート内の要素に転送されます。この属性は提案段階で（[whatwg/html#10995](https://github.com/whatwg/html/pull/10995)）、HTML Standardにはまだ含まれていません。参照先がこのようなホストの場合、このルールは転送先の要素を検査します。属性の値が動的な場合や、そのIDを持つ要素がシャドウルートにない場合は、転送先を判別できないため報告しません。

❌ 間違ったコード例

```html
<input type="text" list="notdatalist" />
<div id="notdatalist">Not a datalist</div>
```

✅ 正しいコード例

```html
<input type="text" list="colors" />
<datalist id="colors">
  <option value="Red"></option>
  <option value="Green"></option>
  <option value="Blue"></option>
</datalist>
```
