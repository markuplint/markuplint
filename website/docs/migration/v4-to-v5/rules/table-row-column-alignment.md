---
sidebar_position: 6
title: 'table-row-column-alignment'
---

# `table-row-column-alignment`

v5 splits this rule into four rules. Until v6, the old name is an alias that expands to all four. The default severity was `warning` in v4.

| New rule                      | Check                                                | Default severity |
| ----------------------------- | ---------------------------------------------------- | ---------------- |
| `no-table-cell-overlap`       | Overlapping cells                                    | `error`          |
| `no-table-span-overflow`      | `rowspan` past the row group                         | `error`          |
| `no-empty-table-track`        | Row or column with no anchored cell                  | `error`          |
| `consistent-table-row-length` | Uneven column counts (spec allows growing the table) | `warning`        |

v5 builds the grid as described in [HTML LS §4.9.12.1 Forming a table](https://html.spec.whatwg.org/multipage/tables.html#forming-a-table). It newly reports empty rows and columns, and a `rowspan` that extends past its row group. A `rowspan` that exactly fills the rows below it is no longer reported as an extra column. That was a false positive in v4, which only counted cells.

If cells overlap, the other three rules skip that table, because its grid can't be determined.

`markuplint:a11y` enables all four as named groups. To get warnings as in v4, set the three `error` rules to `"severity": "warning"`.
