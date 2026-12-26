---
id: no-stray-head-or-body-tag
description: headが暗黙的に閉じられたあとに残ったhead終了タグや、重複したbody開始タグを禁止します。
---

# `no-stray-head-or-body-tag`

[HTML Living Standard](https://momdo.github.io/html/parsing.html#parsing-main-inhead)が`<head>`内に許可していないコンテンツ（例: `<math>`）があると、`head`は暗黙的に閉じられ、そのトークンは`<body>`の中で再処理されます。これ自体はパースエラーではありませんが、その後に`</head>`タグや2つ目の`<body>`開始タグがあると、パースエラーになります。

- [§13.2.6.4.7 ("in body"挿入モード、"Any other end tag")](https://momdo.github.io/html/parsing.html#parsing-main-inbody)により、現在開いている要素と一致しない終了タグはパースエラーです。
- 同じ節の"A start tag whose tag name is 'body'"により、2つ目の`<body>`開始タグもパースエラーです。

2つの`<body>`のどちらがレンダリングされるかをソースコードから判別できない場合、2つ目の`<body>`は報告しません。1つ目が別の[分岐](/docs/guides/beyond-html#branches)にある場合と、同じ親の中で2つ目より前にテンプレート言語のブロックがある場合が該当します。コメントと、条件や繰り返しのタグは、このブロックに含めません。パーサーが無視するほかの開始タグは、[`no-stray-start-tag-or-doctype`](/docs/rules/no-stray-start-tag-or-doctype)が報告します。

❌ 間違ったコード例

```html
<head>
  <title>math in head</title>
  <math><mi>x</mi></math>
</head>
<body></body>
```

✅ 正しいコード例

```html
<head>
  <title>ordinary head content</title>
</head>
<body>
  <math><mi>x</mi></math>
</body>
```
