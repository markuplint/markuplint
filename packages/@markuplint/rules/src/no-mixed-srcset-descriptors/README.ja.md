---
id: no-mixed-srcset-descriptors
description: srcset属性内で幅ディスクリプタとピクセル密度ディスクリプタを混在させることを禁止します。
---

# `no-mixed-srcset-descriptors`

[HTML Living Standard](https://momdo.github.io/html/images.html#srcset-attributes)に基づき、`<img>`要素と`<source>`要素の1つの`srcset`属性の中で、**幅**（`w`）と**ピクセル密度**（`x`）のディスクリプタを混在させることを禁止します。

旧`srcset-sizes-constraint`ルールから、[`no-unpaired-srcset-sizes`](/docs/rules/no-unpaired-srcset-sizes)、[`sizes-auto-requires-lazy-loading`](/docs/rules/sizes-auto-requires-lazy-loading)、[`no-always-matching-source`](/docs/rules/no-always-matching-source)とともに分割されました。

<!-- textlint-disable ja-technical-writing/ja-no-mixed-period -->

## 動作

- `<img>`要素と、`<picture>`内の`<source>`要素だけを検査します。
- 動的な属性値（Vueの`:srcset="x"`、JSXの`srcset={x}`など）は対象外です。
- スプレッド属性（JSXの`{...props}`、Vueの`v-bind="obj"`と`:[key]`、Pugの`&attributes`、`<?= $attrs ?>`のように属性の位置にあるテンプレート言語のブロック）を持つ要素は対象外です。
- コードとして書かれたリテラル（`srcset={"a.png 1x"}`）は、フレームワークがレンダリングする値として検査します。フレームワークが出力しないリテラル（`null`、`false`）と、レンダリングされる値を判別できないリテラルは、動的な値と同じく対象外です。
- ディスクリプタのない画像候補（例: `480w`や`2x`のない`image.png`）は、暗黙の`1x`密度ディスクリプタを持つものとして扱います。

❌ 間違ったコード例

```html
<img srcset="a.png 480w, b.png 2x" src="a.png" alt="写真" />
```

✅ 正しいコード例

```html
<!-- すべて幅ディスクリプタ -->
<img srcset="a.png 480w, b.png 1024w" sizes="100vw" src="b.png" alt="写真" />

<!-- すべてピクセル密度ディスクリプタ -->
<img srcset="a.png 1x, b.png 2x" src="a.png" alt="写真" />
```

<!-- textlint-enable ja-technical-writing/ja-no-mixed-period -->

## `no-invalid-attr-value`との重複について {#note-on-overlap-with-no-invalid-attr-value}

[`no-invalid-attr-value`](/docs/rules/no-invalid-attr-value)ルールの`Srcset`型のバリデーターも、同じ内容を検査します。両方のルールが有効な場合、幅ディスクリプタと密度ディスクリプタの混在は、両方のルールから報告されることがあります。これは意図した動作です。`no-invalid-attr-value`は`srcset`属性の値の構文を検証し、このルールはディスクリプタの組み合わせを検査します。重複した報告を避けたい場合、この検査は`no-invalid-attr-value`だけに任せられます。

## 参照

- [HTML Living Standard - Srcset attributes](https://momdo.github.io/html/images.html#srcset-attributes)
