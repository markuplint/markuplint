---
id: no-duplicate-sibling-attr
description: 兄弟要素間で一意でなければならない属性が、同じ親の下にある同じ種類の複数の要素に指定されている場合に警告します。
---

# `no-duplicate-sibling-attr`

[HTML Living Standard](https://html.spec.whatwg.org/)のコンテンツモデルに基づき、兄弟要素間で一意でなければならない属性（`uniqueAttrs`）が、同じ親の下にある同じ種類の複数の要素に指定されている場合に警告します。設定は[`@markuplint/html-spec`](https://github.com/markuplint/markuplint/tree/main/packages/%40markuplint/html-spec/src)にあります。

条件の別々の分岐（Svelteの`{#if}`と`{:else}`、Vueの`v-if`と`v-else`、JSXとAstroの`a ? … : …`）にある要素は、同時にレンダリングされないため、互いに比較しません。詳しくは[コンポーネントと条件分岐の扱い](/docs/guides/beyond-html#what-the-rules-read)を参照してください。

❌ 間違ったコード例

```html
<video>
  <track default src="a.vtt" />
  <track default src="b.vtt" />
</video>
```

✅ 正しいコード例

```html
<video>
  <track default src="a.vtt" />
  <track src="b.vtt" />
</video>
```
