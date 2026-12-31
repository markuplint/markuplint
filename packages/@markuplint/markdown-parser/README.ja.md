# @markuplint/markdown-parser

[![npm version](https://badge.fury.io/js/%40markuplint%2Fmarkdown-parser.svg)](https://www.npmjs.com/package/@markuplint/markdown-parser)

MarkdownファイルでMarkuplintを使うためのパーサーです。

Markdown（見出し、リンク、画像、リスト、テーブルなど）を対応するHTML要素に変換し、変換した要素をMarkuplintのルールで検査します。[GFM](https://github.github.com/gfm/)（テーブル、取り消し線、オートリンク）とYAMLフロントマターに対応しています。

## インストール

```shell
$ npm install -D @markuplint/markdown-parser

$ yarn add -D @markuplint/markdown-parser
```

## 使い方

[設定ファイル](https://markuplint.dev/configuration/#properties/parser)に`parser`オプションを追加してください。

```json
{
  "parser": {
    ".md$": "@markuplint/markdown-parser"
  }
}
```

## 対応構文

| Markdown                              | HTML                        |
| ------------------------------------- | --------------------------- |
| `# 見出し`                            | `<h1>` – `<h6>`             |
| `[テキスト](url)` / `[テキスト][ref]` | `<a href="...">`            |
| `![alt](url)` / `![alt][ref]`         | `<img src="..." alt="...">` |
| `- アイテム` / `1. アイテム`          | `<ul>` / `<ol>`と`<li>`     |
| `` `コード` ``                        | `<code>`                    |
| フェンスコードブロック                | `<pre><code>`               |
| `> 引用`                              | `<blockquote>`              |
| GFMテーブル                           | `<table>`と`<th>` / `<td>`  |
| `~~テキスト~~`                        | `<del>`                     |
| `---`                                 | `<hr>`                      |
| 生HTML                                | HTMLとして解析              |

## 未対応

- Markdown構文から生成した属性（`[テキスト](url)`の`href`など）は、属性値の位置ではなく、Markdown構文全体の位置で報告（[#5671](https://github.com/markuplint/markuplint/issues/5671)）
