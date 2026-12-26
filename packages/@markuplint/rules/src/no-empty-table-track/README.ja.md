---
id: no-empty-table-track
description: テーブルの行または列に、そこから始まるセルがひとつもない場合に警告します。
---

# `no-empty-table-track`

`<table>`に、そこから始まるセルがひとつもない行または列がある場合に警告します。これは[HTML Living Standard §4.9.12.1 _Forming a table_ Step 20](https://momdo.github.io/html/tables.html#forming-a-table)が定めるテーブルモデルエラーです。列は、`<tr>`のセルや`<col>`・`<colgroup>`によって作られます。どちらの場合も、そこから始まるセルがひとつもない列を報告します。

旧`table-row-column-alignment`ルールから、[`no-table-cell-overlap`](/docs/rules/no-table-cell-overlap)、[`no-table-span-overflow`](/docs/rules/no-table-span-overflow)、[`consistent-table-row-length`](/docs/rules/consistent-table-row-length)とともに分割されました。セルが重複していると、テーブルから求めたセルの位置は信頼できません。そのため、`no-table-cell-overlap`が報告したテーブルについて、このルールは何も報告しません。

セルの`colspan`や`rowspan`、または`<col>`・`<colgroup>`に指定された`span`をソースコードから判別できない場合、各セルがどの列から始まるかが不明なため、そのテーブルの列は検査しません。行は引き続き検査します。次の場合、属性はソースコードから判別できません。

- 値がレンダリング時まで確定しない
- スプレッド属性が設定または上書きする可能性がある
- `as`属性があり、対応するプリテンダーがないフレームワークのコンポーネントで、コンポーネントがその属性を設定するか、propsとして自身で使用する可能性がある

式（`<tr>{cells}</tr>`）や、対応する[プリテンダー](/docs/guides/beyond-html#pretenders)がないコンポーネントがセルをレンダリングする場合も、行にどのセルがあるかを判別できません。セルがループや条件の分岐（`{#each}`、`{#if}`）の中にある場合も同じです。行は、セルをレンダリングする可能性があるものがひとつもない場合だけ報告します。列は、そのようなセルがそこから始まる可能性がない場合だけ報告します。`<col>`や`<colgroup>`が条件の分岐の中にある場合は、分岐の組み合わせごとにテーブルを検査します。それらの要素が宣言した列は、どの組み合わせでもそこから始まるセルがない場合だけ報告します。組み合わせが16通りを超える場合と、ループやコンポーネントがこれらの要素をレンダリングする可能性がある場合は、列を検査しません。

条件の別々の分岐にある行（`<tr v-if>`と`<tr v-else>`、`{a ? <tr>…</tr> : <tr>…</tr>}`）は、同時にレンダリングされません。そのため、複数の列にまたがるセルは、同時にレンダリングされる行とだけ比較します。詳しくは[コンポーネントと条件分岐の扱い](/docs/guides/beyond-html#what-the-rules-read)を参照してください。

❌ 間違ったコード例

```html
<!-- 列のマークアップで宣言した3列目から始まるセルがない -->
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

<!-- 2行目から始まるセルがない -->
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
