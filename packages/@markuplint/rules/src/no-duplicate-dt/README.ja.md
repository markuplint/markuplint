---
description: '`<dl>`内の名前の重複禁止'
---

# `no-duplicate-dt`

<!-- textlint-disable ja-technical-writing/ja-no-mixed-period -->

`<dl>`内の名前の重複禁止

条件の別々の分岐（Svelteの`{#if}`と`{:else}`、Vueの`v-if`と`v-else`、JSXとAstroの`a ? … : …`、[テンプレート言語](/docs/guides/beyond-html#branches)の`<% if %>`と`<% else %>`）にある名前は、同時に描画されないため、互いに比較しません。[ルールが読むもの](/docs/guides/beyond-html#what-the-rules-read)も参照してください。

:::info

いずれのプリセットにも含まれません。`markuplint:html-standard` は HTML LS の MUST に対応するルールのみを収容する方針で、このルールは SHOULD です。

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
