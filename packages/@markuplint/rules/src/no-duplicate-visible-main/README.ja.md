---
description: ドキュメント内に表示状態のmain要素が複数存在することを禁止します。
---

# `no-duplicate-visible-main`

ドキュメント内に表示状態の`<main>`要素が複数存在することを禁止します。[HTML Living Standard](https://momdo.github.io/html/grouping-content.html#the-main-element)では、ドキュメント内の表示状態の`main`要素は1つまでと定められています。`hidden`属性を持つ`<main>`要素は表示状態とみなしません。

`hidden`属性をソースコードから判別できない`<main>`要素は、表示されるかどうかが不明なため警告せず、件数にも含めません。次の場合が該当します。

- 属性の値がレンダリング時まで確定しない
- スプレッド属性が設定または上書きする可能性がある
- `as`属性があり、対応するプリテンダーがないフレームワークのコンポーネントで、コンポーネントがその属性を設定するか、propsとして自身で使用する可能性がある

条件の別々の分岐（Svelteの`{#if}`と`{:else}`、Vueの`v-if`と`v-else`、JSXとAstroの`a ? … : …`、[テンプレート言語](/docs/guides/beyond-html#branches)の`<% if %>`と`<% else %>`）にある要素は、同時にレンダリングされないため、互いに比較しません。1つのファイルにある2つのコンポーネントの要素も比較しません。コンポーネント自身がレンダリングする`<main>`も件数に含め、コンポーネントの位置に報告します。`template`要素の内容とシャドウルートはドキュメントの中にないため、そこにある`<main>`は別にカウントします。フレームワークがページの別の場所にレンダリングする内容（Alpine.jsの`<template x-teleport>`の内容など）は、ドキュメントの中にあります。詳しくは[コンポーネントと条件分岐の扱い](/docs/guides/beyond-html#what-the-rules-read)を参照してください。

❌ 間違ったコード例

```html
<body>
  <main>最初のコンテンツ</main>
  <main>2番目のコンテンツ</main>
</body>
```

✅ 正しいコード例

```html
<body>
  <main>表示コンテンツ</main>
  <main hidden>非表示コンテンツ</main>
</body>
```
