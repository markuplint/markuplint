---
id: no-empty-table-track
description: テーブルの行または列にセルがひとつも開始しない場合に警告します。
---

# `no-empty-table-track`

`<table>`にセルがひとつも開始しない行または列がある場合に警告します。これは[HTML Living Standard §4.9.12.1 _Forming a table_ Step 20](https://momdo.github.io/html/tables.html#forming-a-table)が定めるテーブルモデルエラーです:「列または行にセルがひとつも開始していない場合、それもテーブルモデルエラーとなる」。列は`<tr>`のセルによって、あるいは`<col>`/`<colgroup>`マークアップによって確立されます。どちらの場合も、セルがひとつも開始しない列は報告されます。

旧`table-row-column-alignment`ルールから、[`no-table-cell-overlap`](/docs/rules/no-table-cell-overlap)、[`no-table-span-overflow`](/docs/rules/no-table-span-overflow)、[`consistent-table-row-length`](/docs/rules/consistent-table-row-length)とともに分割されました。`no-table-cell-overlap`が既に報告しているテーブルに対しては、アンカーの導出が信頼できなくなるため、このルールは何も報告しません。マークアップからセルの`colspan`や`rowspan`(描画されるまで値が分からないもの、`as`属性だけを書いたフレームワークのコンポーネントが自分で受け取る可能性があるもの、スプレッド属性が設定または上書きする可能性があるもの)、または`<col>`/`<colgroup>`に書いた`span`が分からない場合、各セルがどの列で開始するかが分からないため、そのテーブルの列は判定しません。行は引き続き判定します。

式や、どの[プリテンダー](/docs/guides/beyond-html#pretenders)にも解決されなかったコンポーネントがセルを描画する場合（`<tr>{cells}</tr>`）と、セルがループや条件の分岐の中にある場合（`{#each}`、`{#if}`）も、行にどのセルがあるかは分かりません。行は、セルを描画しうるものがひとつもないときに報告します。列は、そのようなセルが開始する可能性がないときに報告します。

条件の別々の分岐にある行（`<tr v-if>`と`<tr v-else>`、`{a ? <tr>…</tr> : <tr>…</tr>}`）は、同時に描画されません。そのため、複数の列にまたがるセルは、同時に描画される行とだけ照らし合わせます。[ルールが読むもの](/docs/guides/beyond-html#what-the-rules-read)も参照してください。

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
