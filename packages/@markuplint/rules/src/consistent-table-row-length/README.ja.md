---
id: consistent-table-row-length
description: 行の列数がテーブルの他の行と一致しない場合に警告します。
---

# `consistent-table-row-length`

`<table>`の行の列数が、テーブルの基準となる列数より少ない場合や多い場合に警告します。列数の計算には`colspan`と`rowspan`を含みます。

このルールは、旧`table-row-column-alignment`ルールから分割されたほかのルール（[`no-table-cell-overlap`](/docs/rules/no-table-cell-overlap)、[`no-table-span-overflow`](/docs/rules/no-table-span-overflow)、[`no-empty-table-track`](/docs/rules/no-empty-table-track)）とは異なり、テーブルモデルエラーを報告するものではありません。[HTML Living Standard §4.9.12.1 _Forming a table_ Step 7](https://momdo.github.io/html/tables.html#forming-a-table)は、列の多い行に合わせてテーブルを拡張します。列の少ない行がテーブルモデルエラーになるのは、セルがひとつも始まらない列が残る場合だけで、これは`no-empty-table-track`が検出します。それでも、列数の不揃いなテーブルはほとんどの場合誤りなので、このルールで報告します。デフォルトの深刻度は、ほかの3つのルールが`error`であるのに対して`warning`です。

`no-table-cell-overlap`が報告するテーブルについては、セルが重なっていて行の幅を正しく計算できないため、このルールは何も報告しません。セルの`colspan`や`rowspan`の値をソースコードから判別できないテーブルも、そのセルがまたぐ行の幅が確定しないため検査しません。値を判別できないのは次の場合です。

- 値が動的である
- スプレッド属性が値を設定または上書きする可能性がある
- `as`属性があり、対応するプリテンダーがないフレームワークのコンポーネントのpropsで、コンポーネント自身が使用する可能性がある

行は、同時にレンダリングされる可能性がある行とだけ比較します。そのため、条件の別々の分岐にある行（`<tr v-if>`と`<tr v-else>`、`{a ? <tr>…</tr> : <tr>…</tr>}`）は、列数が違っていてもかまいません。

行のセルの数が確定しない場合もあります。式や、対応する[プリテンダー](/docs/guides/beyond-html#pretenders)がないコンポーネントがセルをレンダリングする場合（`<tr>{cells}</tr>`）と、セルがループや条件の分岐の中にある場合（`{#each}`、`{#if}`、`v-if`）です。このような行は、基準の列数の決定には使用しません。どのセルがレンダリングされても列が足りない場合、または多い場合にだけ報告します。このようなセルが`rowspan`でまたぐ可能性のある行も同様に扱います。詳しくは[コンポーネントと条件分岐の扱い](/docs/guides/beyond-html#what-the-rules-read)を参照してください。

❌ 間違ったコード例

```html
<table>
  <tr>
    <th></th>
  </tr>
  <tr>
    <td></td>
    <td class="extra"></td>
  </tr>
</table>

<table>
  <tr>
    <th></th>
    <th></th>
    <th></th>
  </tr>
  <tr>
    <td></td>
    <td></td>
  </tr>
</table>
```

✅ 正しいコード例

```html
<table>
  <tr>
    <th></th>
  </tr>
  <tr>
    <td></td>
  </tr>
</table>
```
