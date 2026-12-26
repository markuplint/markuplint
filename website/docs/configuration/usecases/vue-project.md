# Vue project

This page explains how to set up Markuplint for a Vue project.

## What you need

Install Markuplint with the Vue parser and Vue spec:

```shell npm2yarn
npm install -D markuplint @markuplint/vue-parser @markuplint/vue-spec
```

## Configuration

```json class=config title=".markuplintrc"
{
  "extends": ["markuplint:recommended-vue"],
  "parser": {
    "\\.vue$": "@markuplint/vue-parser"
  },
  "specs": {
    "\\.vue$": "@markuplint/vue-spec"
  }
}
```

This configuration:

- Applies the `recommended-vue` preset, which includes all base presets and Vue-specific rules such as `no-hard-code-id`
- Parses `.vue` files with the Vue parser
- Recognizes Vue-specific attributes and directives (`v-if`, `v-for`, `:key`, `@click`, etc.) via the Vue spec

## With Pretenders

Scanning needs `@markuplint/pretenders`, which `markuplint` does not install:

```shell npm2yarn
npm install -D @markuplint/pretenders
```

To validate your custom components as native HTML elements, add the [pretenders](/docs/guides/beyond-html#pretenders) configuration. We recommend **automatic scanning**. Markuplint then detects from your source files which element each component renders, so you don't have to maintain the list by hand:

```json class=config title=".markuplintrc"
{
  "extends": ["markuplint:recommended-vue"],
  "parser": {
    "\\.vue$": "@markuplint/vue-parser"
  },
  "specs": {
    "\\.vue$": "@markuplint/vue-spec"
  },
  "pretenders": {
    "scan": [
      {
        "files": "./src/components/**/*.vue"
      }
    ]
  }
}
```

:::tip
`scan` was introduced in v5. Specify the directory of your components, and you no longer have to list every component by hand.
:::
