# @markuplint/jsx-parser

[![npm version](https://badge.fury.io/js/%40markuplint%2Fjsx-parser.svg)](https://www.npmjs.com/package/@markuplint/jsx-parser)

Use **markuplint** with **JSX**.
It works with [**React**](https://reactjs.org/), [**SolidJS**](https://www.solidjs.com/), [**Remix**](https://remix.run/), [**Qwik**](https://qwik.builder.io/), and more.

The syntax of JSX is supported for all of them. The names of attributes and events, and anything else that differs from React, are not supported yet ([#5681](https://github.com/markuplint/markuplint/issues/5681)).

## Install

```shell
$ npm install -D @markuplint/jsx-parser

$ yarn add -D @markuplint/jsx-parser
```

## Usage

Add the `parser` option to your [configuration](https://markuplint.dev/configuration/#properties/parser).

```json
{
  "parser": {
    ".[jt]sx?$": "@markuplint/jsx-parser"
  }
}
```

## Platforms

The parser runs native code. The code for your platform is installed with this package on macOS and Windows (x64 and arm64) and on Linux (x64 and arm64, with glibc 2.28 or later, or with musl). If it is not found, or if you are on another platform, see [the FAQ](https://markuplint.dev/docs/guides/faq#the-jsx-parser-cannot-load-its-native-code).
