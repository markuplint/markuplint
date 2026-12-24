---
description: 要素にアクセシブルな名前がなければ警告します。
---

# `require-accessible-name`

要素にアクセシブルな名前がなければ警告します。名前が必要かどうかはARIAロールによって異なります。

`label`が名前を与えるのは、`for`が指すコントロールです。`for`がなければ、その中にある最初のラベル付け可能要素です。同じ`label`の中にある2つ目のコントロールには名前を与えません。`label`がそのコントロールのものかどうかマークアップから分からないとき（`for`や`id`の値が描画されるまで分からない場合や、コントロールの前にコンポーネントがある場合）は、名前があるとみなします。`placeholder`が名前を与えるのは、`textarea`と、`placeholder`が効く型の`input`だけです。

要素が非表示かどうかはアクセシビリティツリーに沿って判断し、コントロールを囲む`label`はコントロールが属するツリーの中で探します。`template`要素の内容は書かれた場所では描画されず、マークアップからはどこに挿入されるか分かりません。そのため、`template`要素の外にある`aria-hidden`や`hidden`はその内容の要素を非表示にせず、外にある`label`はその内容のコントロールに名前を与えません(宣言的シャドウルートの `shadowrootreferencetarget` がそのコントロールを指すとき、ホストの`label`は名前を与えます。[whatwg/html#10995](https://github.com/whatwg/html/pull/10995)、提案)。その内容は祖先のアクセシブルネームにもなりません。宣言的シャドウルートは、ホストがそれを持てて `shadowrootmode` が `open` か `closed` のときにホストへ付きます。付いたときは、ホストを非表示にするものは内容の要素も非表示にし、ホストが内容から名前を取るときはその内容がホストの名前になります。`button` の中のように付かない `template` は何も寄与しません。付くかどうかマークアップから分からないときは、祖先を報告しません。そのシャドウルートの`slot`は、名前(`slot`属性)で割り当てられたライトDOMの子、割り当てがなければ自身の子を名前に寄与します。どの`slot`にも割り当てられないライトDOMの子は名前になりません。割り当てが分からないとき(シャドウルートの外の`slot`、フレームワークのコンポーネントの`slot`、手動の割り当て、ライトDOMの子にテンプレート構文があるとき)は、報告しません。

条件ブロック(Svelteの`{#if}`、Alpine.jsの`<template x-if>`、Vueの`v-if`・`v-else-if`・`v-else`・`v-for`をもつ要素)のどの分岐が描画されるかはマークアップから分からないため、いずれかの分岐にある名前は名前として扱い、その名前を分岐にもつ要素は報告しません。分岐の中にあるコンポーネントや式のような不明な内容は、ブロックの外にある場合と同じく不明として扱います。どの分岐も名前を与えないときは報告します。

値が描画されるまで分からない`aria-labelledby`(JSXの`aria-labelledby={id}`)は、参照先が分からないため報告しません。同じツリーに参照先の要素がない`aria-labelledby`のトークンも、`id`がマークアップから分からない要素(`<h2 id={x}>`、`<h2 {...props}>`、プリテンダーが解決しないコンポーネント、内容が分からないもの)がツリーにあるときは、それが参照先かもしれないため報告しません。何が当てはまるかは[`no-refer-to-non-existent-id`](/docs/rules/no-refer-to-non-existent-id)を参照してください。空白だけの値にトークンはないため、空の値と同じように判断します。プリテンダーが`contents`で宣言した要素やスロットのラッパー要素は、中身が宣言されていないため、それらを参照して得られる名前は分からないものとして、報告しません。

<!-- textlint-disable ja-technical-writing/ja-no-mixed-period -->

❌ 間違ったコード例

```html
<button>
  <span></span>
  <span></span>
  <span></span>
</button>
```

✅ 正しいコード例

```html
<button>
  <span class="visually-hidden">Menu</span>
  <span></span>
  <span></span>
  <span></span>
</button>
```

<!-- textlint-enable ja-technical-writing/ja-no-mixed-period -->
