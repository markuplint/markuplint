# @markuplint/markdown-parser

[![npm version](https://badge.fury.io/js/%40markuplint%2Fmarkdown-parser.svg)](https://www.npmjs.com/package/@markuplint/markdown-parser)

Use **markuplint** with **Markdown** files.

It converts Markdown (headings, links, images, lists, tables, etc.) to the corresponding HTML elements, which the rules of markuplint then check. It supports [GFM](https://github.github.com/gfm/) (tables, strikethrough, autolinks) and YAML frontmatter.

## Install

```shell
$ npm install -D @markuplint/markdown-parser

$ yarn add -D @markuplint/markdown-parser
```

## Usage

Add the `parser` option to your [configuration](https://markuplint.dev/configuration/#properties/parser).

```json
{
  "parser": {
    ".md$": "@markuplint/markdown-parser"
  }
}
```

## Supported syntax

| Markdown                      | HTML                           |
| ----------------------------- | ------------------------------ |
| `# Heading`                   | `<h1>` – `<h6>`                |
| `[text](url)` / `[text][ref]` | `<a href="...">`               |
| `![alt](url)` / `![alt][ref]` | `<img src="..." alt="...">`    |
| `- item` / `1. item`          | `<ul>` / `<ol>` with `<li>`    |
| `` `code` ``                  | `<code>`                       |
| Fenced code block             | `<pre><code>`                  |
| `> quote`                     | `<blockquote>`                 |
| GFM table                     | `<table>` with `<th>` / `<td>` |
| `~~text~~`                    | `<del>`                        |
| `---`                         | `<hr>`                         |
| Raw HTML                      | Parsed as HTML                 |

## Not supported yet

- Attributes generated from Markdown syntax (e.g., `href` from `[text](url)`) have the source position of the whole Markdown construct, not of the attribute value ([#5671](https://github.com/markuplint/markuplint/issues/5671)).
