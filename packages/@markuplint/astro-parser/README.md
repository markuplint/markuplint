# @markuplint/astro-parser

[![npm version](https://badge.fury.io/js/%40markuplint%2Fastro-parser.svg)](https://www.npmjs.com/package/@markuplint/astro-parser)

Use **markuplint** with [**Astro**](https://astro.build/).

## Install

```shell
$ npm install -D @markuplint/astro-parser

$ yarn add -D @markuplint/astro-parser
```

## Usage

Add the `parser` option to your [configuration](https://markuplint.dev/configuration/#properties/parser).

```json
{
  "parser": {
    ".astro$": "@markuplint/astro-parser"
  }
}
```

## Text of the page

The text of a file is read as Astro 7 compiles it by default ([`compressHTML: 'jsx'`](https://docs.astro.build/en/reference/configuration-reference/#compresshtml)), by the rules of markuplint and by [`@markuplint/textlint-plugin-markup`](https://www.npmjs.com/package/@markuplint/textlint-plugin-markup). An Astro before 7, or a project whose `compressHTML` is not `'jsx'`, keeps white space that markuplint does not read there: a line break between a text and a tag is a space in such a page, and none to markuplint.
