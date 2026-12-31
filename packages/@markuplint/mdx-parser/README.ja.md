# @markuplint/mdx-parser

[![npm version](https://badge.fury.io/js/%40markuplint%2Fmdx-parser.svg)](https://www.npmjs.com/package/@markuplint/mdx-parser)

[MDX](https://mdxjs.com/)ファイルでMarkuplintを使うためのパーサーです。

JSX要素、式、import/exportを、Markdownの内容とともに解析します。Markdownは対応するHTML要素に変換し、変換した要素をMarkuplintのルールで検査します。[GFM](https://github.github.com/gfm/)（テーブル、取り消し線、オートリンク）とYAMLフロントマターに対応しています。

## インストール

```shell
$ npm install -D @markuplint/mdx-parser

$ yarn add -D @markuplint/mdx-parser
```

## 使い方

[設定ファイル](https://markuplint.dev/configuration/#properties/parser)に`parser`と`specs`オプションを追加してください。

```json
{
  "parser": {
    ".mdx$": "@markuplint/mdx-parser"
  },
  "specs": {
    ".mdx$": "@markuplint/react-spec"
  }
}
```

使っているバージョンのReactが、要素を書いた位置にそのまま出力する場合は、代わりに指定するスペックを[`@markuplint/react-spec`](https://www.npmjs.com/package/@markuplint/react-spec)で確認してください。

## 対応バージョン

MDX v2とv3です。MDX v1の構文は[未対応](https://markuplint.dev/community/support-policy#bugs-and-unsupported)です。

## 機能

- JSX要素: 自己閉じ（`<Badge />`）とコンテナ（`<Card>...</Card>`）の両方のコンポーネントに対応
- IDL属性の変換: `@markuplint/react-spec`と組み合わせると、Reactの書き方の属性（`className`、`htmlFor`など）を対応するHTML属性に変換
- 式: `{variable}`や`{condition ? a : b}`を動的な値として扱う
- ESMのimport/export: `import`文と`export`文をブロックとして認識
- JSX内のMarkdown: JSXコンテナの中のMarkdownを再帰的に解析

## 未対応

- Markdown構文から生成した属性（`[テキスト](url)`の`href`など）は、属性値の位置ではなく、Markdown構文全体の位置で報告（[#5671](https://github.com/markuplint/markuplint/issues/5671)）
