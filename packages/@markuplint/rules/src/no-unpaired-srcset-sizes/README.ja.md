---
id: no-unpaired-srcset-sizes
description: srcsetの幅ディスクリプタとsizes属性の相互必須関係をチェックします。
---

# `no-unpaired-srcset-sizes`

[HTML Living Standard](https://momdo.github.io/html/images.html#srcset-attributes) に基づき、`<img>`、`<source>`、`<link>` 要素の `srcset`（`<link>` は `imagesrcset`）の幅ディスクリプタと `sizes` 属性（`<link>` は `imagesizes`）の相互必須関係をチェックします。

> img要素は、次の場合に自動サイズを許可する：そのloading属性がLazy状態であり、かつ、そのsizes属性の値が"auto"（ASCII大文字・小文字不区別）である、または"auto,"（ASCII大文字・小文字不区別）で始まる。

[HTML Living Standard: img要素の自動サイズの許可](https://momdo.github.io/html/embedded-content.html#allows-auto-sizes)より引用

> If the imagesrcset attribute is present and has any image candidate strings using a width descriptor, the imagesizes attribute must also be present, and is a sizes attribute.

[HTML Living Standard: link要素](https://momdo.github.io/html/semantics.html#attr-link-imagesizes)より引用

旧`srcset-sizes-constraint`ルールから、[`no-mixed-srcset-descriptors`](/docs/rules/no-mixed-srcset-descriptors)、[`sizes-auto-requires-lazy-loading`](/docs/rules/sizes-auto-requires-lazy-loading)、[`no-always-matching-source`](/docs/rules/no-always-matching-source)とともに分割されました。

| #   | 制約                                                                                                    | 対象                       |
| --- | ------------------------------------------------------------------------------------------------------- | -------------------------- |
| 1   | `sizes` がある場合、`srcset` は **幅ディスクリプタ**（`w`）のみ使用する                                 | `img`, `source`            |
| 2   | `srcset` に幅ディスクリプタがある場合、`sizes` が必須                                                   | `img`                      |
| 3   | 2 と同じ、ただし後続兄弟 `<img>` が auto-sizes を許す（`loading="lazy"` かつ `sizes="auto"`）場合は除外 | `source`（`<picture>` 内） |
| 4   | `imagesrcset` に幅ディスクリプタがある場合、`imagesizes` が必須                                         | `link`（画像のプリロード） |

<!-- textlint-disable ja-technical-writing/ja-no-mixed-period -->

## 動作

- `<img>`、`<picture>` 内の `<source>`、`<link>` 要素のみチェックします。`<link>` は `imagesrcset` を指定できる場合（`rel` が `preload` を含み、`as` が `image`）だけチェックします。それ以外では [`no-disallowed-attr`](/docs/rules/no-disallowed-attr) が `imagesrcset` を指摘します。`<link>` の `imagesizes` は `auto` にできないため、`<source>` のような例外はありません。
- 動的な属性値（Vue の `:srcset="x"`、JSX の `srcset={x}` など）やスプレッド属性(JSXの`{...props}`、Vueの`v-bind="obj"`と`:[key]`、Pugの`&attributes`、`<?= $attrs ?>`のように属性の位置にあるテンプレート言語のブロック)を持つ要素と、これらの属性が[条件の分岐](/docs/guides/beyond-html#branches)にある要素(`<img <?php if ($a): ?> sizes="…" <?php endif; ?>>`)はスキップされます。コードとして書かれたリテラル（`srcset={"a.png 1x"}`）は、フレームワークが描画する値として評価されます。フレームワークが出力しないリテラル（`null`、`false`）や、描画結果が分からないリテラルは、動的な値と同じくスキップされます。
- ディスクリプタなしの画像候補（例: `480w` や `2x` のない `image.png`）は幅ディスクリプタとしてカウントされません。
- 後続兄弟 `<img>` の `sizes` が auto と扱われるのは、値が `auto` であるか `auto,` で始まる場合のみです（大文字小文字不区別、前後の空白は除去しません）。`auto 100vw` は auto ではありません。

❌ 間違ったコード例

```html
<!-- sizes + 密度ディスクリプタ -->
<img srcset="a.png 1x, b.png 2x" sizes="100vw" src="a.png" alt="写真" />

<!-- 幅ディスクリプタがあるのにsizesがない -->
<img srcset="a.png 480w, b.png 1024w" src="b.png" alt="写真" />

<!-- link: 幅ディスクリプタがあるのにimagesizesがない -->
<link rel="preload" as="image" imagesrcset="a.png 480w, b.png 1024w" />

<!-- sourceで幅ディスクリプタがあるのにsizesがなく、兄弟imgがlazyでもない -->
<picture>
  <source srcset="a.webp 480w, b.webp 1024w" />
  <img src="a.jpg" alt="写真" />
</picture>

<!-- sourceで幅ディスクリプタがあるのにsizesがなく、兄弟imgはlazyだがsizesがautoではない -->
<picture>
  <source srcset="a.webp 480w, b.webp 1024w" />
  <img src="a.jpg" loading="lazy" alt="写真" />
</picture>
```

✅ 正しいコード例

```html
<!-- 幅ディスクリプタとsizes -->
<img srcset="a.png 480w, b.png 1024w" sizes="(max-width: 600px) 480px, 1024px" src="b.png" alt="写真" />

<!-- sizesなしの密度ディスクリプタ -->
<img srcset="a.png 1x, b.png 2x" src="a.png" alt="写真" />

<!-- link: 幅ディスクリプタとimagesizes、imagesizesなしの密度ディスクリプタ -->
<link rel="preload" as="image" imagesrcset="a.png 480w, b.png 1024w" imagesizes="100vw" />
<link rel="preload" as="image" imagesrcset="a.png 1x, b.png 2x" />

<!-- sourceで幅ディスクリプタとsizesなし、ただし兄弟imgがauto-sizesを許す -->
<picture>
  <source srcset="a.webp 480w, b.webp 1024w" />
  <img src="a.jpg" loading="lazy" sizes="auto" alt="写真" />
</picture>
```

<!-- textlint-enable ja-technical-writing/ja-no-mixed-period -->

## 参照

- [HTML Living Standard - Srcset attributes](https://momdo.github.io/html/images.html#srcset-attributes)
- [HTML Living Standard - The img element](https://momdo.github.io/html/embedded-content.html#the-img-element)
- [HTML Living Standard - The source element](https://momdo.github.io/html/embedded-content.html#the-source-element)
- [HTML Living Standard - An img element allows auto-sizes](https://momdo.github.io/html/embedded-content.html#allows-auto-sizes)
