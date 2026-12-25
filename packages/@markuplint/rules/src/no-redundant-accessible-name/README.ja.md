# `no-redundant-accessible-name`

[Accessible Name and Description Computation (AccName)](https://w3c.github.io/accname/) アルゴリズムに基づき、**複数のアクセシブル名ソース**が存在し、高優先度のソースが低優先度のソースを上書きしている要素を検出します。

1つの要素に複数の命名メカニズムが存在する場合、最も優先度の高いソースのみが使用されます。上書きされたソースはデッドコードとなり、開発者がその要素のアクセシブル名を提供していると誤解する可能性があります。

例えば、`<label>` に「名前」と記載しつつ `aria-labelledby` で別の要素を参照した場合、目の見えるユーザーには「名前」と表示されますが、スクリーンリーダーには別の名前が伝わります。この不一致は [WCAG 2.5.3: Label in Name](https://waic.jp/translations/WCAG22/Understanding/label-in-name.html) 違反となり、支援技術のユーザーに混乱を引き起こします。

要素が非表示かどうかはアクセシビリティツリーに沿って判断し、コントロールを囲む `label` はコントロールが属するツリーの中で探します。`template` 要素の内容は書かれた場所では描画されず、マークアップからはどこに挿入されるか分かりません。そのため、`template` 要素の外にある `aria-hidden` や `hidden` はその内容の要素を非表示にせず、外にある `label` はその内容のコントロールの名前のソースではありません(宣言的シャドウルートの `shadowrootreferencetarget` がそのコントロールを指すとき、ホストの `label` はソースです。[whatwg/html#10995](https://github.com/whatwg/html/pull/10995)、提案)。宣言的シャドウルート(`<template shadowrootmode>`)の内容はホストの中に描画されるため、ホストを非表示にするものは内容の要素も非表示にします。

条件ブロック(Svelteの`{#if}`、Alpine.jsの`<template x-if>`、Vueの`v-if`・`v-else-if`・`v-else`・`v-for`をもつ要素)のどの分岐が描画されるかはマークアップから分からないため、いずれかの分岐にあるテキスト、`legend`、`caption`は、高優先度のソースに上書きされるソースとして扱います。

`label` 属性は、[HTML](https://momdo.github.io/html/form-elements.html#the-option-element)が表示するとおり `option` と `optgroup` のソースになります。`label` 属性を持つ `option` の内容は値であってソースではありません。`optgroup` の最初の子である `legend` は、この属性より優先されます。

`label` がソースになるのは、その [labeled control](https://momdo.github.io/html/forms.html#labeled-control) に対してだけで、テキストがあるときだけです。`label` の中の2つ目のコントロール、`for` が別の要素を指す `label` の中のコントロール、空の `label` をもつコントロールには、このソースはありません。

ユーザーエージェントが名前を与える要素(内容がフォールバックコンテンツである`install`)のテキストはソースではありません。

> [!WARNING]
> デフォルトの重大度は `warning` です。

## 優先順位

AccName アルゴリズムは以下の優先順位でアクセシブル名を解決します:

| 優先度 | ソース             | AccName ステップ                                              | 例                                 |
| ------ | ------------------ | ------------------------------------------------------------- | ---------------------------------- |
| 1      | `aria-labelledby`  | [2B](https://w3c.github.io/accname/#comp_labelledby)          | `<input aria-labelledby="ref">`    |
| 2      | `aria-label`       | [2D](https://w3c.github.io/accname/#comp_label)               | `<input aria-label="Name">`        |
| 3      | `<label>`、`label` | [2E](https://w3c.github.io/accname/#comp_host_language_label) | `<label for="x">Name</label>`      |
| 4      | `alt`              | [2E](https://w3c.github.io/accname/#comp_host_language_label) | `<img alt="Photo">`                |
| 5      | テキストコンテンツ | [2F](https://w3c.github.io/accname/#comp_name_from_content)   | `<button>Click</button>`           |
| 6      | `value`            | [2E](https://w3c.github.io/accname/#comp_host_language_label) | `<input type="submit" value="Go">` |
| 7      | `<legend>`         | [2E](https://w3c.github.io/accname/#comp_host_language_label) | `<fieldset><legend>Group</legend>` |
| 8      | `<caption>`        | [2E](https://w3c.github.io/accname/#comp_host_language_label) | `<table><caption>Title</caption>`  |
| 9\*    | `title`            | [2I](https://w3c.github.io/accname/#comp_tooltip)             | `<input title="Hint">`             |
| 10\*   | `placeholder`      | [2I](https://w3c.github.io/accname/#comp_tooltip)             | `<input placeholder="Hint">`       |

\* 対応するオプションが有効な場合のみチェックされます。

> **注意:** このテーブルは本ルールの検出優先度を示しています。同じ AccName ステップに属するソース（例: `label`、`alt`、`legend`、`caption` はすべて Step 2E）は、典型的な適用範囲に基づいて順序付けされており、アルゴリズムの厳密な優先順位とは異なります。`aria-labelledby` は、参照先の要素のうち、分かっていて空でないテキストを与えるものがあるときだけ命名ソースとして数えます（[テキストを与えない `aria-labelledby`](#テキストを与えない-aria-labelledby)を参照）。

`legend`のソースは、実験的な提案である`<toolbar>`にも当てはまります（[explainer](https://open-ui.org/components/toolbar.explainer/#naming)は最初の子`legend`を名前とします）: `<toolbar aria-label="Main"><legend>Main</legend>…</toolbar>`。

## ルール詳細

### :x: 不正

```html
<!-- aria-labelledby が label を上書き -->
<label for="name">名前</label>
<span id="other-label">別の名前</span>
<input id="name" type="text" aria-labelledby="other-label" />

<!-- aria-label がボタンのテキストコンテンツを上書き -->
<button aria-label="ダイアログを閉じる"><img src="x.svg" alt="" /> 閉じる</button>

<!-- aria-label が alt を上書き -->
<img alt="夕焼けの写真" aria-label="装飾画像" />

<!-- aria-label が legend を上書き -->
<fieldset aria-label="上書き">
  <legend>連絡先情報</legend>
</fieldset>
```

### :o: 正しい

```html
<!-- 単一ソース: label のみ -->
<label for="name">名前</label>
<input id="name" type="text" />

<!-- 単一ソース: コンテンツのみ -->
<button>送信</button>

<!-- 単一ソース: alt のみ -->
<img alt="夕焼けの写真" />

<!-- 単一ソース: aria-label のみ（他のソースなし） -->
<input type="text" aria-label="検索" />
```

## WCAG 2.5.3: Label in Name との関連

`aria-label` が視覚的なラベルと異なる文字列を提供する場合、[WCAG 2.5.3: Label in Name](https://waic.jp/translations/WCAG22/Understanding/label-in-name.html) 違反となる可能性があります。この達成基準では、アクセシブル名に視覚的なラベルテキストを含めることが求められます。不一致する文字列による冗長な上書きはこの要件を破ります。

本ルールは上書き自体を検出することで、このような不一致を早期に発見する助けとなります。

## オプション

### `checkTitleFallback`

型: `boolean`
デフォルト: `false`

`true` の場合、`title` 属性を冗長性チェックに含めます。デフォルトでは、`title` は AccName アルゴリズムにおける最終手段のフォールバックであるため無視されます。

```json
{
  "no-redundant-accessible-name": {
    "options": {
      "checkTitleFallback": true
    }
  }
}
```

### `checkPlaceholderFallback`

型: `boolean`
デフォルト: `false`

`true` の場合、`placeholder` 属性を冗長性チェックに含めます。デフォルトでは、`placeholder` は最終手段のフォールバックであるため無視されます。読み取るのは、`textarea` と、`placeholder` が効く型の `input` だけです。

```json
{
  "no-redundant-accessible-name": {
    "options": {
      "checkPlaceholderFallback": true
    }
  }
}
```

## 特定の要素を除外する

アイコンボタンなど、`aria-label` で意図的に名前を提供する正当なパターンの場合:

```json
{
  "nodeRules": [
    {
      "selector": "button:has(svg)",
      "rules": {
        "no-redundant-accessible-name": false
      }
    }
  ]
}
```

### `aria-labelledby` による意図的な上書き

`aria-labelledby` を使って `<label>` に追加コンテキストを組み合わせるパターンはよくある正当な用法です:

```html
<label for="email" id="lbl">メール</label>
<input id="email" aria-labelledby="lbl hint" />
<span id="hint">（必須）</span>
```

本ルールは `aria-labelledby` が `label` を上書きするため違反として報告します。このパターンの警告を抑制するには:

```json
{
  "nodeRules": [
    {
      "selector": "input[aria-labelledby]",
      "rules": {
        "no-redundant-accessible-name": false
      }
    }
  ]
}
```

### 自分自身を参照する `aria-labelledby`

`aria-labelledby` が要素自身の `id` を含む場合、アクセシブルネームの算出ではその要素に対して[ステップ 2B](https://w3c.github.io/accname/#comp_labelledby)をスキップし、要素自身の `aria-label`・ネイティブのソース・コンテンツで名前が決まります。この `aria-labelledby` は、要素自身の名前と参照先の要素を組み合わせるだけなので、本ルールは何かを上書きする命名ソースとは扱いません:

```html
<span id="file-name">Documentation.pdf</span>
<button id="delete-button" aria-label="削除" aria-labelledby="delete-button file-name"></button>
```

アクセシブルネームは「削除 Documentation.pdf」になる（仕様の[Example 5](https://w3c.github.io/accname/#comp_label)と同じ形）ため、報告されません。チェック対象から外れるのは `aria-labelledby` だけで、要素のほかのソースは通常どおり優先順位で評価します。上のボタンにテキストコンテンツがあれば、`aria-labelledby` のないボタンと同じく、`aria-label` がそのコンテンツを上書きすると報告されます。

### テキストを与えない `aria-labelledby`

[ステップ 2B](https://w3c.github.io/accname/#comp_labelledby)は、参照先の要素のテキストが空でないときだけそれを返します。空のときは次のステップに進むため、参照先がテキストを与えない `aria-labelledby` は命名ソースではなく、何も上書きしません:

> Return the accumulated text if it is not the empty string ("").

[Accessible Name and Description Computation – Computation steps](https://w3c.github.io/accname/#comp_labelledby)より引用

```html
<span id="t"></span> <button aria-label="保存" aria-labelledby="t" type="button"></button>
```

このボタンのアクセシブルネームは「保存」になるため、報告されません。

## 既知の制限事項

- **CSS 生成コンテンツ**: `::before` / `::after` 疑似要素からのコンテンツは静的解析では検出できず、名前ソースのチェックに含まれません。
- **SVG `<title>`**: SVG の `<title>` 子要素は SVG 要素のアクセシブル名を提供しますが、HTML の `title` 属性とは異なり、本ルールでは現在対象外です。
- **自分自身を参照する埋め込みコントロール**: [ステップ 2C（Embedded Control）](https://w3c.github.io/accname/#comp_embedded_control)はモデル化していないため、`textbox`・`combobox`・`listbox`・range ウィジェットが自分自身を参照する `aria-labelledby` は、ほかの要素と同じ扱いになります。
- **テキストが分からない要素**: コンポーネント自身が描画する要素の中身がプリテンダーから分からないとき、その要素を参照する `aria-labelledby` が名前を与えるかどうかは分かりません。テキストが描画時に決まる要素（たとえば JSX の `<span id="t">{x}</span>`）も同じです。そのような参照は名前ソースとして数えません。
- **`aria-describedby`**: 本ルールはアクセシブル「名前」ソースのみをチェックします。アクセシブル「説明」（`aria-describedby`）は別の概念であり、対象外です。

## 関連

- [Issue #1478](https://github.com/markuplint/markuplint/issues/1478)
- [`require-accessible-name`](../require-accessible-name/README.md)
- [Accessible Name and Description Computation](https://w3c.github.io/accname/)
- [WCAG 2.5.3: Label in Name](https://waic.jp/translations/WCAG22/Understanding/label-in-name.html)
