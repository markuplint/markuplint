# @markuplint/erb-parser

[![npm version](https://badge.fury.io/js/%40markuplint%2Ferb-parser.svg)](https://www.npmjs.com/package/@markuplint/erb-parser)

Use **markuplint** with [**ERB**](https://docs.ruby-lang.org/en/master/ERB.html).

## Install

```shell
$ npm install -D @markuplint/erb-parser

$ yarn add -D @markuplint/erb-parser
```

## Usage

Add the `parser` option to your [configuration](https://markuplint.dev/configuration/#properties/parser).

```json
{
  "parser": {
    ".erb$": "@markuplint/erb-parser"
  }
}
```

## Code in a tag

A block inside an attribute value, quoted or not, makes the value dynamic. A block in the place of an attribute stands for attributes that can't be determined from the template, like a spread attribute in JSX (`{...props}`), so the rules assume that the element may have any attribute. Comments in the template language and the tags of conditions and loops are not treated as attributes. An attribute inside a [branch of a condition](https://markuplint.dev/docs/guides/beyond-html#branches) is treated as one that the element might not have.

<!-- prettier-ignore-start -->
```html
<div attr="<%= value %>"></div>
<div attr=<%= value %>></div>
<div <%= attrs %> class="a"></div>
```
<!-- prettier-ignore-end -->

## Not supported yet

- A line of Ruby code that starts with `%`, which ERB reads when `trim_mode` has `%`, is read as text ([#5674](https://github.com/markuplint/markuplint/issues/5674)). Write `<% … %>` instead.
