---
sidebar_position: 7
title: 'API'
---

# API

`markuplint` no longer exports the v1 `exec()` helper (`export * from './v1.js'` in v4). Use `MLEngine`, or keep using `lint` if you already do.

```js
import { MLEngine } from 'markuplint';

const file = await MLEngine.toMLFile('index.html');
const engine = new MLEngine(file, { configFile: '.markuplintrc' });
const result = await engine.exec();
```

| v1 `exec()` option                    | v5                                                   |
| ------------------------------------- | ---------------------------------------------------- |
| `files`                               | `MLEngine.toMLFile()`                                |
| `sourceCodes` / `names` / `workspace` | `MLEngine.toMLFile({ sourceCode, name, workspace })` |
| `config` string                       | `configFile`                                         |
| `config` object                       | `config`                                             |
| `defaultConfig`                       | `defaultConfig`                                      |
| `rules`                               | `rules`                                              |
| `rulesAutoResolve`                    | Always on (option removed)                           |
| `fix`                                 | `fix`                                                |
| `locale`                              | `locale`                                             |

`APIOptions.autoLoad` is removed. Rules are always loaded.

These types and helpers are also removed:

- `MLResultInfo_v1`
- `getIndent()` from `@markuplint/ml-core`
- `Token.getLine` / `Token.getCol` from `@markuplint/types` (use `Token.getPosition`)
- `getLine` / `getCol` from `@markuplint/parser-utils` (use `getPosition`)

## `FixSummary`

With `fix: true`, `MLResultInfo.fixSummary` has the number of passes and the remaining violations. The top-level `violations` are those of the first pass. To get the violations that remain after the fix, use `fixSummary.finalPassViolations ?? violations`.

To move a cursor to its position after the fix, pass `fixSummary.firstPassEdits` to `computeCursorOffset` from `@markuplint/ml-core`.
