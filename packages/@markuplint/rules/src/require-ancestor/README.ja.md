---
id: require-ancestor
description: 要素に必須の祖先要素が存在しない場合に警告します。
---

# `require-ancestor`

[HTML Living Standard](https://html.spec.whatwg.org/)に基づき、コンテンツモデルで指定された必須の祖先要素（`descendantOf`）が要素にない場合に警告します。必須の祖先要素の定義は[`@markuplint/html-spec`](https://github.com/markuplint/markuplint/tree/main/packages/%40markuplint/html-spec/src)にあります。

祖先は、その要素が属するツリーの中で検索します。`template`要素は次のように扱います。

- `template`要素の内容は独立したドキュメントフラグメントで、どこに挿入されるかをソースコードから判別できません。検索は内容の最上位で終了します。そこまでに該当する祖先がない要素は、`template`要素の外に該当する祖先があるかどうかに関係なく報告しません。
- 宣言的シャドウルート（`<template shadowrootmode>`）の内容も独立したツリーですが、その外にある祖先は該当しないため、報告します。
- テンプレートエンジンやフレームワークが要素として出力しない`template`要素（Alpine.jsの`x-if`のように、内容をレンダリングするディレクティブを持つもの、Vueの`<template v-if>`・`v-else-if`・`v-else`・`v-for`・`v-slot`）は、HTMLの`template`要素ではないため、その外側まで検索します。
- フレームワークが別の場所にレンダリングする`template`要素（Alpine.jsの`x-teleport`を持つものなど）の内容は、レンダリング先で必須の祖先の中に入る可能性があります。検索が内容の最上位で終了した要素は報告しません。
- ReactとVueでは、それ以外の`template`要素（ディレクティブのないもの、Vueの`v-show`を持つもの）は、子要素がドキュメントに属する通常の要素です。ほかの要素と同じように、その外側まで検索します。

対応する[プリテンダー](/docs/guides/beyond-html#pretenders)がないコンポーネントは、何をレンダリングするかをファイルから判別できず、必須の祖先をレンダリングする可能性があります。そのため、ツリーの最上位までの祖先にそのようなコンポーネントがある要素は報告しません。フレームワークの組み込みコンポーネント（Vueの`Transition`、`component`）も該当します。フラグメント、要素として出力されない`template`要素、`slot`のように、子要素をその場にレンダリングするものは該当しません。対応するプリテンダーがあるコンポーネントは、プリテンダーが指定する要素として扱います。ウェブコンポーネントは、書かれたとおりの要素として扱います。

ファイル内に親ノードがない要素は報告しません。パーシャルやコンポーネントの最上位にある要素が該当します。そのファイルがどこに挿入されるかを、ソースコードから判別できないためです。JSXのフラグメント、テンプレート言語のブロック、要素として出力されない`template`要素は親ノードではありません。そのため、ファイルの最上位にあるこれらの中の要素も報告しません。この要件は、親ノードがある要素に適用されます。

> 親ノードとともにarea要素は、map要素の祖先を持たなければならない。

[HTML Living Standard: area要素](https://momdo.github.io/html/image-maps.html#the-area-element)より引用

❌ 間違ったコード例

```html
<div>
  <area href="/path" alt="Link" />
</div>
```

✅ 正しいコード例

```html
<map name="example">
  <area href="/path" alt="Link" />
</map>
```
