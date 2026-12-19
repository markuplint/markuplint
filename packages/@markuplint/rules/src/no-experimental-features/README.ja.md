---
description: 実験的とマークされたHTML・SVG・MathMLの要素・属性・属性値を使用している場合に警告します。
---

# `no-experimental-features`

markuplint にバンドルされた仕様データで**実験的（experimental）**とマークされた、HTML・SVG・MathMLの要素・属性・属性値について警告します。

属性そのものは実験的でなく、提案がその属性に足したキーワード（`<link>` の `rel` の `messages` など）だけが実験的とマークされている場合は、その値（`rel` のような空白区切りのリストならそのトークン）を ASCII の大文字小文字を区別せずに比べ、書かれた位置で報告します。フレームワークのリテラル（`rel={"messages"}`）はその値で判定してリテラル全体の位置で報告し、リテラルでないコードで書かれた値（`rel={x}`）は判定しません。`ignoreFeatures` の属性のキー（`link[rel]`）は、その値の報告も無視します。

:::info

旧 `no-unsupported-features` ルールの `checkExperimental` オプション(#3989)から分割されました。このルールを有効にすることは旧来の `checkExperimental: true` と等価です。browserslist によるブラウザサポートチェックには[`no-unsupported-browser-features`](../no-unsupported-browser-features/)ルールを、非標準な機能には[`no-nonstandard-features`](../no-nonstandard-features/)ルールを使用してください。

どのプリセットにも含まれません: `checkExperimental` のデフォルトは `false` で、設定が明示的に要求しない限りこの検査は動きませんでした。ルールの有効化も同じく明示的なオプトインのままです。姉妹ルールの2件はどちらも `markuplint:compat` に入っています。

:::

> **注意:** 要素・属性・値が実験的かどうかは、markuplint にバンドルされた仕様データに依存します。機能が実験的でなくなった場合、このルールは報告しません。

<!-- textlint-disable ja-technical-writing/ja-no-mixed-period -->

## デフォルトの深刻度

`warning`

## オプション

| オプション       | 型         | デフォルト | 説明         |
| ---------------- | ---------- | ---------- | ------------ |
| `ignoreFeatures` | `string[]` | `[]`       | 無視する機能 |

### `ignoreFeatures` の形式

キーが指すのはノードではなく機能なので、セレクターではありません。要素の名前（`dialog`）か、要素の属性（`input[list]`）を書きます。`input[type=text]`、`.foo`、`a b` のようにセレクターに見える値は機能を指さないため、黙って無視せず、そのファイルのエラーとして報告します。`<input>` の `type` 属性は `input[type=text]` ではなく `input[type]` と書きます。セレクターで選んだノードでルールを無効にするには `nodeRules` を使います。

完全一致で判定します（グロブやワイルドカードパターンは使用できません。下の属性名のファミリーは例外です）。ただし、英字の大文字・小文字は次のように比較します。要素の部分は、その言語のタグ名と同じ方法で比較します。パーサーがタグ名の大文字・小文字を区別する構文（JSX、Svelte、Astro、MDX）では区別し、それ以外ではASCIIの大文字・小文字を区別しません。属性の部分は、その属性の名前をDOMが比較する方法で比較します（[属性名の大文字・小文字](/docs/rules/no-unknown-attr#attribute-name-case)を参照）。

- `"dialog"` — `<dialog>` 要素を無視します。要素名はドキュメントがタグ名を比較する方法で比較します。HTMLではASCIIの大文字・小文字を区別せず、タグ名の大文字・小文字を区別する構文（JSX、Svelte）では完全一致です（`DIALOG` は `<dialog>` ではありません）
- `"input[list]"` — `<input>` 要素の `list` 属性を無視します。属性名は、検査中の属性についてDOMが比較する方法で比較します。`LIST` は、HTMLでは同じ属性で、JSXやSvelteのHTML要素でも同じ属性ですが、JSXが設定する `<svg>` 要素では同じ綴りだけが同じ属性です
- `"p[msg-*]"` — 属性の部分が小文字の接頭辞と `-*` で終わるキーは、HTML標準の `data-*` と同じ書き方で属性名のファミリーを指し、`<p>` のそのファミリーの属性（`msg-name`、`msg-count`）をすべて無視します
- `"textPath[side]"` — 要素の部分はローカル名で、名前空間は書きません。同じ名前の要素を、HTML・SVG・MathMLのどれでも対象にします。`"a[interestfor]"` は、HTMLの `<a>` とSVGの `<a>` の両方で、その属性を無視します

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
