---
description: ドキュメント内にレベル1の見出しが複数あれば警告します。
---

# `no-duplicate-h1`

ツリー内にレベル1の見出しが複数あれば警告します。

レベル1の見出しとは、アクセシビリティの見出しレベルが`1`である要素、[HTMLの計算された見出しレベル](https://momdo.github.io/html/sections.html#get-an-element%27s-computed-heading-level)が`1`である要素、またはHTMLのアルゴリズムからは見えないpretenderの`h1`です。[`require-h1`](/docs/rules/require-h1)と同じ契約です。アクセシビリティの見出しレベルが`1`でなく（明示の`aria-level`）、`headingoffset`や`headingreset`がマークアップから分からない（実行時にしか分からないフレームワークの`headingoffset={n}`、`headingreset={cond}`や、スプレッド属性やどのプリテンダーにも解決されなかったコンポーネントが与えるかもしれないもの）ためにHTMLの計算された見出しレベルが`1`かもしれないだけの見出しは、2つ目として数えません。ルールをドキュメントフラグメントに適用するとき（`in-document-fragment`）、フラグメントはそれだけで1つのドキュメントとして読み、使用側の offset は考慮しません。

<!-- textlint-disable ja-technical-writing/sentence-length -->

このルールは、WCAG 2.2の[達成基準 1.3.1](https://waic.jp/translations/WCAG22/#info-and-relationships)のための[達成方法 H42](https://waic.jp/translations/WCAG22/Techniques/html/H42)と、[見出しレベルのスキップに関するプラクティス](https://developer.mozilla.org/ja/docs/Web/HTML/Element/Heading_Elements#%E3%82%A2%E3%82%AF%E3%82%BB%E3%82%B7%E3%83%93%E3%83%AA%E3%83%86%E3%82%A3%E3%81%AE%E8%80%83%E6%85%AE)、および[Web Accessibility Tutorials - Headings (英語ページ)](https://www.w3.org/WAI/tutorials/page-structure/headings/)に基づいて設けられています。

<!-- textlint-enable ja-technical-writing/sentence-length -->

レベル1の見出しはツリーごとに数えます。`template`要素の内容と宣言的シャドウルートは独立したツリーで、どこに挿入されるかはマークアップからはわからないため、その中の見出しはドキュメントの見出しの重複にはなりません。ReactとVueでは、ディレクティブのない`template`要素の子要素はドキュメントのツリーにあります。

条件の別々の分岐（Svelteの`{#if}`と`{:else}`、Vueの`v-if`と`v-else`、JSXとAstroの`a ? … : …`、[テンプレート言語](/docs/guides/beyond-html#branches)の`<% if %>`と`<% else %>`）にある見出しは、同時に描画されないため、互いに比較しません。コンポーネント自身が描画する見出しも数え、コンポーネントの位置に報告します。[ルールが読むもの](/docs/guides/beyond-html#what-the-rules-read)も参照してください。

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
