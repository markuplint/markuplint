---
description: 見出しレベルをスキップすると警告します
---

# `no-skipped-heading-level`

<!-- textlint-disable ja-technical-writing/ja-no-mixed-period -->

見出しレベルをスキップすると警告します。

> アウトライン内の別の見出しリードに続く各見出しは、リードの見出しレベルよりも小さい、等しい、または1つ大きい見出しレベルを持たなければならない。

[HTML Living Standard 4.3.11 見出しとアウトライン](https://momdo.github.io/html/sections.html#headings-and-outlines-2:~:text=%E3%82%A2%E3%82%A6%E3%83%88%E3%83%A9%E3%82%A4%E3%83%B3%E5%86%85%E3%81%AE%E5%88%A5%E3%81%AE%E8%A6%8B%E5%87%BA%E3%81%97%E3%83%AA%E3%83%BC%E3%83%89%E3%81%AB%E7%B6%9A%E3%81%8F%E5%90%84%E8%A6%8B%E5%87%BA%E3%81%97%E3%81%AF%E3%80%81%E3%83%AA%E3%83%BC%E3%83%89%E3%81%AE%E8%A6%8B%E5%87%BA%E3%81%97%E3%83%AC%E3%83%99%E3%83%AB%E3%82%88%E3%82%8A%E3%82%82%E5%B0%8F%E3%81%95%E3%81%84%E3%80%81%E7%AD%89%E3%81%97%E3%81%84%E3%80%81%E3%81%BE%E3%81%9F%E3%81%AF1%E3%81%A4%E5%A4%A7%E3%81%8D%E3%81%84%E8%A6%8B%E5%87%BA%E3%81%97%E3%83%AC%E3%83%99%E3%83%AB%E3%82%92%E6%8C%81%E3%81%9F%E3%81%AA%E3%81%91%E3%82%8C%E3%81%B0%E3%81%AA%E3%82%89%E3%81%AA%E3%81%84%E3%80%82)より引用

ここで比較する見出しレベルは、[HTML の算出見出しレベル](https://momdo.github.io/html/sections.html#get-an-element%27s-computed-heading-level)（`h1`–`h6` のネイティブランクに、包含的祖先上の `headingoffset` / `headingreset` を加えたもの）であり、タグ名だけでも、アクセシビリティに露出するレベルでもありません。明示的な `aria-level` はこのルールでは見ません。

`headingoffset` や `headingreset` の値が実行時にしか分からない場合（フレームワークの `headingoffset={n}`）、見出しが取りうるレベルは複数になります。このルールは、2つの見出しが取りうるどのレベルでも飛ばしが成り立つときだけ報告します。offset は足すだけなので、`h1` のあとの `headingoffset={n}` の中の `h3` は報告しますが、`headingoffset={n}` の中の `h2` のあとの `h4` は報告しません。読むのは書かれた `headingoffset` と `headingreset` だけで、スプレッド属性（`{...props}`）やコンポーネントが与えるかもしれない offset は考慮しません。

<!-- prettier-ignore-end -->

❌ 間違ったコード例

```html
<h1>見出し1</h1>
<h3>見出し3<!-- スキップされている --></h3>
<h4>見出し3</h4>
```

```html
<h1>タイトル</h1>
<section headingoffset="2">
  <h1>節<!-- 算出レベル 3: スキップ --></h1>
</section>
```

✅ 正しいコード例

```html
<h1>見出し1</h1>
<h2>見出し2</h2>
<h3>見出し3</h3>
```

```html
<h1 headingoffset="1">タイトル</h1>
<h3>節<!-- 算出レベル 2 のあと 3 --></h3>
```

この制約は「別の見出しリードに続く」見出しにのみ適用されます。文書（あるいはフラグメント）の最初の見出しはリードを持たないため、どのレベルから始まっても正しいコードです。`template`要素の内容と宣言的シャドウルートは独立したツリーで、どこに挿入されるかはマークアップからはわからないため、ツリーごとの見出しをそれぞれ独立した並びとして扱います。ReactとVueでは、ディレクティブのない`template`要素の子要素はドキュメントのツリーにあります。

```html
<!-- 最初の見出しが h3 の記事フラグメント -->
<h3>節の見出し</h3>
<h4>小見出し</h4>
```

<!-- textlint-enable ja-technical-writing/ja-no-mixed-period -->
