---
description: ドキュメント内に表示状態のmain要素が複数存在することを禁止します。
---

# `no-duplicate-visible-main`

ドキュメント内に表示状態の`<main>`要素が複数存在することを禁止します。[HTML Living Standard](https://momdo.github.io/html/grouping-content.html#the-main-element)により、ドキュメント内に表示状態の`main`要素は1つまでです。`hidden`属性を持つ`<main>`要素は表示状態とみなされません。`hidden`属性がマークアップから分からない`<main>`要素(描画されるまで値が分からない場合、スプレッド属性が設定または上書きする可能性がある場合、`as`属性だけを書いたフレームワークのコンポーネントが設定するか自分で受け取る可能性がある場合)は、表示されるかどうかが分からないため、警告も数えることもしません。

コンポーネント自身がレンダリングする`<main>`も数え、コンポーネントの位置に報告します。条件の別々の分岐にあるものと、1つのファイルにある2つのコンポーネントのものは、まとめて数えません。`template`要素の内容とシャドウルートはドキュメントの中にないため、そこにある`<main>`は別に数えます。[ルールが読むもの](/docs/guides/beyond-html#what-the-rules-read)も参照してください。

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
