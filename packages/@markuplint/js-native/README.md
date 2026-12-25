# @markuplint/js-native

[![npm version](https://badge.fury.io/js/%40markuplint%2Fjs-native.svg)](https://www.npmjs.com/package/@markuplint/js-native)

The parts of [markuplint](https://markuplint.dev/) for JavaScript that are written in Rust. [`@markuplint/jsx-parser`](https://www.npmjs.com/package/@markuplint/jsx-parser) uses it, so there is no need to install it.

The native code is in one package for each platform, and only the one for your platform is installed: macOS and Windows on x64 and arm64, and Linux on x64 and arm64 with glibc 2.28 or later, or with musl. On any other platform, install [`@markuplint/js-native-wasm32`](https://www.npmjs.com/package/@markuplint/js-native-wasm32) too, in the same version.
