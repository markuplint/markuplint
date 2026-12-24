---
id: no-table-span-overflow
description: セルのrowspanが行グループの末尾を越えている場合に警告します。
---

# `no-table-span-overflow`

`<th>`/`<td>`の`rowspan`が、それが属する`<thead>`、`<tbody>`、`<tfoot>`の最後の行を越えて伸びている場合に警告します。[HTML Living Standard §4.9.12](https://momdo.github.io/html/tables.html#forming-a-table)は「セルは2つ以上の行グループにまたがるスロットを覆うことはできない」と定めており、*ending a row group*アルゴリズムがそのようなセルを行グループの境界で切り詰めます — これはテーブルモデルエラーです。

旧`table-row-column-alignment`ルールから、[`no-table-cell-overlap`](/docs/rules/no-table-cell-overlap)、[`no-empty-table-track`](/docs/rules/no-empty-table-track)、[`consistent-table-row-length`](/docs/rules/consistent-table-row-length)とともに分割されました。`no-table-cell-overlap`が既に報告しているテーブルに対しては、行グループの導出が信頼できなくなるため、このルールは何も報告しません。

同じ行グループの中で、セルが覆うだけの数の行が後に描画される可能性があるときは報告しません。コード（`{rows}`、`<Row />`）とループは何行でも描画する可能性があるものとして、条件は行が最も多い分岐の行数で数えます。

一緒に描画されることのない行（`<tr v-if>`と`<tr v-else>`、`{a ? <tr>…</tr> : <tr>…</tr>}`）は、一度に1つだけを読みます。そのセルがあるどの描画のしかたでも誤りになるものだけを報告します。描画のしかたが64通りを超えるテーブルは判定しません。

❌ 間違ったコード例

```html
<table>
  <tbody>
    <tr>
      <td rowspan="3">Spanning cell</td>
    </tr>
    <tr>
      <td>Cell</td>
    </tr>
  </tbody>
</table>
```

✅ 正しいコード例

```html
<table>
  <tbody>
    <tr>
      <td rowspan="2">Spanning cell</td>
    </tr>
    <tr>
      <td>Cell</td>
    </tr>
  </tbody>
</table>
```
