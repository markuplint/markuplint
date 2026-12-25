# React project

This page explains how to set up Markuplint for a React (JSX/TSX) project.

## What you need

Install Markuplint with the JSX parser and React spec:

```shell npm2yarn
npm install -D markuplint @markuplint/jsx-parser @markuplint/react-spec
```

## Configuration

```json class=config title=".markuplintrc"
{
  "extends": ["markuplint:recommended-react"],
  "parser": {
    "\\.[jt]sx$": "@markuplint/jsx-parser"
  },
  "specs": {
    "\\.[jt]sx$": "@markuplint/react-spec"
  }
}
```

This configuration:

- Applies the `recommended-react` preset, which includes all base presets and React-specific rules such as `no-hard-code-id`
- Parses `.jsx` and `.tsx` files with the JSX parser
- Recognizes React-specific attributes (`key`, `className`, `htmlFor`, etc.) via the React spec

## Elements that React moves to the `<head>`

React moves [`<title>`](https://react.dev/reference/react-dom/components/title), [`<meta>`](https://react.dev/reference/react-dom/components/meta), [`<link>`](https://react.dev/reference/react-dom/components/link), and [`<style>`](https://react.dev/reference/react-dom/components/style) to the document's `<head>` wherever they are written. The conditions are in each reference (for example, `precedence` and `href` for `<style>`). The React spec therefore doesn't check these elements against the content model of their parent element. It also defines the attributes that tell React to move them.

If your version of React outputs every element where it is written, specify the spec for it. The references above say whether your version moves each element. This spec has neither the exception nor the attributes. It is named after the last major version of React that doesn't move the elements:

```json class=config title=".markuplintrc"
{
  "specs": {
    "\\.[jt]sx$": "@markuplint/react-spec/react-18"
  }
}
```

## With Pretenders

Scanning needs `@markuplint/pretenders`, which `markuplint` does not install:

```shell npm2yarn
npm install -D @markuplint/pretenders
```

To validate your custom components as native HTML elements, add the [pretenders](/docs/guides/beyond-html#pretenders) configuration. We recommend **automatic scanning**. Markuplint then detects from your source files which element each component renders, so you don't have to maintain the list by hand:

```json class=config title=".markuplintrc"
{
  "extends": ["markuplint:recommended-react"],
  "parser": {
    "\\.[jt]sx$": "@markuplint/jsx-parser"
  },
  "specs": {
    "\\.[jt]sx$": "@markuplint/react-spec"
  },
  "pretenders": {
    "scan": [
      {
        "files": "./src/components/**/*.tsx"
      }
    ]
  }
}
```

:::tip
`scan` was introduced in v5. Specify the directory of your components, and you no longer have to list every component by hand.
:::
