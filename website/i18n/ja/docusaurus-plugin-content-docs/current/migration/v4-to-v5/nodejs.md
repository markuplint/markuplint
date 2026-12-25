---
sidebar_position: 1
title: 'Node.js'
---

# Node.js

v5 は **Node.js v24.0.0 以降** が必要です。公開パッケージはすべて `"engines": { "node": ">=24" }` です。

v4 の文書は **v18.18.0 以降**です。v4 のパッケージに `engines` フィールドはありませんでした。

```bash
node -v
# v24.0.0 以降であること
```

## 対応環境

v5.12 から、`@markuplint/jsx-parser` はネイティブコードで動くため、Node.js より動く環境が少なくなります。対応する環境は[サポートポリシー](/community/support-policy#platforms)にあります。それ以外の環境や、コードが見つからないときの対処は[FAQ](/docs/guides/faq#the-jsx-parser-cannot-load-its-native-code)を参照してください。

## ポリフィル

内部置換です（Markuplint 経由の推移依存で使っていた場合だけ自分で足してください）。

- `uuid` → `crypto.randomUUID()`
- `@ungap/structured-clone` → `structuredClone()`

## TypeScript ターゲット

共有設定は `"target": "ES2022"` です。
