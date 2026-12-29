---
sidebar_position: 5
title: 'フレームワークパーサー'
---

# フレームワークパーサー

htmxとAlpine.jsのパッケージ構成が変わりました。ほかのパーサーのパッケージはそのまま残っています。このページでは、v4の設定に書かれたパッケージ名のうち、v5で解決できなくなるものだけを説明します。

## htmx

`@markuplint/htmx-parser`は削除されました。`@markuplint/htmx-spec`を使ってください。`parser`の指定は不要です。

```json
{
  "specs": { "\\.[jt]sx?$": "@markuplint/htmx-spec" }
}
```

## Alpine.js

`<template x-for>`のために、`@markuplint/alpine-parser`は引き続き必要です。スペックは`@markuplint/alpine-parser/spec`から`@markuplint/alpine-spec`に変えてください。

```json
{
  "parser": { "\\.html$": "@markuplint/alpine-parser" },
  "specs": { "\\.html$": "@markuplint/alpine-spec" }
}
```

## スペックの作者向け {#spec-authors}

`ExtendedSpec.directivePatterns`を使うと、パーサーなしでディレクティブの属性名をHTMLの属性名に対応付けられます。`@markuplint/htmx-spec`で使っています。

Alpine.jsの`x-if`のように`<template>`の内容をレンダリングするディレクティブには、`rendersTemplateContent: true`を指定してください。`x-teleport`のように、ページの別の場所にレンダリングするディレクティブには、`rendersTemplateContentElsewhere: true`を指定してください。その内容は文書の一部として扱われますが、書かれた位置の要素の中にはないものとして扱われます。それ以外のディレクティブを持つ`<template>`の内容は、HTMLと同じく文書の一部として扱われません。

`useIDLAttributeNames`は`acceptedAttrNames`に改名されました（値の例：`'idl'`）。`@markuplint/react-spec`と`@markuplint/svelte-spec`は新しい名前を使っています。
