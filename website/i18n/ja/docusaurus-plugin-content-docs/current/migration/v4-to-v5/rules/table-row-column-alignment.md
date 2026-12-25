---
sidebar_position: 6
title: 'table-row-column-alignment'
---

# `table-row-column-alignment`

v5では、このルールは4つに分割されました。旧名はv6までエイリアスとして使え、4つすべてに展開されます。v4のデフォルトの深刻度は`warning`でした。

| 新しいルール                  | 検査内容                                         | デフォルトの深刻度 |
| ----------------------------- | ------------------------------------------------ | ------------------ |
| `no-table-cell-overlap`       | セルの重なり                                     | `error`            |
| `no-table-span-overflow`      | 行グループを越える`rowspan`                      | `error`            |
| `no-empty-table-track`        | 起点になるセルが1つもない行・列                  | `error`            |
| `consistent-table-row-length` | 列数の不揃い（仕様上は表が広がるだけで許される） | `warning`          |

v5は、[HTML LS §4.9.12.1 Forming a table](https://momdo.github.io/html/tables.html#forming-a-table)に従って表のグリッドを組み立てます。空の行・列と、行グループを越える`rowspan`を新たに報告します。下の行をちょうど埋める`rowspan`は、余分な列として報告されなくなりました。v4はセルの数だけを比較していたため、誤って報告していました。

セルが重なっている表では、グリッドが確定しないため、ほかの3つのルールは検査をスキップします。

`markuplint:a11y`は、4つすべてを名前付きグループとして有効にします。v4と同じ警告にするには、`error`の3つのルールに`"severity": "warning"`を指定してください。
