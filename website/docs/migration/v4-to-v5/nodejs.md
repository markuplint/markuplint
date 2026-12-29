---
sidebar_position: 1
title: 'Node.js'
---

# Node.js

v5 requires **Node.js v24.0.0 or later**. Every published package sets `"engines": { "node": ">=24" }`.

v4 documented **v18.18.0 or later**. v4 packages did not set an `engines` field.

```bash
node -v
# Must be v24.0.0 or later
```

```bash
nvm install 24
nvm use 24
```

```yaml
# v4 CI
node-version: [18, 20]

# v5 CI
node-version: [24]
```

## Platforms

From v5.12, `@markuplint/jsx-parser` and `@markuplint/tagged-template-literal-parser` run native code, so they work on fewer platforms than Node.js does. The [support policy](/community/support-policy#platforms) lists them. For what to do on another platform, or when the native code is not found, see [the FAQ](/docs/guides/faq#the-jsx-parser-cannot-load-its-native-code).

## Polyfills

Markuplint no longer uses these packages internally. Add them to your own dependencies only if your app imported them through Markuplint:

- `uuid` → `crypto.randomUUID()`
- `@ungap/structured-clone` → `structuredClone()`

## TypeScript target

Markuplint's shared TypeScript config uses `"target": "ES2022"`. Custom rules and parsers compiled with that config need a runtime that supports ES2022.
