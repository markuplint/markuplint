---
id: consistent-table-row-length
description: Warns when a row's number of columns doesn't match the rest of the table.
---

# `consistent-table-row-length`

Warns when a `<table>` row has fewer or more columns than the table's base column count. `colspan` and `rowspan` are taken into account.

Unlike the other rules split out of the former `table-row-column-alignment` rule ([`no-table-cell-overlap`](/docs/rules/no-table-cell-overlap), [`no-table-span-overflow`](/docs/rules/no-table-span-overflow), and [`no-empty-table-track`](/docs/rules/no-empty-table-track)), this rule does not report a table model error. [HTML Living Standard §4.9.12.1 _Forming a table_, Step 7](https://html.spec.whatwg.org/multipage/tables.html#forming-a-table) grows the table to fit a wider row. A narrower row is a table model error only when it leaves a column in which no cell begins, and `no-empty-table-track` already reports that. A ragged table is still almost always a mistake, so this rule reports it. Its default severity is `warning`, while that of the other three is `error`.

The rule reports nothing on a table that `no-table-cell-overlap` already reports, because the row widths of a table with overlapping cells are not reliable. It also skips a table if the `colspan` or `rowspan` of a cell can't be determined from the source, because the width of the rows that the cell spans is then unknown. This happens when:

- the value is dynamic
- a spread attribute may set or override it
- it is a prop of a framework component that has an `as` attribute but no pretender, because the component may use the prop itself

A row is compared only with rows that can be rendered together with it. Rows in different branches of a condition (`<tr v-if>` and `<tr v-else>`, `{a ? <tr>…</tr> : <tr>…</tr>}`) may therefore have different numbers of columns.

The number of cells in a row may be unknown. The cells may be rendered by an expression or by a component without a matching [pretender](/docs/guides/beyond-html#pretenders) (`<tr>{cells}</tr>`), or they may be in a loop or in a branch of a condition (`{#each}`, `{#if}`, `v-if`). Such a row isn't used to determine the base column count, and it is reported only when it has too few or too many columns no matter which cells are rendered. Rows that such a cell may span with `rowspan` are handled in the same way. See [How rules interpret components and conditions](/docs/guides/beyond-html#what-the-rules-read).

❌ Examples of **incorrect** code for this rule

```html
<table>
  <tr>
    <th></th>
  </tr>
  <tr>
    <td></td>
    <td class="extra"></td>
  </tr>
</table>

<table>
  <tr>
    <th></th>
    <th></th>
    <th></th>
  </tr>
  <tr>
    <td></td>
    <td></td>
  </tr>
</table>
```

✅ Examples of **correct** code for this rule

```html
<table>
  <tr>
    <th></th>
  </tr>
  <tr>
    <td></td>
  </tr>
</table>
```
