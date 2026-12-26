---
sidebar_position: 7
title: 'API'
---

# API

`markuplint`は、v1の`exec()`をエクスポートしなくなりました（v4では`export * from './v1.js'`）。`MLEngine`を使ってください。すでに`lint`を使っている場合は、そのままでかまいません。

```js
import { MLEngine } from 'markuplint';

const file = await MLEngine.toMLFile('index.html');
const engine = new MLEngine(file, { configFile: '.markuplintrc' });
const result = await engine.exec();
```

| v1の`exec()`のオプション              | v5                                                   |
| ------------------------------------- | ---------------------------------------------------- |
| `files`                               | `MLEngine.toMLFile()`                                |
| `sourceCodes` / `names` / `workspace` | `MLEngine.toMLFile({ sourceCode, name, workspace })` |
| `config`（文字列）                    | `configFile`                                         |
| `config`（オブジェクト）              | `config`                                             |
| `defaultConfig`                       | `defaultConfig`                                      |
| `rules`                               | `rules`                                              |
| `rulesAutoResolve`                    | 常に有効（オプションは削除）                         |
| `fix`                                 | `fix`                                                |
| `locale`                              | `locale`                                             |

`APIOptions.autoLoad`は削除されました。ルールは常に読み込まれます。

次の型とヘルパーも削除されました。

- `MLResultInfo_v1`
- `@markuplint/ml-core`の`getIndent()`
- `@markuplint/types`の`Token.getLine` / `Token.getCol`（`Token.getPosition`を使ってください）
- `@markuplint/parser-utils`の`getLine` / `getCol`（`getPosition`を使ってください）

## `FixSummary` {#fixsummary}

`fix: true`を指定すると、`MLResultInfo.fixSummary`でパスの回数と残った違反を確認できます。トップレベルの`violations`は、最初のパスの違反です。修正後に残った違反を取得するには、`fixSummary.finalPassViolations ?? violations`を使ってください。

修正後のカーソル位置を求めるには、`@markuplint/ml-core`の`computeCursorOffset`に`fixSummary.firstPassEdits`を渡します。
