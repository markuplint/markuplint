---
description: ターゲットブラウザがサポートしていないHTML要素や属性を使用している場合に警告します。
---

# `no-unsupported-browser-features`

プロジェクトのターゲットブラウザ（[browserslist](https://github.com/browserslist/browserslist)で指定）が**サポートしていない**HTML要素や属性を使用している場合に警告します。

このルールはブラウザサポートの確認に[@mdn/browser-compat-data](https://github.com/mdn/browser-compat-data)を使用しています。

:::info

旧`no-unsupported-features`ルール（#3989）から分割されました。旧ルールは、実験的な機能と非標準の機能の検出も兼ねていました。実験的な要素・属性には[`no-experimental-features`](../no-experimental-features/)ルールを、非標準の要素・属性には[`no-nonstandard-features`](../no-nonstandard-features/)ルールを使ってください。

:::

> **注意:** プロジェクトにbrowserslistの設定がない場合、このルールは何も行いません。

<!-- textlint-disable ja-technical-writing/ja-no-mixed-period -->

## デフォルトの深刻度

`warning`

## 動作の仕組み

プロジェクトのbrowserslistの設定を読み込み、各HTML要素・属性がすべてのターゲットブラウザでサポートされているかを確認します。かつてサポートされていて、その後ブラウザから削除された機能も報告します（例: "removed in 50"）。

## オプション

| オプション           | 型                   | デフォルト | 説明                                     |
| -------------------- | -------------------- | ---------- | ---------------------------------------- |
| `browserslist`       | `string \| string[]` | -          | browserslistクエリの上書き               |
| `browserslistConfig` | `string`             | -          | browserslist設定ファイルのパス           |
| `browserslistEnv`    | `string`             | -          | browserslist環境名（例: `"production"`） |
| `ignoreFeatures`     | `string[]`           | `[]`       | 無視する機能                             |

`nodeRules`と`childNodeRules`で指定したオプションは、`browserslist*`も含めて、セレクタに一致した要素に適用されます。

### `ignoreFeatures`の形式 {#ignorefeatures-format}

キーには、セレクタではなく機能の名前を指定します。要素の名前（`dialog`）か、要素の属性（`input[list]`）です。`input[type=text]`、`.foo`、`a b`のようにセレクタに見える値は機能の名前ではないため、そのファイルのエラーとして報告します。`<input>`の`type`属性を指定するには、`input[type=text]`ではなく`input[type]`と書きます。セレクタに一致するノードでルールを無効にするには、`nodeRules`を使います。

キーは完全一致で判定します。後述の接頭辞による指定を除き、グロブやワイルドカードは使えません。英字の大文字・小文字は次のように扱います。

- 要素の部分は、その言語のタグ名と同じ方法で比較します。パーサーがタグ名の大文字・小文字を区別する構文（JSX、Svelte、Astro、MDX）では区別し、それ以外ではASCIIの大文字・小文字を区別しません。
- 属性の部分は、DOMがその属性名を比較するのと同じ方法で比較します（[属性名の大文字・小文字](/docs/rules/no-unknown-attr#attribute-name-case)を参照）。

次に例を示します。

- `"dialog"`は、`<dialog>`要素を無視します。HTMLでは`DIALOG`と指定しても一致しますが、JSXやSvelteでは一致しません。
- `"input[list]"`は、`<input>`要素の`list`属性を無視します。`LIST`は、HTMLと、JSXやSvelteのHTML要素では同じ属性です。JSXで`<svg>`要素に設定する属性には、同じ綴りだけが一致します。
- `"p[msg-*]"`は、`<p>`の`msg-`で始まる属性（`msg-name`、`msg-count`）をすべて無視します。小文字の接頭辞と`-*`で終わる属性の部分は、HTML標準の`data-*`と同じように、その接頭辞で始まるすべての属性を表します。

## 使用例

設定例:

```json
{
  "rules": {
    "no-unsupported-browser-features": {
      "options": {
        "browserslist": "ie 11"
      }
    }
  }
}
```

❌ 間違ったコード例

```html
<dialog>ダイアログです</dialog>
```

✅ 正しいコード例

```html
<div>コンテンツです</div>
```

<!-- textlint-enable ja-technical-writing/ja-no-mixed-period -->
