---
description: 複数の要素のaria-owns属性から同じ要素を参照することを禁止します。
---

# `no-duplicate-aria-owns`

複数の要素の`aria-owns`属性から同じ要素を参照することを禁止します。

> Authors MUST ensure that an element's ID is not specified in more than one other element's aria-owns attribute at any time. In other words, an element can have only one explicit owner.

[WAI-ARIA aria-owns property](https://w3c.github.io/aria/#aria-owns)より引用

複数の`aria-owns`属性に同じIDが指定されている場合、文書順で2つ目以降をすべて警告します。IDは、`aria-owns`属性を持つ要素と同じツリーの中で検索します。`template`要素の内容と宣言的シャドウルートは、それぞれ独立したツリーです。

コンポーネントがレンダリングする要素（[プリテンダー](/docs/guides/beyond-html#pretenders)が`contents`で宣言した要素と、スロットのラッパー要素）の`aria-owns`属性が、1つ目になることもあります。これらの要素は、コンポーネントと同じツリーに属します。

ソースコードから値を判別できない`aria-owns`属性は警告せず、1つ目としても扱いません。次の場合が該当します。

- 値がレンダリング時まで確定しない
- 後ろにあるスプレッド属性が上書きする可能性がある
- `as`属性があり、対応するプリテンダーがないフレームワークのコンポーネントで、propsとして自身で使用する可能性がある

ソースコードから`id`属性の値を判別できない要素を参照するIDは検査しません。テンプレート言語のブロックを含む文書は、全体を検査しません。

どの要素も持たないIDは[`no-refer-to-non-existent-id`](/docs/rules/no-refer-to-non-existent-id)が、自分自身のIDを指定した要素は[`no-circular-aria-owns`](/docs/rules/no-circular-aria-owns)が警告します。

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
