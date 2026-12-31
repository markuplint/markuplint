# @markuplint/mdx-parser

[![npm version](https://badge.fury.io/js/%40markuplint%2Fmdx-parser.svg)](https://www.npmjs.com/package/@markuplint/mdx-parser)

Use **markuplint** with [**MDX**](https://mdxjs.com/) files.

It parses JSX elements, expressions, and imports/exports along with the Markdown content. Markdown is converted to the corresponding HTML elements, which the rules of markuplint then check. It supports [GFM](https://github.github.com/gfm/) (tables, strikethrough, autolinks) and YAML frontmatter.

## Install

```shell
$ npm install -D @markuplint/mdx-parser

$ yarn add -D @markuplint/mdx-parser
```

## Usage

Add the `parser` and `specs` options to your [configuration](https://markuplint.dev/configuration/#properties/parser).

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

If your version of React renders every element where it is written, see [`@markuplint/react-spec`](https://www.npmjs.com/package/@markuplint/react-spec) for the spec to specify instead.

## Supported versions

MDX v2 and v3. The syntax of MDX v1 is [not supported yet](https://markuplint.dev/community/support-policy#bugs-and-unsupported).

## Features

- JSX elements: both self-closing (`<Badge />`) and container (`<Card>...</Card>`) components
- IDL attribute conversion: with `@markuplint/react-spec`, React-style attributes (e.g., `className`, `htmlFor`) are converted to the corresponding HTML attributes
- Expressions: `{variable}` and `{condition ? a : b}` are treated as dynamic values
- ESM imports/exports: `import` and `export` statements are recognized as blocks
- Markdown inside JSX: Markdown in a JSX container is parsed recursively

## Not supported yet

- Attributes generated from Markdown syntax (e.g., `href` from `[text](url)`) have the source position of the whole Markdown construct, not of the attribute value ([#5671](https://github.com/markuplint/markuplint/issues/5671)).
