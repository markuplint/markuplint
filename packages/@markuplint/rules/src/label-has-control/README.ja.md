---
description: label要素にコントロールがない場合に警告します。
---

# `label-has-control`

`label`要素にコントロールがない場合に警告します。このルールは、コントロールに関連付けられておらず、本来の目的を果たしていないラベルを見つけるために使います。

:::note

2つ目以降の余分なコントロールは、このルールではなく[`label-no-multiple-controls`](/docs/rules/label-no-multiple-controls)が検査します。`for`が外部のラベル付け可能要素を参照している場合も、同ルールが検査します。

条件分岐ブロックのいずれかの分岐がレンダリングする要素は、直接の子と同じく`label`の子孫とみなします。ラベル付け可能なコントロールに限りません。ブロック自体は要素ではありません。式やスロット、`v-html`のような属性が`label`の中に要素をレンダリングする可能性があり、それをソースコードから判別できない場合は、何も報告しません。詳しくは[コンポーネントと条件分岐の扱い](/docs/guides/beyond-html#what-the-rules-read)を参照してください。

:::

<!-- textlint-disable ja-technical-writing/ja-no-mixed-period -->

❌ 間違ったコード例

```html
<label>foo</label><input type="text" />

<h1><label>New</label> Release Note</h1>
```

✅ 正しいコード例

```html
<label for="bar">foo</label><input type="text" id="bar" />

<label>foo<input type="text" /></label>

<h1><span>New</span> Release Note</h1>
```

<!-- textlint-enable ja-technical-writing/ja-no-mixed-period -->
