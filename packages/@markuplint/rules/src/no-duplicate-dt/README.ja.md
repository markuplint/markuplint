---
description: '`<dl>`内で名前が重複することを禁止します。'
---

# `no-duplicate-dt`

<!-- textlint-disable ja-technical-writing/ja-no-mixed-period -->

`<dl>`内で名前が重複することを禁止します。

条件の別々の分岐（Svelteの`{#if}`と`{:else}`、Vueの`v-if`と`v-else`、JSXとAstroの`a ? … : …`、[テンプレート言語](/docs/guides/beyond-html#branches)の`<% if %>`と`<% else %>`）にある名前は、同時にレンダリングされないため、互いに比較しません。詳しくは[コンポーネントと条件分岐の扱い](/docs/guides/beyond-html#what-the-rules-read)を参照してください。

:::info

このルールは、どのプリセットにも含まれていません。`markuplint:html-standard`に含まれるのは、HTML Living StandardがMUSTと定める要件のルールだけです。このルールの要件はSHOULDです。

:::

❌ 間違ったコード例

```html
<dl>
  <dt>名前1</dt>
  <dd>内容1</dd>
  <dt>名前1</dt>
  <dd>内容2</dd>
  <div>
    <dt>名前1</dt>
    <dd>内容3</dd>
  </div>
</dl>
```

✅ 正しいコード例

```html
<dl>
  <dt>名前1</dt>
  <dd>内容1</dd>
  <dt>名前2</dt>
  <dd>内容2</dd>
  <div>
    <dt>名前3</dt>
    <dd>内容3</dd>
  </div>
</dl>
```

<!-- textlint-enable ja-technical-writing/ja-no-mixed-period -->
