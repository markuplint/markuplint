---
id: no-table-cell-overlap
description: テーブル内で2つのセルが同じスロットを占めている場合に警告します。
---

# `no-table-cell-overlap`

`<table>`内の`rowspan`属性・`colspan`属性によって、2つのセルが同じスロットを占めている場合に警告します。これは[HTML Living Standard §4.9.12.1 _Forming a table_ Step 14](https://momdo.github.io/html/tables.html#forming-a-table)が定めるテーブルモデルエラーです。

旧`table-row-column-alignment`ルールから、[`no-table-span-overflow`](/docs/rules/no-table-span-overflow)、[`no-empty-table-track`](/docs/rules/no-empty-table-track)、[`consistent-table-row-length`](/docs/rules/consistent-table-row-length)とともに分割されました。セルが重複していると、この3つのルールがテーブルから求めるグリッドは信頼できません。そのため、このルールが報告したテーブルについて、3つのルールは何も報告しません。

条件の別々の分岐にある行（`<tr v-if>`と`<tr v-else>`、`{a ? <tr>…</tr> : <tr>…</tr>}`）は、同じテーブルに同時に現れないため、セルは重複しません。`{rows}`の行や、もう一方のセルより前にある条件付きのセルなどに左右され、ソースコードから判別できない重複は報告しません。詳しくは[コンポーネントと条件分岐の扱い](/docs/guides/beyond-html#what-the-rules-read)を参照してください。

❌ 間違ったコード例

```html
<table>
  <tr>
    <td></td>
    <td></td>
    <td rowspan="5"></td>
    <td></td>
    <td></td>
  </tr>
  <tr>
    <td></td>
    <td></td>
    <td></td>
    <td></td>
  </tr>
  <tr>
    <td colspan="5"></td>
  </tr>
  <tr>
    <td></td>
    <td></td>
    <td></td>
    <td></td>
  </tr>
  <tr>
    <td></td>
    <td></td>
    <td></td>
    <td></td>
  </tr>
</table>
```

✅ 正しいコード例

```html
<table>
  <tr>
    <th rowspan="2">縦に結合</th>
    <th colspan="2">横に結合</th>
  </tr>
  <tr>
    <th>1</th>
    <th>2</th>
  </tr>
</table>
```
