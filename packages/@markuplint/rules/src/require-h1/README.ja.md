---
description: ドキュメント内にレベル1の見出しがなければ警告します。
---

# `require-h1`

ドキュメント内にレベル1の見出しがなければ警告します。

レベル1の見出しとは、アクセシビリティの見出しレベルが`1`である要素、または[HTMLの計算された見出しレベル](https://momdo.github.io/html/sections.html#get-an-element%27s-computed-heading-level)が`1`で、計算されたロールが`heading`のままの要素です。[プリテンダー](/docs/guides/beyond-html#pretenders)で`h1`として扱われるコンポーネントも、レベル1の見出しです。現行のHTML-AAMでは`headingoffset`付きの`h1`でもアクセシビリティのレベルは1のままなので、このルールには違反しません。2つのレベルの不一致は[`heading-levels-match-aria`](/docs/rules/heading-levels-match-aria)が報告します。

アクセシビリティの見出しレベルが（明示的な`aria-level`によって）`1`でない見出しも、HTMLの計算された見出しレベルが`1`になる可能性があれば、レベル1の見出しとみなします。`headingoffset`や`headingreset`の値をソースコードから判別できない場合です。値が実行時にしか確定しない場合（フレームワークの`headingoffset={n}`、`headingreset={cond}`）と、スプレッド属性や、対応する[プリテンダー](/docs/guides/beyond-html#pretenders)がないコンポーネントが設定する可能性がある場合が該当します。`aria-level`の値が実行時にしか確定しない（`aria-level={a}`）見出しや、スプレッド属性が`aria-level`を上書きする可能性がある見出しも、レベル1の見出しとみなします。

<!-- textlint-disable ja-technical-writing/sentence-length -->

このルールは、WCAG 2.2の[達成基準1.3.1](https://waic.jp/translations/WCAG22/#info-and-relationships)のための[達成方法H42](https://waic.jp/translations/WCAG22/Techniques/html/H42)と、[見出しレベルのスキップに関するプラクティス](https://developer.mozilla.org/ja/docs/Web/HTML/Element/Heading_Elements#%E3%82%A2%E3%82%AF%E3%82%BB%E3%82%B7%E3%83%93%E3%83%AA%E3%83%86%E3%82%A3%E3%81%AE%E8%80%83%E6%85%AE)、および[Web Accessibility Tutorials - Headings（英語ページ）](https://www.w3.org/WAI/tutorials/page-structure/headings/)に基づいています。

<!-- textlint-enable ja-technical-writing/sentence-length -->

レベル1の見出しは、ドキュメント自体に必要です。`template`要素の内容と宣言的シャドウルートは、それぞれ独立したツリーです。どこに挿入されるかをソースコードから判別できないため、その中に見出しがあっても、必要な見出しとはみなしません。ReactとVueでは、ディレクティブのない`template`要素の子要素はドキュメントのツリーに属します。

テンプレート言語が要素名を出力する場合（`<h<%= level %>>`）、その要素は`h1`の可能性があるため、それを含むドキュメントは報告しません。対応するプリテンダーがないコンポーネントや、式、スロット、内容を与える属性（`v-html`）が見出しをレンダリングする可能性があるドキュメントも、報告しません（eRubyの`<body><%= yield %></body>`）。ただし、見出しを含められない要素（`<title>`や`<p>`）の中にあるものは対象外です。文字だけを出力するコード（Svelteの`{text}`、Vueの`{{ text }}`、EJSの`<%= text %>`）とカスタム要素（`<my-el>`）も、見出しをレンダリングする可能性があるものとはみなしません。コンポーネント自身がレンダリングする`h1`は、ドキュメントの見出しとして扱います。詳しくは[コンポーネントと条件分岐の扱い](/docs/guides/beyond-html#what-the-rules-read)を参照してください。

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
