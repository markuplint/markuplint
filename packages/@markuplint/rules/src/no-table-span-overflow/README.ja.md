---
id: no-table-span-overflow
description: セルのrowspanが行グループの末尾を越えている場合に警告します。
---

# `no-table-span-overflow`

`<th>`・`<td>`の`rowspan`が、それが属する`<thead>`、`<tbody>`、`<tfoot>`の最後の行を越えている場合に警告します。[HTML Living Standard §4.9.12](https://momdo.github.io/html/tables.html#forming-a-table)は「セルは2つ以上の行グループにまたがるスロットを覆うことはできない」と定めており、*ending a row group*アルゴリズムがそのようなセルを行グループの境界で切り詰めます。これはテーブルモデルエラーです。

旧`table-row-column-alignment`ルールから、[`no-table-cell-overlap`](/docs/rules/no-table-cell-overlap)、[`no-empty-table-track`](/docs/rules/no-empty-table-track)、[`consistent-table-row-length`](/docs/rules/consistent-table-row-length)とともに分割されました。セルが重複していると、テーブルから求めた行グループは信頼できません。そのため、`no-table-cell-overlap`が報告したテーブルについて、このルールは何も報告しません。

セルがまたがるのに十分な数の行が、同じ行グループの中で後ろにレンダリングされる可能性がある場合は報告しません。式（`{rows}`）、対応する[プリテンダー](/docs/guides/beyond-html#pretenders)がないコンポーネント（`<Row />`）、ループは、何行でもレンダリングする可能性があるものとして扱います。条件は、行が最も多い分岐の行数で計算します。詳しくは[コンポーネントと条件分岐の扱い](/docs/guides/beyond-html#what-the-rules-read)を参照してください。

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
