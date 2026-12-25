---
id: sizes-auto-requires-lazy-loading
description: sizes="auto"を使用する箇所でloading="lazy"を必須とします。imgではautoをリテラルで書くことを、sourceが依存するimgではsizes="auto"も必須とします。
---

# `sizes-auto-requires-lazy-loading`

[HTML Living Standard](https://momdo.github.io/html/embedded-content.html#the-img-element)に基づき、`<img>`要素と`<source>`要素で`sizes="auto"`を使用する箇所に`loading="lazy"`を必須とします。`<source>`の場合は、後続兄弟の`<img>`にも`sizes="auto"`が必要です。自動サイズを許可するのは、そのような`<img>`だけであるためです。

`<img>`が自動サイズを許可するかどうかは、`sizes`のリテラル値で決まります。`<img>`の`sizes`に`auto`を指定する場合、値は`auto`そのものであるか、`auto,`で始まる必要があります。`auto`の前と直後に、空白やコメントは置けません（[sizes属性](https://momdo.github.io/html/images.html#sizes-attributes)）。

> img要素は、次の場合に自動サイズを許可する：そのloading属性がLazy状態であり、かつ、そのsizes属性の値が"auto"（ASCII大文字・小文字不区別）である、または"auto,"（ASCII大文字・小文字不区別）で始まる。

[HTML Living Standard: img要素の自動サイズの許可](https://momdo.github.io/html/embedded-content.html#allows-auto-sizes)より引用

旧`srcset-sizes-constraint`ルールから、[`no-unpaired-srcset-sizes`](/docs/rules/no-unpaired-srcset-sizes)、[`no-mixed-srcset-descriptors`](/docs/rules/no-mixed-srcset-descriptors)、[`no-always-matching-source`](/docs/rules/no-always-matching-source)とともに分割されました。

| #   | 制約                                                                                    | 対象                      |
| --- | --------------------------------------------------------------------------------------- | ------------------------- |
| 1   | `<img>`の`sizes="auto"`には`loading="lazy"`が必須                                       | `img`                     |
| 2   | `<source>`の`sizes="auto"`には後続兄弟の`<img>`に`loading="lazy"`と`sizes="auto"`が必須 | `source`（`<picture>`内） |
| 3   | `auto`を指定する`<img>`の`sizes`は、`auto`そのものであるか、`auto,`で始まる必要がある   | `img`                     |

<!-- textlint-disable ja-technical-writing/ja-no-mixed-period -->

## 動作

- `<img>`と`<picture>`内の`<source>`要素だけを、`srcset`属性がある場合に限り検査します。
- `srcset`のない`<img>`の`sizes`に指定できるのは、`loading="lazy"`を伴う`auto`だけです。これは別のルールが検査します。`loading="lazy"`のない`sizes`は[`no-disallowed-attr`](/docs/rules/no-disallowed-attr)が、`auto`以外の値は[`no-invalid-attr-value`](/docs/rules/no-invalid-attr-value)が報告します。`sizes`の値が動的でも、`loading`属性がないか`lazy`以外であれば、`no-disallowed-attr`が報告します。`loading`の値が動的な場合は、遅延読み込みかどうかを検査しません。
- 動的な属性値（Vueの`:sizes="x"`、JSXの`sizes={x}`など）は検査しません。
- スプレッド属性を持つ要素は検査しません。JSXの`{...props}`、Vueの`v-bind="obj"`と`:[key]`、Pugの`&attributes`、属性の位置にあるテンプレート言語のブロック（`<?= $attrs ?>`）が該当します。これらの属性が[条件の分岐](/docs/guides/beyond-html#branches)にある要素（`<img <?php if ($a): ?> loading="…" <?php endif; ?>>`）も検査しません。
- コードとして書かれたリテラル（`sizes={"auto"}`）は、フレームワークがレンダリングする値として評価します。フレームワークが出力しないリテラル（`null`、`false`）と、レンダリング結果が不明なリテラルは、動的な値と同じく検査しません。
- `auto`は、値の文法に従い、リストの最初の項目にある場合だけ認識します。大文字・小文字は区別せず、前後の空白とコメントは許可します。たとえば`sizes="auto, 100vw"`と`sizes=" auto , 100vw"`は`auto`を指定していますが、`sizes="auto 100vw"`は指定していません。2番目以降の`auto`（`sizes="100vw, auto"`）は構文エラーで、[`no-invalid-attr-value`](/docs/rules/no-invalid-attr-value)が報告します。
- `<source>`では、`auto`の前後の空白とコメントを許可します。`<img>`では許可しません（制約3）。`<source>`が依存する後続兄弟の`<img>`は、`sizes`が`auto`そのものであるか、`auto,`で始まる場合にだけ自動サイズを許可します。

❌ 間違ったコード例

```html
<img srcset="a.png 480w" sizes="auto" src="a.png" alt="写真" />

<picture>
  <source srcset="a.webp 480w" sizes="auto" />
  <img src="a.jpg" alt="写真" />
</picture>

<picture>
  <source srcset="a.webp 480w" sizes="auto" />
  <img src="a.jpg" loading="lazy" alt="写真" />
</picture>

<img srcset="a.png 480w" sizes=" auto , 100vw" loading="lazy" src="a.png" alt="写真" />
```

✅ 正しいコード例

```html
<img srcset="a.png 480w" sizes="auto" loading="lazy" src="a.png" alt="写真" />

<picture>
  <source srcset="a.webp 480w" sizes=" auto , 100vw" />
  <img src="a.jpg" loading="lazy" sizes="auto" alt="写真" />
</picture>
```

<!-- textlint-enable ja-technical-writing/ja-no-mixed-period -->

## 参照

- [HTML Living Standard - The img element](https://momdo.github.io/html/embedded-content.html#the-img-element)
- [HTML Living Standard - The source element](https://momdo.github.io/html/embedded-content.html#the-source-element)
- [HTML Living Standard - An img element allows auto-sizes](https://momdo.github.io/html/embedded-content.html#allows-auto-sizes)
- [HTML Living Standard - Sizes attributes](https://momdo.github.io/html/images.html#sizes-attributes)
