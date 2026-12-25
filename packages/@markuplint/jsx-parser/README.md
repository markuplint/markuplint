# @markuplint/jsx-parser

[![npm version](https://badge.fury.io/js/%40markuplint%2Fjsx-parser.svg)](https://www.npmjs.com/package/@markuplint/jsx-parser)

Use **markuplint** with **JSX**.
Possible to use it in [**React**](https://reactjs.org/), [**SolidJS**](https://www.solidjs.com/), [**Remix**](https://remix.run/), [**Qwik**](https://qwik.builder.io/), and more.

## Install

```shell
$ npm install -D @markuplint/jsx-parser

$ yarn add -D @markuplint/jsx-parser
```

## Usage

Add `parser` option to your [configuration](https://markuplint.dev/configuration/#properties/parser).

```json
{
  "parser": {
    ".[jt]sx?$": "@markuplint/jsx-parser"
  }
}
```

## Platforms

The parser runs native code, and the code for your platform is installed with this package: macOS and Windows on x64 and arm64, and Linux on x64 and arm64 with glibc 2.28 or later, or with musl. If it is not found, or your platform is another one, see [the FAQ](https://markuplint.dev/docs/guides/faq#the-jsx-parser-cannot-load-its-native-code).
