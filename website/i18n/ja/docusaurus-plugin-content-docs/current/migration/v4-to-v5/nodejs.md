---
sidebar_position: 1
title: 'Node.js'
---

# Node.js

v5には**Node.js v24.0.0以降**が必要です。公開しているパッケージはすべて`"engines": { "node": ">=24" }`を指定しています。

v4のドキュメントでは**v18.18.0以降**としていました。v4のパッケージに`engines`フィールドはありませんでした。

```bash
node -v
# v24.0.0以降であること
```

```bash
nvm install 24
nvm use 24
```

```yaml
# v4のCI
node-version: [18, 20]

# v5のCI
node-version: [24]
```

## 対応環境 {#platforms}

v5.12から、`@markuplint/jsx-parser`と`@markuplint/tagged-template-literal-parser`はネイティブコードを実行します。そのため、Node.jsが動作する環境でも使えないことがあります。対応する環境は[サポートポリシー](/community/support-policy#platforms)にあります。それ以外の環境で使う場合や、ネイティブコードが見つからない場合の対処は、[FAQ](/docs/guides/faq#the-jsx-parser-cannot-load-its-native-code)を参照してください。

## ポリフィル

Markuplintの内部では、次のパッケージを使わなくなりました。Markuplintの依存パッケージとして入ったものをアプリからインポートしていた場合だけ、自分で依存関係に追加してください。

- `uuid` → `crypto.randomUUID()`
- `@ungap/structured-clone` → `structuredClone()`

## TypeScriptターゲット {#typescript-target}

Markuplintの共有のTypeScript設定は`"target": "ES2022"`です。この設定でコンパイルするカスタムルールやパーサーには、ES2022に対応した実行環境が必要です。
