---
description: autofocusスコープ起点要素が同じである複数の要素にautofocus属性を指定することを禁止します。
---

# `no-duplicate-autofocus`

[autofocusスコープ起点要素](https://momdo.github.io/html/interaction.html#nearest-ancestor-autofocus-scoping-root-element)が同じである複数の要素に`autofocus`属性を指定することを禁止します。[HTML Living Standard](https://momdo.github.io/html/interaction.html#the-autofocus-attribute)では、直近の祖先autofocusスコープ起点要素が同じである2つの要素に`autofocus`属性を指定してはならないと定められています。

要素が`dialog`要素であるか`popover`属性を持つ場合、スコープ起点はその要素自身です。それ以外の場合は、このどちらかに当てはまる直近の祖先要素です。そのような祖先がなければ、文書全体がスコープ起点になります。したがって、2つの`dialog`要素や`popover`要素に、それぞれ`autofocus`の対象を指定できます。

ソースコードから判別できない`autofocus`属性は警告せず、件数にも含めません。要素自身や祖先が`popover`属性を持つかどうかを判別できない場合も、スコープ起点が不明なため検査しません。フレームワークが別の場所にレンダリングする内容（Alpine.jsの`<template x-teleport>`、JSXの`createPortal()`）も、その内容の中の`dialog`要素や`popover`要素に含まれる場合を除いて、同じ理由で検査しません。次の場合、属性はソースコードから判別できません。

- 値がレンダリング時まで確定しない
- スプレッド属性が設定または上書きする可能性がある
- `as`属性があり、対応するプリテンダーがないフレームワークのコンポーネントで、コンポーネントがその属性を設定するか、propsとして自身で使用する可能性がある

条件の別々の分岐（Svelteの`{#if}`と`{:else}`、Vueの`v-if`と`v-else`、JSXとAstroの`a ? … : …`）にある要素は、同時にレンダリングされないため、互いに比較しません。コンポーネント自身がレンダリングする要素の`autofocus`属性も件数に含め、コンポーネントの位置に報告します。詳しくは[コンポーネントと条件分岐の扱い](/docs/guides/beyond-html#what-the-rules-read)を参照してください。

❌ 間違ったコード例

```html
<input autofocus /> <button autofocus>送信</button>
```

```html
<dialog>
  <input autofocus />
  <button autofocus>送信</button>
</dialog>
```

✅ 正しいコード例

```html
<input autofocus /> <button>送信</button>
```

```html
<dialog>
  <input autofocus />
</dialog>
<dialog>
  <button autofocus>送信</button>
</dialog>
```
