---
description: 1つの要素に属性が重複している場合に警告します。名前は、DOMまたはフレームワークと同じ方法で比較します。
---

# `no-duplicate-attr`

1つの要素に**属性**が重複している場合に警告します。名前は、DOMまたはフレームワークと同じ方法で比較します。

HTML要素とカスタム要素の属性名は、ASCIIの大文字・小文字を区別せずに比較します。JSXなどのフレームワークがDOM APIで設定するSVG・MathML要素の属性名は、書かれたとおりに比較します。コンポーネントのpropsも同様で、`<Foo fooBar foobar />`は重複ではありません。

<!-- textlint-disable ja-technical-writing/ja-no-mixed-period -->

> 名前が互いにASCII大文字・小文字不区別で一致する同じ開始タグで2つ以上の属性があってはならない。

[HTML Living Standard 13.1.2.3 属性](https://momdo.github.io/html/syntax.html#attributes-2:~:text=%E5%90%8D%E5%89%8D%E3%81%8C%E4%BA%92%E3%81%84%E3%81%ABASCII%E5%A4%A7%E6%96%87%E5%AD%97%E3%83%BB%E5%B0%8F%E6%96%87%E5%AD%97%E4%B8%8D%E5%8C%BA%E5%88%A5%E3%81%A7%E4%B8%80%E8%87%B4%E3%81%99%E3%82%8B%E5%90%8C%E3%81%98%E9%96%8B%E5%A7%8B%E3%82%BF%E3%82%B0%E3%81%A72%E3%81%A4%E4%BB%A5%E4%B8%8A%E3%81%AE%E5%B1%9E%E6%80%A7%E3%81%8C%E3%81%82%E3%81%A3%E3%81%A6%E3%81%AF%E3%81%AA%E3%82%89%E3%81%AA%E3%81%84%E3%80%82)より引用

<!-- textlint-enable ja-technical-writing/ja-no-mixed-period -->

テンプレート言語の[条件の別々の分岐](/docs/guides/beyond-html#branches)にある2つの属性（`<p <?php if ($a): ?> class="a" <?php else: ?> class="b" <?php endif; ?>>`）は、レンダリングされる1つのタグに同時に現れないため、重複ではありません。

自動修正は、要素に反映されないほうの属性を削除します。HTMLとVueでは後の属性、JSXとMDX、Astroのコンポーネントでは前の属性です。もう一方が分岐の中にある場合（`<p <?php if ($a): ?> class="a" <?php endif; ?> class="b">`）は、どちらも反映される可能性があるため、何も削除しません。JSXで1つの属性を2つの名前（`className`と`class`）で書いた場合も削除しません。ブラウザでは後の属性が反映されますが、サーバーでレンダリングしたHTMLでは前の属性が反映されるためです。

フレームワークのディレクティブはDOMの属性ではないため、フレームワークが重複を判定する方法で名前を比較します。

- VueとSvelteは、修飾子を含めて書かれたとおりの名前で比較します。2つの`@keydown.enter`や2つの`:class`は重複です。`@keydown.enter`と`@keydown.space`、`@keydown`と`@KEYDOWN`、`@click`と`v-on:click`は重複ではありません。`:class`と`class`も、Vueが統合するため重複ではありません。
- Vueでは、同じキーに解決される`v-bind`も重複です。Vueが最初の1つを残し、残りをエラーなしで破棄するためです。`:id.prop`と`.id`、`:id.attr`と`v-bind:id.attr`、`:view-box.camel`と`:viewBox`、`:id.foo`と`:id`（未知の修飾子は無視されます）が該当します。
- Svelteでは、同じ`on:`、`use:`、`bind:this`をいくつでも指定できます。
- Alpineとhtmxは、ブラウザのHTMLパーサーが生成した属性を参照するため、大文字・小文字を区別しません。綴りが違う名前（`@click`と`x-on:click`、`hx-on:click`と`hx-on-click`）は別の属性です。

<!-- textlint-disable ja-technical-writing/ja-no-mixed-period -->

❌ 間違ったコード例

```html
<div data-attr="value" data-Attr="db"></div>
```

```vue
<template>
  <button @keydown.enter.stop="a" @keydown.enter.stop="b"></button>
</template>
```

✅ 正しいコード例

```html
<div data-attr="value" data-Attr2="db"></div>
```

```vue
<template>
  <button @keydown.enter="a" @keydown.space="b"></button>
</template>
```

<!-- textlint-enable ja-technical-writing/ja-no-mixed-period -->
