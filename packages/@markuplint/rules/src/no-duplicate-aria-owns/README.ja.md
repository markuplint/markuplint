---
description: 同じ要素を複数の要素のaria-owns属性から参照することを禁止します。
---

# `no-duplicate-aria-owns`

同じ要素を複数の要素のaria-owns属性から参照することを禁止します。

> Authors MUST ensure that an element's ID is not specified in more than one other element's aria-owns attribute at any time. In other words, an element can have only one explicit owner.

[WAI-ARIA aria-owns property](https://w3c.github.io/aria/#aria-owns)より引用

文書順で最初にIDを挙げたaria-owns属性より後の、同じIDを挙げるaria-owns属性をすべて警告します。最初のaria-owns属性は、マークアップから分かるものの中で最初のものです。マークアップから分からないaria-owns属性は、その要素を所有者にするかどうかが分からないため、最初のものに数えません。IDはaria-owns属性と同じツリーの中で探します。`template`要素の内容と宣言的シャドウルートは、それぞれ別のツリーです。どの要素も持たないIDは[`no-refer-to-non-existent-id`](/docs/rules/no-refer-to-non-existent-id)が、自分自身のIDを挙げる要素は[`no-circular-aria-owns`](/docs/rules/no-circular-aria-owns)が警告します。テンプレート構文のブロックがある文書は判定しません。マークアップから分からないaria-owns属性(描画されるまで値が分からないもの、`as`属性だけを書いたフレームワークのコンポーネントが自分で受け取る可能性があるもの、後に書いたスプレッド属性で上書きされる可能性があるもの)も判定しません。マークアップから`id`属性が分からない要素を参照するIDも判定しません。先のaria-owns属性は、コンポーネントが描画する要素([`pretenders`](/docs/guides/beyond-html#pretenders)が`contents`やスロットのラッパーとして宣言した要素)のものでもかまいません。その要素はコンポーネントのツリーにあります。

<!-- textlint-disable ja-technical-writing/ja-no-mixed-period -->

❌ 間違ったコード例

```html
<div role="listbox" aria-owns="option1"></div>
<div role="listbox" aria-owns="option1"></div>
<div id="option1" role="option">Apple</div>
```

✅ 正しいコード例

```html
<div role="listbox" aria-owns="option1"></div>
<div role="listbox" aria-owns="option2"></div>
<div id="option1" role="option">Apple</div>
<div id="option2" role="option">Orange</div>
```

<!-- textlint-enable ja-technical-writing/ja-no-mixed-period -->
