---
description: 非標準とされているHTML・SVG・MathMLの要素や属性を使用している場合に警告します。
---

# `no-nonstandard-features`

Markuplintにバンドルされた仕様データで**非標準（non-standard）**とされている、HTML・SVG・MathMLの要素と属性について警告します。

:::info

旧`no-unsupported-features`ルールの`checkNonStandard`オプション（#3989）から分割されました。このルールを有効にすると、以前の`checkNonStandard: true`と同じ動作になります。browserslistに基づくブラウザサポートの確認には[`no-unsupported-browser-features`](../no-unsupported-browser-features/)ルールを、実験的な機能には[`no-experimental-features`](../no-experimental-features/)ルールを使ってください。

:::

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
- `"image[fetchpriority]"`や`"mfenced"`のように、要素は名前空間を付けずにローカル名で指定します。HTML・SVG・MathMLの同じ名前の要素すべてが対象になるため、`"a[interestfor]"`は、HTMLの`<a>`とSVGの`<a>`の両方で、その属性を無視します。

## 使用例

❌ 間違ったコード例

```html
<canvas moz-opaque></canvas>
```

```html
<svg>
  <image href="a.png" fetchpriority="high"></image>
</svg>
```

```html
<math>
  <mfenced></mfenced>
</math>
```

✅ 正しいコード例

```html
<canvas></canvas>
```

```html
<svg>
  <image href="a.png"></image>
</svg>
```

## `deprecated-element`からの移行 {#migration-from-deprecated-element}

v4.xの`deprecated-element`ルールは、非推奨（deprecated）、廃止（obsolete）、非標準（non-standard）の要素を検出していました。v5.xでは、非標準の要素はこのルールが検出します。

```json
{
  "rules": {
    "no-nonstandard-features": true
  }
}
```

`recommended`プリセットを使っている場合は、`compat`プリセットを通じてすでに有効になっているため、設定を変える必要はありません。

<!-- textlint-enable ja-technical-writing/ja-no-mixed-period -->
