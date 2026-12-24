# @markuplint/liquid-parser

[![npm version](https://badge.fury.io/js/%40markuplint%2Fliquid-parser.svg)](https://www.npmjs.com/package/@markuplint/liquid-parser)

Use **markuplint** with [**Liquid**](https://liquidjs.com/).

## Install

```shell
$ npm install -D @markuplint/liquid-parser

$ yarn add -D @markuplint/liquid-parser
```

## Usage

Add `parser` option to your [configuration](https://markuplint.dev/configuration/#properties/parser).

```json
{
  "parser": {
    ".liquid$": "@markuplint/liquid-parser"
  }
}
```

## Code in a tag

A block in the value of an attribute, quoted or not, makes the value dynamic. A block in the place of an attribute stands for attributes that the template does not show, as a spread attribute does (`{...props}` of JSX): the rules take the element as one that may have any attribute. Neither a comment of the template language nor a tag of a condition or a loop is an attribute. An attribute in a [branch of a condition](https://markuplint.dev/docs/guides/beyond-html#branches) is one that the element may not have.

<!-- prettier-ignore-start -->
```html
<div attr="{{ value }}"></div>
<div attr={{ value }}></div>
<div {{ attrs }} class="a"></div>
```
<!-- prettier-ignore-end -->
