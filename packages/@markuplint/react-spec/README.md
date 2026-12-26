# @markuplint/react-spec

[![npm version](https://badge.fury.io/js/%40markuplint%2Freact-spec.svg)](https://www.npmjs.com/package/@markuplint/react-spec)

Use **markuplint** with [**React**](https://reactjs.org/).
It adds the React-specific elements and attributes to the schema.

## Install

```shell
$ npm install -D @markuplint/react-spec

$ yarn add -D @markuplint/react-spec
```

## Usage

Add the `specs` option to your [configuration](https://markuplint.dev/configuration/#properties/specs).

```json
{
  "specs": {
    ".[jt]sx?$": "@markuplint/react-spec"
  }
}
```

React moves `<title>`, `<meta>`, `<link>` and `<style>` to the `<head>` wherever they are written, under the conditions described in the React reference. This spec therefore doesn't check them against the content model of the element that contains them. It also defines the attributes that opt in to this behavior: `precedence` and `href` on `<style>`, and `precedence` on `<link>`.

If your version of React renders every element where it is written, specify `@markuplint/react-spec/react-18` instead. It has neither the exemption nor the attributes. The reference page of each element on react.dev says whether your version moves it. The spec is named after the last major version of React that does not move them.

```json
{
  "specs": {
    ".[jt]sx?$": "@markuplint/react-spec/react-18"
  }
}
```
