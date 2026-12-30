---
sidebar_position: 8
title: 'AST'
---

# AST

パーサープラグインと、**AST**のトークンを使うカスタムルールに影響する変更です。DOM層（`MLElement`や、`MLToken`のゲッター`startOffset` / `endOffset`など）は変わっていません。

| 変更                           | v4                                                       | v5                                                                                                                                                                    |
| ------------------------------ | -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 開始位置                       | `startOffset`、`startLine`、`startCol`                   | `offset`、`line`、`col`                                                                                                                                               |
| 終了位置                       | `endOffset`、`endLine`、`endCol`                         | `offset`と`raw`から計算するか、`@markuplint/parser-utils/location`（`getEndLine`、`getEndCol`、`getEndPosition`）を使う                                               |
| 自己閉じ                       | `selfClosingSolidus`                                     | `tagCloseChar`が`/`で始まる                                                                                                                                           |
| 条件                           | `conditionalType`                                        | `blockBehavior?.type`（`MLASTBlockBehavior`）                                                                                                                         |
| パーサーの型                   | `MLMarkupLanguageParser` / `Parse`                       | `MLParser`                                                                                                                                                            |
| `getNamespace`                 | `@markuplint/html-parser`の`(tagName, parentNamespace?)` | `@markuplint/parser-utils`の`(currentNodeName, parentNode)`                                                                                                           |
| 親ノード・対になるノードの参照 | `parentNode` / `pairNode`（オブジェクトの参照）          | `parentNodeUuid` / `pairNodeUuid`（文字列）。`MLASTDocument.nodeList`から検索する                                                                                     |
| 引用符なしの属性値の終端       | `/`も終端になる                                          | 空白と`>`だけが終端になる。`/`は値の一部（[HTML LS: attribute value (unquoted) state](<https://momdo.github.io/html/parsing.html#attribute-value-(unquoted)-state>)） |

`endOfUnquotedValueChars`（parser-utilsの`attrTokenizer()` / `visitAttr()`のオプション）のデフォルト値に、`/`が含まれなくなりました。デフォルト値を使う同梱のパーサー（`html-parser`、`vue-parser`、`ejs-parser`、`astro-parser`、`mdx-parser`、`jsx-parser`、`svelte-parser`）は、引用符なしの属性値の中の`/`を値の一部として扱います。たとえば`<img src=path/to/file.png>`の値は、最初の`/`で途切れなくなりました。`svelte-parser`では、Svelteのコンパイラーと同じく`/>`で値が終わります。`<img src=a/>`の値は`a`です。

`pug-parser`は独自に`endOfUnquotedValueChars: []`を渡しているため、影響を受けません。カスタムパーサーやカスタムルールで`attrTokenizer()` / `visitAttr()`を呼び出し、`/`が値の終端になることを前提にしている場合は、`endOfUnquotedValueChars`を明示的に渡してください。
