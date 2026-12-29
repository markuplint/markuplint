# @markuplint/js-native

[![npm version](https://badge.fury.io/js/%40markuplint%2Fjs-native.svg)](https://www.npmjs.com/package/@markuplint/js-native)

The parts of [markuplint](https://markuplint.dev/) that handle JavaScript, written in Rust. [`@markuplint/jsx-parser`](https://www.npmjs.com/package/@markuplint/jsx-parser), [`@markuplint/tagged-template-literal-parser`](https://www.npmjs.com/package/@markuplint/tagged-template-literal-parser) and [`@markuplint/pretenders`](https://www.npmjs.com/package/@markuplint/pretenders) depend on it, so you don't need to install it yourself.

Each platform has its own package of native code, and only the one for your platform is installed. The supported platforms are macOS and Windows on x64 and arm64, and Linux on x64 and arm64 with glibc 2.28 or later, or with musl. On any other platform, also install the same version of [`@markuplint/js-native-wasm32`](https://www.npmjs.com/package/@markuplint/js-native-wasm32).
