---
description: id属性の値が同じツリー内で重複していたら警告します。
---

# `no-duplicate-id`

**id属性**の値が同じツリー内で重複していたら警告します。

<!-- textlint-disable ja-technical-writing/ja-no-mixed-period -->

> HTML要素で指定される場合、**id**属性値は、要素のツリーですべてのIDに共通して一意でなければならず、かつ少なくとも1つの文字を含まなければならない。値は一切のASCII空白文字を含んではならない。

[HTML Living Standard 3.2.6 グローバル属性](https://momdo.github.io/html/dom.html#global-attributes:~:text=HTML%E8%A6%81%E7%B4%A0%E3%81%A7%E6%8C%87%E5%AE%9A%E3%81%95%E3%82%8C%E3%82%8B%E5%A0%B4%E5%90%88%E3%80%81id%E5%B1%9E%E6%80%A7%E5%80%A4%E3%81%AF%E3%80%81%E8%A6%81%E7%B4%A0%E3%81%AE%E3%83%84%E3%83%AA%E3%83%BC%E3%81%A7%E3%81%99%E3%81%B9%E3%81%A6%E3%81%AEID%E3%81%AB%E5%85%B1%E9%80%9A%E3%81%97%E3%81%A6%E4%B8%80%E6%84%8F%E3%81%A7%E3%81%AA%E3%81%91%E3%82%8C%E3%81%B0%E3%81%AA%E3%82%89%E3%81%9A%E3%80%81%E3%81%8B%E3%81%A4%E5%B0%91%E3%81%AA%E3%81%8F%E3%81%A8%E3%82%821%E3%81%A4%E3%81%AE%E6%96%87%E5%AD%97%E3%82%92%E5%90%AB%E3%81%BE%E3%81%AA%E3%81%91%E3%82%8C%E3%81%B0%E3%81%AA%E3%82%89%E3%81%AA%E3%81%84%E3%80%82%E5%80%A4%E3%81%AF%E4%B8%80%E5%88%87%E3%81%AEASCII%E7%A9%BA%E7%99%BD%E6%96%87%E5%AD%97%E3%82%92%E5%90%AB%E3%82%93%E3%81%A7%E3%81%AF%E3%81%AA%E3%82%89%E3%81%AA%E3%81%84%E3%80%82)より引用

ドキュメントは1つのツリーです。`template`要素の内容と宣言的シャドウルート（`shadowrootmode`属性を持ち、親要素に付与される`template`要素）は、それぞれ独立したツリーです。そのため、それぞれの中で同じidを再び使えます。idは、文字参照を解決してから比較します。`a&#x62;`は`ab`です。

次のidは、比較の対象に含めません。

- 宣言的シャドウルートを付与する`template`要素のid。この要素はどのツリーにも属しません。
- 宣言的シャドウルートを付与する可能性がある`template`要素のid。親がファイル内にないかコンポーネントである場合、または`shadowrootmode`が動的な値である場合です。
- 1つの要素に`id`属性が2つある場合の、有効にならないほうのid。HTMLでは前のものが有効で（HTMLパーサーが後のものを破棄します）、JSXでは後のものが有効です。有効にならないほうは`no-duplicate-attr`が検出します。

ReactとVueでは、ディレクティブのない`template`要素の子要素はドキュメントのツリーに属します。これらのフレームワークが、子要素を要素自体に追加するためです。フレームワークがページの別の場所にレンダリングする内容（Alpine.jsの`<template x-teleport>`の内容など）も、ドキュメントのツリーに属します。

条件の別々の分岐（Svelteの`{#if}`と`{:else}`、Vueの`v-if`と`v-else`、JSXとAstroの`a ? … : …`、[テンプレート言語](/docs/guides/beyond-html#branches)の`<% if %>`と`<% else %>`）にある要素は、同時にレンダリングされないため、互いに比較しません。1つのファイルにある2つのコンポーネントの要素も、それぞれが別のツリーであるため比較しません。詳しくは[コンポーネントと条件分岐の扱い](/docs/guides/beyond-html#what-the-rules-read)を参照してください。

プリテンダーが`contents`で宣言した要素とスロットのラッパー要素も、コンポーネントがレンダリングします。これらのidは、コンポーネントが置かれたツリーのidとして扱い、コンポーネントに渡された子要素も含めて、コンポーネントがレンダリングする順に比較します。宣言された要素の`id`が動的な値の場合は対象に含めません。これらの要素はソースコードに書かれていないため、重複したidはコンポーネントの開始タグの位置に報告します。

❌ 間違ったコード例

```html
<html>
  <body>
    <div id="a">
      <p id="a">lorem</p>
    </div>

    <div id="a"></div>
    <img id="a" src="path/to" />
  </body>
</html>
```

✅ 正しいコード例

```html
<html>
  <body>
    <div id="a">
      <p id="b">lorem</p>
    </div>

    <div id="c"></div>
    <img id="d" src="path/to" />
  </body>
</html>
```

```html
<div id="a"></div>
<template>
  <div id="a"></div>
</template>

<div id="b"></div>
<div>
  <template shadowrootmode="open">
    <div id="b"></div>
  </template>
</div>
```

<!-- textlint-enable ja-technical-writing/ja-no-mixed-period -->
