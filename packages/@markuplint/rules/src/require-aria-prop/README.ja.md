---
description: ロールに必須のARIAプロパティが指定されていない場合に警告します。
---

# `require-aria-prop`

ロールに必須のARIAプロパティが指定されていない場合に警告します。

ARIA属性の名前は、[`no-unknown-attr`](/docs/rules/no-unknown-attr#attribute-name-case)と同じ方法で比較します（同ルールの「属性名の大文字・小文字」を参照）。DOMが属性名の大文字・小文字を区別しない場合（HTML要素など）、`ARIA-LABEL`と`aria-label`は同じ属性です。区別する場合（JSXの`<svg>`要素など）は、別の属性です。

<!-- textlint-disable ja-technical-writing/ja-no-mixed-period -->

❌ 間違ったコード例

```html
<div role="slider"></div>
```

✅ 正しいコード例

```html
<div role="slider" aria-valuenow="50" aria-valuemin="0" aria-valuemax="100"></div>
```

<!-- textlint-enable ja-technical-writing/ja-no-mixed-period -->

要素が自分で与えるものは、書かなくても報告しません。

- 要素の暗黙のロールと同じロールを書いた場合の、そのロールのステートとプロパティ。`<h1 role="heading">`や`<input type="range" role="slider">`などです（ロールの指定そのものは[`no-redundant-role`](/docs/rules/no-redundant-role)が報告します）。
- ネイティブ属性が代わりになるもの。`<input type="range">`の`value`属性が`aria-valuenow`の代わりになるなどです。
- チェックボックスとラジオボタンの`input`の`aria-checked`。`checked`属性がこの状態を与え、属性がなければ未チェックを表します。`<input type="checkbox" role="switch">`はオフのスイッチです。ARIA in HTMLは、これらの要素に`aria-checked`を指定することを禁じています。

:::note[条件付き必須: `separator`]

`separator`ロールでは、要素がフォーカス可能な場合（`tabindex`を持つ場合や、`<button>`や`<a href>`などのインタラクティブコンテンツである場合）にだけ`aria-valuenow`が必須です。フォーカスできない`<div role="separator">`は、[WAI-ARIA](https://w3c.github.io/aria/#separator)に従って静的な構造上の区切りとして扱うため、`aria-valuenow`は不要です。`aria-valuemin`と`aria-valuemax`は、どのバージョンのWAI-ARIAでも必須ではありません。WAI-ARIA 1.1の表には必須として載っていますが、ロールの本文が求めているのは、値が暗黙の`0`と`100`と異なる場合だけです。

<!-- textlint-disable ja-technical-writing/ja-no-mixed-period -->

```html
<!-- ✅ 静的な構造上の区切り -->
<div role="separator"></div>

<!-- ❌ フォーカス可能だが、aria-valuenowがない -->
<div role="separator" tabindex="0"></div>

<!-- ✅ フォーカス可能で、aria-valuenowがある -->
<div role="separator" tabindex="0" aria-valuenow="50"></div>
```

<!-- textlint-enable ja-technical-writing/ja-no-mixed-period -->

:::
