# @markuplint/erb-parser

[![npm version](https://badge.fury.io/js/%40markuplint%2Ferb-parser.svg)](https://www.npmjs.com/package/@markuplint/erb-parser)

Use **markuplint** with [**ERB**](https://docs.ruby-lang.org/en/master/ERB.html).

## Install

```shell
$ npm install -D @markuplint/erb-parser

$ yarn add -D @markuplint/erb-parser
```

## Usage

Add `parser` option to your [configuration](https://markuplint.dev/configuration/#properties/parser).

```json
{
  "parser": {
    ".erb$": "@markuplint/erb-parser"
  }
}
```

## Code in a tag

A block in the value of an attribute, quoted or not, makes the value dynamic. A block in the place of an attribute stands for attributes that the template does not show, as a spread attribute does (`{...props}` of JSX): the rules take the element as one that may have any attribute. Neither a comment of the template language nor a tag of a condition or a loop is an attribute. An attribute in a [branch of a condition](https://markuplint.dev/docs/guides/beyond-html#branches) is one that the element may not have.

<!-- prettier-ignore-start -->
```html
<div attr="<%= value %>"></div>
<div attr=<%= value %>></div>
<div <%= attrs %> class="a"></div>
```
<!-- prettier-ignore-end -->
