---
id: no-extra-selected-options
description: multiple属性を持たないselect要素の中で、複数のoption要素にselected属性を指定することを禁止します。
---

# `no-extra-selected-options`

[HTML Living Standard §4.10.7 (the select element)](https://momdo.github.io/html/form-elements.html#the-select-element)では、`multiple`属性を持たない`<select>`の"list of options"のうち、`selected`属性を指定できる`<option>`は最大1個までと定められています。

ここでの"list of options"は、`<select>`の直接の子要素である`<option>`と、子要素である`<optgroup>`の直接の子要素である`<option>`のことです。

条件の別々の分岐（Svelteの`{#if}`と`{:else}`、Vueの`v-if`と`v-else`、JSXとAstroの`a ? … : …`）にある`<option>`は、同時にレンダリングされないため、互いに比較しません。詳しくは[コンポーネントと条件分岐の扱い](/docs/guides/beyond-html#what-the-rules-read)を参照してください。

❌ 間違ったコード例

```html
<select>
  <option selected>One</option>
  <option selected>Two</option>
</select>
```

✅ 正しいコード例

```html
<select>
  <option selected>One</option>
  <option>Two</option>
</select>
<select multiple>
  <option selected>One</option>
  <option selected>Two</option>
</select>
```
