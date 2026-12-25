---
description: '`<head>`内の要素が期待される順序でない場合に警告します。'
---

# `head-element-order`

`<head>`内の要素が期待される順序でない場合に警告します。

順序はCSSセレクタの配列で定義します。要素は最初にマッチしたセレクタの位置の順に並べ替えられます。どのセレクタにもマッチしない要素は末尾に配置され、元の順序が保持されます。

オブジェクト形式のエントリで`"order": "alphabetical"`と`"attr"`キーを指定すると、グループ内をアルファベット順に並べ替えることもできます。

ソースコードから位置を判別できない`head`の子要素は、比較の対象から除外します。次の場合が該当します。

- セレクタが参照する属性を判別できない（値が動的である、またはスプレッド属性が設定する可能性がある）
- `as`属性があり、対応するプリテンダーがないフレームワークのコンポーネントで、その属性をコンポーネント自身が使用する可能性がある
- グループをアルファベット順に並べるための属性を判別できない
- どの要素なのかを判別できない（対応する[プリテンダー](/docs/guides/beyond-html#pretenders)がないコンポーネント、`<svelte:element this={tag}>`、Pugのミックスイン呼び出し）。ただし、リストのエントリで名前を指定しているものは検査する

残りの子要素は検査しますが、このような`head`では自動修正を利用できません。自動修正すると、除外した子要素を、判別できない位置に移動してしまうためです。いずれかの子要素に対してルールを無効にしている場合も、その要素まで移動してしまうため、自動修正を利用できません。

[条件の分岐](/docs/guides/beyond-html#branches)にある子要素は、同時にレンダリングされる可能性がある子要素とだけ比較します。このような子要素がある`head`では、子要素を分岐の外に移動してしまうため、自動修正を利用できません。

<!-- textlint-disable ja-technical-writing/ja-no-mixed-period -->

❌ 間違ったコード例

<!-- prettier-ignore-start -->
```html
<head>
  <title>Title</title>
  <meta charset="UTF-8">
</head>
```
<!-- prettier-ignore-end -->

✅ 正しいコード例

<!-- prettier-ignore-start -->
```html
<head>
  <meta charset="UTF-8">
  <title>Title</title>
</head>
```
<!-- prettier-ignore-end -->

<!-- textlint-enable ja-technical-writing/ja-no-mixed-period -->

## 設定

### デフォルト値

```json
[
  "meta[charset]",
  "meta[http-equiv]",
  "meta[name=\"viewport\"]",
  "title",
  { "selector": "meta", "order": "alphabetical", "attr": "name" },
  "base",
  "link",
  "style",
  "script"
]
```

#### この順序の根拠

- `meta[charset]`は、HTML仕様により、ドキュメントの最初の1024バイト以内に配置する必要があります。そのため先頭に置きます。
- `meta[http-equiv]`は、ブラウザのドキュメント解釈に影響する可能性があるため（例: `X-UA-Compatible`）、早い位置に配置します。
- `meta[name="viewport"]`は、モバイルデバイスでの初期ビューポートのレイアウトを制御します。`<title>`より前に配置すると、ページ読み込み時のレイアウトシフトを避けられます。
- `title`はアクセシビリティとSEOに必要で、重要なメタ要素の後に配置するのが一般的です。
- 残りの`meta`（`description`、`author`など）は、一貫性を保つため、`name`属性のアルファベット順に並べ替えます。
- `base`は、`href`属性を持つ場合、URLを取るほかの要素（`link`、`script`）より前に配置することが[HTML仕様で定められています](https://momdo.github.io/html/semantics.html#the-base-element)。
- `link`、`style`、`script`は、スタイルガイドやフレームワークの一般的な慣習に従い、メタデータ要素の後に配置します。

### カスタム値

```json
{
  "head-element-order": [
    "meta[charset]",
    "meta[http-equiv]",
    "meta[name=\"viewport\"]",
    "title",
    { "selector": "meta", "order": "alphabetical", "attr": "name" },
    "base",
    "link[rel=\"preconnect\"]",
    "link[rel=\"stylesheet\"]",
    "link",
    "style",
    "script[src][async]",
    "script[src][defer]",
    "script[src]",
    "script"
  ]
}
```

この例では、[capo.js](https://github.com/rviscomi/capo.js/)のパフォーマンスに関する推奨に従い、`link`要素と`script`要素を読み込みの挙動ごとに分けています。`<link rel="preconnect">`はスタイルシートより前に配置し、非同期スクリプトは同期スクリプトと分けています。

### 順序エントリ

各エントリは文字列（CSSセレクタ）またはオブジェクトです。オブジェクトは以下のプロパティを持ちます。

| プロパティ | 型                                   | デフォルト       | 説明                                               |
| ---------- | ------------------------------------ | ---------------- | -------------------------------------------------- |
| `selector` | `string`                             | （必須）         | 要素にマッチするCSSセレクタ                        |
| `order`    | `"source-order"` \| `"alphabetical"` | `"source-order"` | グループ内のソート順                               |
| `attr`     | `string`                             | -                | アルファベット順に並べ替えるときのキーにする属性名 |
