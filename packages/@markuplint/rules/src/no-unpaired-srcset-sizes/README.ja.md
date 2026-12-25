---
id: no-unpaired-srcset-sizes
description: srcsetに幅ディスクリプタがある場合にsizes属性を、sizes属性がある場合に幅ディスクリプタを必須とします。
---

# `no-unpaired-srcset-sizes`

[HTML Living Standard](https://momdo.github.io/html/images.html#srcset-attributes)に基づき、`<img>`、`<source>`、`<link>`要素を検査します。`<img>`と`<source>`では、`srcset`に幅ディスクリプタがある場合は`sizes`属性を、`sizes`属性がある場合は幅ディスクリプタを必須とします。`<link>`では、`imagesrcset`に幅ディスクリプタがある場合に`imagesizes`属性を必須とします。

> img要素は、次の場合に自動サイズを許可する：そのloading属性がLazy状態であり、かつ、そのsizes属性の値が"auto"（ASCII大文字・小文字不区別）である、または"auto,"（ASCII大文字・小文字不区別）で始まる。

[HTML Living Standard: img要素の自動サイズの許可](https://momdo.github.io/html/embedded-content.html#allows-auto-sizes)より引用

> If the imagesrcset attribute is present and has any image candidate strings using a width descriptor, the imagesizes attribute must also be present, and is a sizes attribute.

[HTML Living Standard: link要素](https://momdo.github.io/html/semantics.html#attr-link-imagesizes)より引用

旧`srcset-sizes-constraint`ルールから、[`no-mixed-srcset-descriptors`](/docs/rules/no-mixed-srcset-descriptors)、[`sizes-auto-requires-lazy-loading`](/docs/rules/sizes-auto-requires-lazy-loading)、[`no-always-matching-source`](/docs/rules/no-always-matching-source)とともに分割されました。

| #   | 制約                                                                                                     | 対象                       |
| --- | -------------------------------------------------------------------------------------------------------- | -------------------------- |
| 1   | `sizes`がある場合、`srcset`には**幅ディスクリプタ**（`w`）だけを使う                                     | `img`, `source`            |
| 2   | `srcset`に幅ディスクリプタがある場合、`sizes`が必須                                                      | `img`                      |
| 3   | 2と同じ。ただし、後続兄弟の`<img>`が自動サイズを許可する場合（`loading="lazy"`かつ`sizes="auto"`）は除く | `source`（`<picture>`内）  |
| 4   | `imagesrcset`に幅ディスクリプタがある場合、`imagesizes`が必須                                            | `link`（画像のプリロード） |

<!-- textlint-disable ja-technical-writing/ja-no-mixed-period -->

## 動作

- `<img>`、`<picture>`内の`<source>`、`<link>`要素だけを検査します。`<link>`は、`imagesrcset`を指定できる場合（`rel`が`preload`を含み、`as`が`image`）だけ検査します。それ以外の場合は、[`no-disallowed-attr`](/docs/rules/no-disallowed-attr)が`imagesrcset`を報告します。`<link>`の`imagesizes`には`auto`を指定できないため、`<source>`のような例外はありません。
- 動的な属性値（Vueの`:srcset="x"`、JSXの`srcset={x}`など）は検査しません。
- スプレッド属性を持つ要素は検査しません。JSXの`{...props}`、Vueの`v-bind="obj"`と`:[key]`、Pugの`&attributes`、属性の位置にあるテンプレート言語のブロック（`<?= $attrs ?>`）が該当します。これらの属性が[条件の分岐](/docs/guides/beyond-html#branches)にある要素（`<img <?php if ($a): ?> sizes="…" <?php endif; ?>>`）も検査しません。
- コードとして書かれたリテラル（`srcset={"a.png 1x"}`）は、フレームワークがレンダリングする値として評価します。フレームワークが出力しないリテラル（`null`、`false`）と、レンダリング結果が不明なリテラルは、動的な値と同じく検査しません。
- ディスクリプタのない画像候補（例: `480w`や`2x`のない`image.png`）は、幅ディスクリプタに含めません。
- 後続兄弟の`<img>`の`sizes`を`auto`とみなすのは、値が`auto`であるか`auto,`で始まる場合だけです（大文字・小文字は区別しません。前後の空白は除去しません）。`auto 100vw`は`auto`とみなしません。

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
