# @markuplint/php-parser

[![npm version](https://badge.fury.io/js/%40markuplint%2Fphp-parser.svg)](https://www.npmjs.com/package/@markuplint/php-parser)

Use **markuplint** with [**PHP**](https://www.php.net/).

## Install

```shell
$ npm install -D @markuplint/php-parser

$ yarn add -D @markuplint/php-parser
```

## Usage

Add the `parser` option to your [configuration](https://markuplint.dev/configuration/#properties/parser).

```json
{
  "parser": {
    ".php$": "@markuplint/php-parser"
  }
}
```

## Code in a tag

A block inside an attribute value, quoted or not, makes the value dynamic. A block in the place of an attribute stands for attributes that can't be determined from the template, like a spread attribute in JSX (`{...props}`), so the rules assume that the element may have any attribute. Comments in the template language and the tags of conditions and loops are not treated as attributes. An attribute inside a [branch of a condition](https://markuplint.dev/docs/guides/beyond-html#branches) is treated as one that the element might not have.

<!-- prettier-ignore-start -->
```html
<div attr="<?php echo value; ?>"></div>
<div attr=<?php echo value; ?>></div>
<div <?= $attrs ?> class="a"></div>
```
<!-- prettier-ignore-end -->
