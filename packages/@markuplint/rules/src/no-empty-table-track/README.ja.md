---
id: no-empty-table-track
description: テーブルの行または列にセルがひとつも開始しない場合に警告します。
---

# `no-empty-table-track`

`<table>`にセルがひとつも開始しない行または列がある場合に警告します。これは[HTML Living Standard §4.9.12.1 _Forming a table_ Step 20](https://momdo.github.io/html/tables.html#forming-a-table)が定めるテーブルモデルエラーです:「列または行にセルがひとつも開始していない場合、それもテーブルモデルエラーとなる」。列は`<tr>`のセルによって、あるいは`<col>`/`<colgroup>`マークアップによって確立されます。どちらの場合も、セルがひとつも開始しない列は報告されます。

旧`table-row-column-alignment`ルールから、[`no-table-cell-overlap`](/docs/rules/no-table-cell-overlap)、[`no-table-span-overflow`](/docs/rules/no-table-span-overflow)、[`consistent-table-row-length`](/docs/rules/consistent-table-row-length)とともに分割されました。`no-table-cell-overlap`が既に報告しているテーブルに対しては、アンカーの導出が信頼できなくなるため、このルールは何も報告しません。マークアップからセルの`colspan`や`rowspan`(描画されるまで値が分からないもの、`as`属性だけを書いたフレームワークのコンポーネントが自分で受け取る可能性があるもの、スプレッド属性が設定または上書きする可能性があるもの)、または`<col>`/`<colgroup>`に書いた`span`が分からない場合、各セルがどの列で開始するかが分からないため、そのテーブルの列は判定しません。行は引き続き判定します。

`{cells}`のような式や、どの[プリテンダー](/docs/guides/beyond-html#pretenders)にも解決されなかったコンポーネントは、セルをレンダリングするかもしれません。そのため、それがある行と、その位置から右の列は報告しません。条件やループによって省かれたり繰り返されたりするセルから右の列も同じです。[ルールが読むもの](/docs/guides/beyond-html#what-the-rules-read)も参照してください。

❌ 間違ったコード例

```html
<!-- 列マークアップが宣言した3列目にセルがひとつも開始しません -->
<table>
  <colgroup>
    <col />
    <col />
    <col />
  </colgroup>
  <tr>
    <td></td>
    <td></td>
  </tr>
</table>

<!-- 2行目にセルがひとつも開始しません -->
<table>
  <tr>
    <td></td>
  </tr>
  <tr></tr>
</table>
```

✅ 正しいコード例

```html
<table>
  <colgroup>
    <col />
    <col />
  </colgroup>
  <tr>
    <td></td>
    <td></td>
  </tr>
</table>
```
