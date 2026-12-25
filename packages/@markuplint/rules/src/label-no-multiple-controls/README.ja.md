---
id: label-no-multiple-controls
description: HTML LS §4.10.4に基づき、`label`要素の子孫のコントロールに関する制約を検証します。
---

# `label-no-multiple-controls`

[HTML Living Standard §4.10.4 (the label element)](https://momdo.github.io/html/forms.html#the-label-element)のコンテンツモデルは _「the label element's labeled controlでない限りlabelableな子孫は許可しない」_ と規定しています。これは次の2つの場合に分かれます。

- `for`属性が外部のラベル付け可能要素を参照している場合、その要素がラベル付けされたコントロール（labeled control）になるため、`<label>`の中にフォームコントロールを含めてはなりません。
- それ以外の場合、`<label>`の中に含められるフォームコントロール（`button`、`input`（`type="hidden"`を除く）、`meter`、`output`、`progress`、`select`、`textarea`）は1個までです。ツリー順で最初の要素がラベル付けされたコントロールになります。

このルールは両方の場合を検査します。`for`がラベル付け可能要素以外を参照している場合は[`label-for-references-labelable`](../label-for-references-labelable/)が、IDが存在しない場合は[`no-refer-to-non-existent-id`](../no-refer-to-non-existent-id/)が報告します。すべてのラベルがコントロールに関連付けられているかどうかは、アクセシビリティ上の経験則として[`label-has-control`](../label-has-control/)が検査します。

`for`の参照先が、`shadowrootreferencetarget`を持つ宣言的シャドウルート（[whatwg/html#10995](https://github.com/whatwg/html/pull/10995)、提案段階）のホストの場合は、参照の転送先の要素がラベル付けされたコントロールになります。転送先をソースコードから判別できない場合は、フォームコントロールが1個までかどうかだけを検査します。

条件の別々の分岐（Svelteの`{#if}`と`{:else}`、Vueの`v-if`と`v-else`、JSXとAstroの`a ? … : …`）にあるコントロールは、同時にレンダリングされないため、分岐ごとに数を判定します。

❌ 間違ったコード例

```html
<label>Name: <input type="text" name="first" /> <input type="text" name="last" /></label>
```

```html
<input id="username" /> <label for="username"><input /></label>
```

✅ 正しいコード例

```html
<label>Name: <input type="text" name="full" /></label> <label for="meter1">Score:</label>
<meter id="meter1" value="3" max="10">3</meter>
```

```html
<input id="username" /> <label for="username">Username</label>
```
