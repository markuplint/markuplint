---
description: 実験的とされているHTML・SVG・MathMLの要素、属性、属性値を使用している場合に警告します。
---

# `no-experimental-features`

Markuplintにバンドルされた仕様データで**実験的（experimental）**とされている、HTML・SVG・MathMLの要素、属性、属性値について警告します。

属性自体は実験的でなくても、提案によって追加されたキーワード（`<link>`の`rel`属性の`messages`など）だけが実験的とされている場合があります。この場合は、その値を書かれた位置で報告します。`rel`のような空白区切りのリストでは、該当するトークンだけを報告します。比較ではASCIIの大文字・小文字を区別しません。フレームワークのリテラル（`rel={"messages"}`）は、その値で判定し、リテラル全体を報告します。リテラル以外のコードで書かれた値（`rel={x}`）は検査しません。`ignoreFeatures`に属性（`link[rel]`）を指定すると、その値も無視します。

:::info

旧`no-unsupported-features`ルールの`checkExperimental`オプション（#3989）から分割されました。このルールを有効にすると、以前の`checkExperimental: true`と同じ動作になります。browserslistに基づくブラウザサポートの確認には[`no-unsupported-browser-features`](../no-unsupported-browser-features/)ルールを、非標準の機能には[`no-nonstandard-features`](../no-nonstandard-features/)ルールを使ってください。

このルールは、どのプリセットにも含まれていません。`checkExperimental`のデフォルトは`false`で、明示的に設定しない限り検査は実行されませんでした。このルールも同じく、明示的に有効にする必要があります。上の2つのルールは、どちらも`markuplint:compat`に含まれています。

:::

> **注意:** 要素、属性、値が実験的かどうかは、Markuplintにバンドルされた仕様データに依存します。機能が実験的でなくなった場合、このルールは報告しません。

<!-- textlint-disable ja-technical-writing/ja-no-mixed-period -->

## デフォルトの深刻度

`warning`

## オプション

| オプション       | 型         | デフォルト | 説明         |
| ---------------- | ---------- | ---------- | ------------ |
| `ignoreFeatures` | `string[]` | `[]`       | 無視する機能 |

### `ignoreFeatures`の形式 {#ignorefeatures-format}

セレクタではなく、機能の名前を指定します。要素の名前（`dialog`）か、要素の属性（`input[list]`）です。`<input>`の`type`属性は、`input[type=text]`ではなく`input[type]`と書きます。`input[type=text]`、`.foo`、`a b`のようにセレクタに見える値は機能の名前ではないため、そのファイルのエラーとして報告します。セレクタに一致するノードでルールを無効にするには、`nodeRules`を使います。

名前は完全一致で判定します。属性名の末尾の`-*`（後述）を除いて、グロブやワイルドカードのパターンは使えません。

要素名の大文字・小文字は、パーサーがタグ名の大文字・小文字を区別する構文（JSX、Svelte、Astro、MDX）では区別します。それ以外では、ASCIIの大文字・小文字を区別しません。属性名は、DOMと同じ方法で比較します（[属性名の大文字・小文字](/docs/rules/no-unknown-attr#attribute-name-case)を参照）。

例:

- `"dialog"`は、`<dialog>`要素を無視します。HTMLでは`DIALOG`も同じ名前ですが、JSXやSvelteでは別の名前です。
- `"input[list]"`は、`<input>`要素の`list`属性を無視します。`LIST`は、HTMLと、JSXやSvelteのHTML要素では同じ属性です。JSXの`<svg>`要素では、大文字・小文字も一致している必要があります。
- `"p[msg-*]"`は、`<p>`の属性のうち、名前が`msg-`で始まるもの（`msg-name`、`msg-count`）をすべて無視します。HTML標準の`data-*`と同じ表記です。`-*`の前の接頭辞は小文字で書きます。
- `"textPath[side]"`のように、要素は名前空間を付けずにローカル名で指定します。HTML・SVG・MathMLの同じ名前の要素すべてが対象になるため、`"a[interestfor]"`は、HTMLの`<a>`とSVGの`<a>`の両方で、その属性を無視します。

## 使用例

❌ 間違ったコード例

```html
<iframe credentialless></iframe>
```

```html
<svg>
  <textPath href="#p" side="left"></textPath>
</svg>
```

✅ 正しいコード例

```html
<iframe></iframe>
```

```html
<svg>
  <textPath href="#p"></textPath>
</svg>
```

<!-- textlint-enable ja-technical-writing/ja-no-mixed-period -->
