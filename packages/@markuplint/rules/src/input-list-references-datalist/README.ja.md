---
id: input-list-references-datalist
description: '`input` 要素の `list` 属性は、実在する `datalist` 要素の ID を参照しなければならないことを強制します。'
---

# `input-list-references-datalist`

[HTML Living Standard §4.10.5.3.9](https://momdo.github.io/html/input.html#the-list-attribute) によれば、`<input>` 要素の `list` 属性はユーザーへ提示する候補一覧を持つ要素を指すために用いられ、指定された場合、その値は同じツリー内の `<datalist>` 要素の ID でなければなりません。

ID の存在自体は [`no-refer-to-non-existent-id`](../no-refer-to-non-existent-id/) ルールが扱います。本ルールは ID が存在し、かつ参照先が `<datalist>` 以外の要素の場合にのみ発火します。

宣言的シャドウルートの `template` の `shadowrootreferencetarget` 属性([whatwg/html#10995](https://github.com/whatwg/html/pull/10995)、HTML Standard にまだない提案)は、ホストへの参照を、その値が指すシャドウルート内の要素へ転送します。そのようなホストについては、参照が解決される先の要素を判定し、マークアップから分からないとき(描画されるまで値が分からない、シャドウルートにその ID の要素がない)は報告しません。

❌ このルールに適合しない**誤った**コードの例

```html
<input type="text" list="notdatalist" />
<div id="notdatalist">Not a datalist</div>
```

✅ このルールに適合する**正しい**コードの例

```html
<input type="text" list="colors" />
<datalist id="colors">
  <option value="Red"></option>
  <option value="Green"></option>
  <option value="Blue"></option>
</datalist>
```
