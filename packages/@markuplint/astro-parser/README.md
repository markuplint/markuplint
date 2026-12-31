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

## Not supported yet

- An element with `is:raw` that has an element of the same name in it (`<div is:raw><div>a</div></div>`) is a parse error, and the file is not checked ([#5673](https://github.com/markuplint/markuplint/issues/5673)). Astro itself ends the element at the first `</div>` and drops the other one, so the page doesn't have the markup as it is written. Use another element name, or `set:html`.
