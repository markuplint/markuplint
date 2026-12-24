---
description: ドキュメント内にレベル1の見出しがなければ警告します。
---

# `require-h1`

ドキュメント内にレベル1の見出しがなければ警告します。

レベル1の見出しとは、アクセシビリティの見出しレベルが`1`である要素、[HTMLの計算された見出しレベル](https://momdo.github.io/html/sections.html#get-an-element%27s-computed-heading-level)が`1`である要素、またはHTMLのアルゴリズムからは見えないpretenderの`h1`です。現行のHTML-AAMでは`headingoffset`付きの`h1`でもアクセシビリティのレベルは1のままなので、このルールは満たされます。HTMLとa11yの不一致は[`heading-levels-match-aria`](/docs/rules/heading-levels-match-aria)が扱います。アクセシビリティの見出しレベルが`1`でなく（明示の`aria-level`）、`headingoffset`や`headingreset`がマークアップから分からない（実行時にしか分からないフレームワークの`headingoffset={n}`、`headingreset={cond}`や、スプレッド属性やどのプリテンダーにも解決されなかったコンポーネントが与えるかもしれないもの）ためにHTMLの計算された見出しレベルが`1`かもしれない見出しは、レベル1の見出しとみなします。

<!-- textlint-disable ja-technical-writing/sentence-length -->

このルールは、WCAG 2.2の[達成基準 1.3.1](https://waic.jp/translations/WCAG22/#info-and-relationships)のための[達成方法 H42](https://waic.jp/translations/WCAG22/Techniques/html/H42)と、[見出しレベルのスキップに関するプラクティス](https://developer.mozilla.org/ja/docs/Web/HTML/Element/Heading_Elements#%E3%82%A2%E3%82%AF%E3%82%BB%E3%82%B7%E3%83%93%E3%83%AA%E3%83%86%E3%82%A3%E3%81%AE%E8%80%83%E6%85%AE)、および[Web Accessibility Tutorials - Headings (英語ページ)](https://www.w3.org/WAI/tutorials/page-structure/headings/)に基づいて設けられています。

<!-- textlint-enable ja-technical-writing/sentence-length -->

必要なのはドキュメントのレベル1の見出しです。`template`要素の内容と宣言的シャドウルートは独立したツリーで、どこに挿入されるかはマークアップからはわからないため、その中の見出しでは満たされません。ReactとVueでは、ディレクティブのない`template`要素の子要素はドキュメントのツリーにあります。

テンプレート言語が名前を出力する要素（`<h<%= level %>>`）は`h1`かもしれないため、それがあるドキュメントは報告しません。コンポーネント自身が描画する`h1`は、ドキュメントの見出しとして扱います。[ルールが読むもの](/docs/guides/beyond-html#what-the-rules-read)も参照してください。

旧`required-h1`ルールから、[`no-duplicate-h1`](/docs/rules/no-duplicate-h1)とともに分割されました。

<!-- textlint-disable ja-technical-writing/ja-no-mixed-period -->

❌ 間違ったコード例

```html
<html>
  <head>
    <title>page</title>
  </head>
  <body>
    <main>
      <p>text</p>
    </main>
  </body>
</html>
```

✅ 正しいコード例

```html
<html>
  <head>
    <title>page</title>
  </head>
  <body>
    <main>
      <h1>heading</h1>
      <p>text</p>
    </main>
  </body>
</html>
```

```html
<html>
  <body>
    <div role="heading" aria-level="1">heading</div>
  </body>
</html>
```

<!-- textlint-enable ja-technical-writing/ja-no-mixed-period -->
