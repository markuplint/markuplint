---
id: no-redundant-accessible-name
description: アクセシブルな名前のソースが複数あり、優先度の高いソースが低いソースを上書きしている場合に警告します。
---

# `no-redundant-accessible-name`

[Accessible Name and Description Computation (AccName)](https://w3c.github.io/accname/)のアルゴリズムに基づき、**アクセシブルな名前のソースが複数あり**、優先度の高いソースが低いソースを上書きしている要素を検出します。

1つの要素にアクセシブルな名前のソースが複数ある場合、最も優先度の高いソースだけが使用されます。上書きされたソースは効果がなく、それがアクセシブルな名前になっていると開発者が誤解するおそれがあります。

たとえば、`<label>`に「名前」と書かれていて、`aria-labelledby`が別の要素を参照している場合、目の見えるユーザーには「名前」と表示されますが、スクリーンリーダーのユーザーには別の名前が読み上げられます。これは[WCAG 2.5.3: Label in Name](https://waic.jp/translations/WCAG22/Understanding/label-in-name.html)に違反し、支援技術のユーザーを混乱させます。

`hidden`を持つ要素や閉じた`dialog`など、表示されないテキストは、名前のソースとして数えません。名前に含まれないためです。ただし、`label`、`legend`、`caption`と、`aria-labelledby`が参照する要素は、それ自体が非表示でも名前のソースになります。該当するものは[`require-accessible-name`](/docs/rules/require-accessible-name)にあります。

要素が非表示かどうかは、アクセシビリティツリーに沿って判定します。コントロールを囲む`label`は、コントロールが属するツリーの中で検索します。`template`要素の内容は書かれた場所ではレンダリングされず、どこに挿入されるかもソースコードから判別できません。そのため、`template`要素の外にある`aria-hidden`や`hidden`は、その内容の要素を非表示にしません。`template`要素の外にある`label`も、その内容のコントロールのソースになりません。ただし、宣言的シャドウルートの`shadowrootreferencetarget`がコントロールを参照している場合は、ホストの`label`がソースになります（提案段階の[whatwg/html#10995](https://github.com/whatwg/html/pull/10995)）。宣言的シャドウルート（`<template shadowrootmode>`）の内容はホストの中にレンダリングされるため、ホストが非表示になると、内容の要素も非表示になります。

条件ブロック（Svelteの`{#if}`、Alpine.jsの`<template x-if>`、Vueの`v-if`・`v-else-if`・`v-else`・`v-for`を持つ要素）のどの分岐がレンダリングされるかは、ソースコードから判別できません。そのため、いずれかの分岐にあるテキスト、`legend`、`caption`は、優先度の高いソースに上書きされるソースとして扱います。

`option`と`optgroup`では、`label`属性がソースになります。[HTML](https://momdo.github.io/html/form-elements.html#the-option-element)がこの属性を表示に使うためです。`label`属性を持つ`option`の内容は値であり、ソースではありません。`optgroup`の最初の子の`legend`は、この属性より優先されます。

`label`は、その[labeled control](https://momdo.github.io/html/forms.html#labeled-control)に対してだけ、テキストがある場合に限りソースになります。`label`の中の2つ目のコントロールと、`for`が別の要素を参照する`label`の中のコントロールに対しては、ソースになりません。空の`label`もソースになりません。

アクセシブルな「説明」（`aria-describedby`）は名前とは別の概念なので、このルールでは検査しません。

ユーザーエージェントが名前を提供する要素（内容がフォールバックコンテンツである`install`）のテキストは、ソースになりません。`video`、`audio`、`iframe`、`meter`、`progress`と、値のある`data`属性を持つ`object`の中のテキストも、対応しているブラウザでは表示されないため、ソースになりません。

値がレンダリングされるまで確定しない属性があっても、その属性が名前を与えないものであれば検査します。たとえば、`<button disabled={a} aria-label="保存">保存</button>`は報告します。該当する属性は[`require-accessible-name`](/docs/rules/require-accessible-name)にあります。内容の中に、表示されるかどうかが不明な要素（`<b hidden={a}>`）がある場合は検査しません。

> [!WARNING]
> デフォルトの深刻度は`warning`です。

## 優先順位

AccNameアルゴリズムは、次の優先順位でアクセシブルな名前を決定します。

| 優先度 | ソース             | AccNameステップ                                               | 例                                 |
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

\* 対応するオプションが有効な場合だけ検査します。

> **注意:** この表は、このルールが検出に使う優先順位です。同じAccNameステップのソース（例: `label`、`alt`、`legend`、`caption`はすべてStep 2E）は、一般的な適用範囲に基づいて並べており、アルゴリズムの厳密な優先順位とは異なります。`aria-labelledby`は、参照先の要素に、判別できる空でないテキストがある場合だけソースとして扱います（[参照先にテキストがない`aria-labelledby`](#aria-labelledby-that-gives-no-text)を参照）。

`legend`のソースは、実験的な提案である`<toolbar>`にも適用します。[explainer](https://open-ui.org/components/toolbar.explainer/#naming)では、最初の子の`legend`が名前になります（例: `<toolbar aria-label="Main"><legend>Main</legend>…</toolbar>`）。

## ルール詳細

### :x: 不正

```html
<!-- aria-labelledbyがlabelを上書き -->
<label for="name">名前</label>
<span id="other-label">別の名前</span>
<input id="name" type="text" aria-labelledby="other-label" />

<!-- aria-labelがボタンのテキストコンテンツを上書き -->
<button aria-label="ダイアログを閉じる"><img src="x.svg" alt="" /> 閉じる</button>

<!-- aria-labelがaltを上書き -->
<img alt="夕焼けの写真" aria-label="装飾画像" />

<!-- aria-labelがlegendを上書き -->
<fieldset aria-label="上書き">
  <legend>連絡先情報</legend>
</fieldset>
```

### :o: 正しい

```html
<!-- 単一ソース: labelのみ -->
<label for="name">名前</label>
<input id="name" type="text" />

<!-- 単一ソース: コンテンツのみ -->
<button>送信</button>

<!-- 単一ソース: altのみ -->
<img alt="夕焼けの写真" />

<!-- 単一ソース: aria-labelのみ（他のソースなし） -->
<input type="text" aria-label="検索" />
```

## WCAG 2.5.3: Label in Nameとの関連 {#wcag-253-label-in-name}

`aria-label`が、表示されているテキストと異なる場合、[WCAG 2.5.3: Label in Name](https://waic.jp/translations/WCAG22/Understanding/label-in-name.html)に違反する可能性があります。この達成基準では、表示されているラベルのテキストをアクセシブルな名前に含めることが求められます。

このルールは上書き自体を報告するため、このような不一致を見つけるのに役立ちます。

## オプション

### `checkTitleFallback`

型: `boolean`
デフォルト: `false`

`true`の場合、`title`属性を冗長性の検査に含めます。`title`はAccNameアルゴリズムで最後に使われるフォールバックであるため、デフォルトでは無視します。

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

`true`の場合、`placeholder`属性を冗長性の検査に含めます。`placeholder`は最後に使われるフォールバックであるため、デフォルトでは無視します。検査するのは、`textarea`と、`placeholder`が適用される型の`input`だけです。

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

アイコンボタンのように、意図的に`aria-label`で名前を指定している場合は、その要素でルールを無効にします。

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

### `aria-labelledby`による意図的な上書き {#intentional-override-with-aria-labelledby}

`aria-labelledby`で`<label>`と補足情報を組み合わせることはよくあり、正しい使い方です。

```html
<label for="email" id="lbl">メール</label>
<input id="email" aria-labelledby="lbl hint" />
<span id="hint">（必須）</span>
```

このルールは、`aria-labelledby`が`label`を上書きしているため違反として報告します。このパターンの警告を抑制するには、次のように設定します。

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

### 自分自身を参照する`aria-labelledby` {#self-referencing-aria-labelledby}

`aria-labelledby`に要素自身の`id`が含まれる場合、アクセシブルな名前の計算では、その要素の[ステップ2B](https://w3c.github.io/accname/#comp_labelledby)をスキップし、要素自身の`aria-label`、ネイティブのソース、コンテンツから名前を求めます。この`aria-labelledby`は、要素自身の名前とほかの参照先の要素を組み合わせるだけなので、ほかのソースを上書きするものとしては扱いません。

```html
<span id="file-name">Documentation.pdf</span>
<button id="delete-button" aria-label="削除" aria-labelledby="delete-button file-name"></button>
```

アクセシブルな名前は`削除 Documentation.pdf`になるため、報告しません（仕様の[Example 5](https://w3c.github.io/accname/#comp_label)と同じ形です）。検査の対象から外れるのは`aria-labelledby`だけで、要素のほかのソースは通常どおりの優先順位で扱います。上のボタンにテキストコンテンツがある場合は、`aria-labelledby`のないボタンと同じく、`aria-label`がそのコンテンツを上書きしていることを報告します。

### 参照先にテキストがない`aria-labelledby` {#aria-labelledby-that-gives-no-text}

[ステップ2B](https://w3c.github.io/accname/#comp_labelledby)は、参照先の要素のテキストが空でない場合だけ、それを返します。空の場合は次のステップに進みます。そのため、参照先にテキストがない`aria-labelledby`はソースにならず、何も上書きしません。

> Return the accumulated text if it is not the empty string ("").

[Accessible Name and Description Computation – Computation steps](https://w3c.github.io/accname/#comp_labelledby)より引用

```html
<span id="t"></span> <button aria-label="保存" aria-labelledby="t" type="button"></button>
```

このボタンのアクセシブルな名前は「保存」になるため、報告しません。

## 未対応

- SVGの`<title>`: 子要素の`<title>`はSVG要素のアクセシブルな名前になりますが、このルールでは検査しません（[#5670](https://github.com/markuplint/markuplint/issues/5670)）。

## 検出できないこと

- CSS生成コンテンツ: `::before`・`::after`疑似要素のコンテンツはソースコードに存在しないため、検査に含めません。
- テキストを判別できない要素: `aria-labelledby`の参照先の要素のテキストをソースコードから判別できない場合、その参照はソースとして扱いません。コンポーネント自身がレンダリングする要素の内容がプリテンダーで指定されていない場合と、テキストがレンダリング時に決まる場合（JSXの`<span id="t">{x}</span>`など）が該当します。

## 関連

- [Issue #1478](https://github.com/markuplint/markuplint/issues/1478)
- [`require-accessible-name`](../require-accessible-name/README.md)
- [Accessible Name and Description Computation](https://w3c.github.io/accname/)
- [WCAG 2.5.3: Label in Name](https://waic.jp/translations/WCAG22/Understanding/label-in-name.html)
