---
id: no-always-matching-source
description: 後ろにsrcset属性を持つ兄弟要素があるsource要素に、media属性またはtype属性を必須とします。
---

# `no-always-matching-source`

[HTML Living Standard](https://momdo.github.io/html/embedded-content.html#the-source-element)に基づき、`srcset`属性を持つ`<source>`要素や`<img>`要素が兄弟として後ろにある`<source>`要素に、有効な`media`属性か`type`属性（または両方）を必須とします。どちらもない場合、その`<source>`は常にマッチするため、後続の候補が使われることはありません。

旧`srcset-sizes-constraint`ルールから、[`no-unpaired-srcset-sizes`](/docs/rules/no-unpaired-srcset-sizes)、[`no-mixed-srcset-descriptors`](/docs/rules/no-mixed-srcset-descriptors)、[`sizes-auto-requires-lazy-loading`](/docs/rules/sizes-auto-requires-lazy-loading)とともに分割されました。

<!-- textlint-disable ja-technical-writing/ja-no-mixed-period -->

## 動作

- `<picture>`内の`<source>`要素だけをチェックします。スプレッド属性（JSXの`{...props}`、Vueの`v-bind="obj"`と`:[key]`、Pugの`&attributes`、`<?= $attrs ?>`のように属性の位置に書かれたテンプレート言語のブロック）を持つ要素はスキップします。`media`属性や`type`属性が[条件の分岐](/docs/guides/beyond-html#branches)の中にある要素（`<source <?php if ($a): ?> media="…" <?php endif; ?>>`）もスキップします。
- `media`属性は、前後のASCII空白を除いた値が空文字列でも`all`（ASCIIの大文字と小文字は区別しない）でもない場合にだけ、`<source>`を区別するものとして扱います。`type`属性は、値を問わず常に区別するものとして扱います。`media`や`type`の値が動的な場合は、区別できるものとみなしてスキップします。コードとして書かれたリテラル（`media={"all"}`）は、フレームワークがレンダリングする値として評価します。フレームワークが出力しないリテラル（`null`、`false`）や、レンダリング結果を判別できないリテラルは、動的な値と同じくスキップします。
- その`<source>`自体が`srcset`属性を持つかどうかは関係ありません。この要件は、後ろにある兄弟の候補と区別するためのものです。

❌ 間違ったコード例

```html
<!-- srcset付き兄弟の前にmedia/typeがない -->
<picture>
  <source srcset="a.webp" />
  <source srcset="b.jpg" />
  <img src="b.jpg" alt="写真" />
</picture>

<!-- media="all"はsourceを区別しない -->
<picture>
  <source srcset="a.webp" media="all" />
  <img src="b.jpg" srcset="b.jpg" alt="写真" />
</picture>
```

✅ 正しいコード例

```html
<!-- mediaクエリで区別 -->
<picture>
  <source srcset="a.webp" media="(min-width: 600px)" />
  <source srcset="b.jpg" />
  <img src="b.jpg" alt="写真" />
</picture>

<!-- typeで区別 -->
<picture>
  <source srcset="a.webp" type="image/webp" />
  <img src="b.jpg" srcset="b.jpg" alt="写真" />
</picture>
```

<!-- textlint-enable ja-technical-writing/ja-no-mixed-period -->

## 参照

- [HTML Living Standard - The source element](https://momdo.github.io/html/embedded-content.html#the-source-element)
