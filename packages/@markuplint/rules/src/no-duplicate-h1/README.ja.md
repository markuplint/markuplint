---
description: ドキュメント内にレベル1の見出しが複数あれば警告します。
---

# `no-duplicate-h1`

ツリー内にレベル1の見出しが複数あれば警告します。

次のいずれかに当てはまる要素を、レベル1の見出しとして扱います。[`require-h1`](/docs/rules/require-h1)も同じ定義を使います。

- アクセシビリティの見出しレベルが`1`である要素（プリテンダーが`h1`であるコンポーネントも含む）
- [HTMLの計算された見出しレベル](https://momdo.github.io/html/sections.html#get-an-element%27s-computed-heading-level)が`1`で、計算されたロールが`heading`のままである要素

レベル1の可能性があるだけの見出しは、件数に含めません。アクセシビリティの見出しレベルが`1`でなく（`aria-level`を明示している）、HTMLの計算された見出しレベルが確定しない見出しが該当します。`headingoffset`や`headingreset`の値が実行時まで確定しない場合（フレームワークの`headingoffset={n}`、`headingreset={cond}`）や、スプレッド属性または対応するプリテンダーがないコンポーネントによって設定される可能性がある場合です。HTMLの計算された見出しレベルが`1`でなく、`aria-level`の値が確定しない見出しも同じです。

ルールをドキュメントフラグメントに適用する場合（`in-document-fragment`）、フラグメントを独立した1つのドキュメントとして扱います。使用する側で設定された見出しのオフセットは考慮しません。

<!-- textlint-disable ja-technical-writing/sentence-length -->

このルールは、WCAG 2.2の[達成基準1.3.1](https://waic.jp/translations/WCAG22/#info-and-relationships)のための[達成方法H42](https://waic.jp/translations/WCAG22/Techniques/html/H42)と、[見出しレベルのスキップに関するプラクティス](https://developer.mozilla.org/ja/docs/Web/HTML/Element/Heading_Elements#%E3%82%A2%E3%82%AF%E3%82%BB%E3%82%B7%E3%83%93%E3%83%AA%E3%83%86%E3%82%A3%E3%81%AE%E8%80%83%E6%85%AE)、および[Web Accessibility Tutorials - Headings (英語ページ)](https://www.w3.org/WAI/tutorials/page-structure/headings/)に基づいて設けられています。

<!-- textlint-enable ja-technical-writing/sentence-length -->

レベル1の見出しは、ツリーごとにカウントします。`template`要素の内容と宣言的シャドウルートは、それぞれ独立したツリーです。どこに挿入されるかをソースコードから判別できないため、その中の見出しはドキュメントの見出しと重複しているとはみなしません。ReactとVueでは、ディレクティブのない`template`要素の子要素はドキュメントのツリーに属します。フレームワークがページの別の場所にレンダリングする内容（Alpine.jsの`<template x-teleport>`の内容など）も、ドキュメントのツリーに属します。

条件の別々の分岐（Svelteの`{#if}`と`{:else}`、Vueの`v-if`と`v-else`、JSXとAstroの`a ? … : …`、[テンプレート言語](/docs/guides/beyond-html#branches)の`<% if %>`と`<% else %>`）にある見出しは、同時にレンダリングされないため、互いに比較しません。コンポーネント自身がレンダリングする見出しも件数に含め、コンポーネントの位置に報告します。詳しくは[コンポーネントと条件分岐の扱い](/docs/guides/beyond-html#what-the-rules-read)を参照してください。

旧`required-h1`ルールから、[`require-h1`](/docs/rules/require-h1)とともに分割されました。

<!-- textlint-disable ja-technical-writing/ja-no-mixed-period -->

❌ 間違ったコード例

```html
<html>
  <body>
    <h1>heading</h1>
    <main>
      <h1>another heading</h1>
    </main>
  </body>
</html>
```

```html
<html>
  <body>
    <h1>heading</h1>
    <div role="heading" aria-level="1">another</div>
  </body>
</html>
```

✅ 正しいコード例

```html
<html>
  <body>
    <h1>heading</h1>
    <main>
      <h2>subheading</h2>
    </main>
  </body>
</html>
```

<!-- textlint-enable ja-technical-writing/ja-no-mixed-period -->
