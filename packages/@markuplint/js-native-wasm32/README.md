# @markuplint/js-native-wasm32

[![npm version](https://badge.fury.io/js/%40markuplint%2Fjs-native-wasm32.svg)](https://www.npmjs.com/package/@markuplint/js-native-wasm32)

The WebAssembly build of [`@markuplint/js-native`](https://www.npmjs.com/package/@markuplint/js-native). It is not installed with that package. It returns the same results as the native code, but it is slower. Both report code nested hundreds of levels deep as a `parse-error`. This build reaches the limit earlier because it runs on the JavaScript stack.

Install it on a platform that has no native code. It works only when its version is the same as that of `@markuplint/js-native`, so check that version with `npm ls @markuplint/js-native` and update both together. On [WebContainer](https://webcontainers.io/) you don't need to install it: it is downloaded when needed.

```shell
$ npm install -D @markuplint/js-native-wasm32@<version>

$ yarn add -D @markuplint/js-native-wasm32@<version>
```
