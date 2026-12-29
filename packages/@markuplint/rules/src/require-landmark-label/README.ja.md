---
id: require-landmark-label
description: ページ内で複数回使用されるランドマークロールに、一意のアクセシブルな名前がない場合に警告します。
---

# `require-landmark-label`

[APGのLandmark Regionsプラクティス](https://www.w3.org/WAI/ARIA/apg/practices/landmark-regions/)に基づき、同じランドマークロール（`banner`、`main`、`complementary`、`contentinfo`、`form`、`navigation`、`region`）が1つのツリーに複数あり、そのいずれかに一意のアクセシブルな名前（`aria-label`または`aria-labelledby`）がない場合に警告します。ロールが`heading`になる子孫と`aria-labelledby`の両方があるランドマークも、ラベルがあるとみなします（ID参照は、ソースコードだけでは解決しません）。テンプレート言語が要素名を出力する場合（`<h<%= level %>>`）、その要素は見出しの可能性があるため、ここでは見出しとみなします。

ランドマークはツリーごとにカウントします。ドキュメントは1つのツリーです。`template`要素の内容と宣言的シャドウルートは、どこに挿入されるかをソースコードから判別できないため、それぞれ独立したツリーとして扱います。ReactとVueでは、ディレクティブのない`template`要素の子要素はドキュメントのツリーに属します。フレームワークがページの別の場所にレンダリングする内容（Alpine.jsの`<template x-teleport>`の内容など）も、ドキュメントのツリーに属します。

条件の別々の分岐にあるランドマークは、同時にレンダリングされないため、合わせてカウントしません。Svelteの`{#if}`と`{:else}`、Vueの`v-if`と`v-else`、JSXとAstroの`a ? … : …`、[テンプレート言語](/docs/guides/beyond-html#branches)の`<% if %>`と`<% else %>`が該当します。コンポーネント自身がレンダリングするランドマークも件数に含め、違反はコンポーネントの位置に報告します。詳しくは[コンポーネントと条件分岐の扱い](/docs/guides/beyond-html#what-the-rules-read)を参照してください。

旧`landmark-roles`ルールから、[`no-nested-top-level-landmark`](/docs/rules/no-nested-top-level-landmark)とともに分割されました。

❌ 間違ったコード例

```html
<!doctype html>
<html>
  <body>
    <nav>...</nav>
    <main>
      <nav>ラベルのない重複したnavランドマーク</nav>
    </main>
  </body>
</html>
```

✅ 正しいコード例

```html
<!doctype html>
<html>
  <body>
    <nav aria-label="main">...</nav>
    <main>
      <nav aria-label="sub">...</nav>
    </main>
  </body>
</html>
```
