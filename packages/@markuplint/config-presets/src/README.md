# @markuplint/config-presets

[![npm version](https://badge.fury.io/js/%40markuplint%2Fconfig-presets.svg)](https://www.npmjs.com/package/@markuplint/config-presets)

## Usage

Specify a preset in the `extends` property of the configuration:

```json
{
  "extends": ["markuplint:recommended"]
}
```

You can also combine the presets that you need.

```json
{
  "extends": ["markuplint:html-standard", "markuplint:a11y"]
}
```

## Ruleset mapping

{{{ presets }}}

## Install

The [`markuplint`](https://www.npmjs.com/package/markuplint) package includes this package.

<details>
<summary>To install it on its own:</summary>

```shell
$ npm install @markuplint/config-presets

$ yarn add @markuplint/config-presets
```

</details>
