# @markuplint/js-native-wasm32

[![npm version](https://badge.fury.io/js/%40markuplint%2Fjs-native-wasm32.svg)](https://www.npmjs.com/package/@markuplint/js-native-wasm32)

The code of [`@markuplint/js-native`](https://www.npmjs.com/package/@markuplint/js-native) in WebAssembly. It is not installed with that package. It gives the same results as the native code, but it is slower. Code that is nested hundreds of levels deep is a `parse-error` with either of them, and this one reaches its limit earlier, as its stack is that of JavaScript.

Install it on a platform that has no native code, in the version that `@markuplint/js-native` has (`npm ls @markuplint/js-native`), and update it whenever that version changes: the two work only when their versions are the same. On [WebContainer](https://webcontainers.io/) there is no need to: it is downloaded when it is needed.

```shell
$ npm install -D @markuplint/js-native-wasm32@<version>

$ yarn add -D @markuplint/js-native-wasm32@<version>
```
