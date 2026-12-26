---
sidebar_position: 3
title: 'deprecated-element'
---

# `deprecated-element`

`deprecated-element`は2つのルールに分割されました。v6までは、エイリアスが旧設定を両方のルールにコピーします。

- `no-obsolete-element`（`error`）：HTML LSから削除された要素
- `no-deprecated-element`（`warning`）：仕様またはBCDで非推奨の要素

v4では、どちらの要素もデフォルトの深刻度は`error`でした。v5で`error`のままなのは、廃止された要素だけです。

`deprecated-element`は、もともと非標準の要素を検査していませんでした。非標準の要素は、v5で追加された`no-nonstandard-features`が検査します。[改名と分割](/docs/migration/v4-to-v5/rules/rule-names)を参照してください。
