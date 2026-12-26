---
id: no-empty-table-track
description: Warns when a table row or column has no cell anchored to it.
---

# `no-empty-table-track`

Warns when a `<table>` has a row or a column that no cell is anchored to. This is a table model error under [HTML Living Standard §4.9.12.1 _Forming a table_, Step 20](https://html.spec.whatwg.org/multipage/tables.html#forming-a-table). A column comes from the cells of a `<tr>` or from `<col>` / `<colgroup>`. In both cases, a column that no cell starts in is reported.

Split out of the former `table-row-column-alignment` rule, alongside [`no-table-cell-overlap`](/docs/rules/no-table-cell-overlap), [`no-table-span-overflow`](/docs/rules/no-table-span-overflow), and [`consistent-table-row-length`](/docs/rules/consistent-table-row-length). When cells overlap, the cell positions derived from the table are unreliable, so this rule reports nothing on a table that `no-table-cell-overlap` reports.

The columns of a table are not checked when the `colspan` or `rowspan` of a cell, or a `span` written on a `<col>` / `<colgroup>`, can't be determined from the source, because it is then unknown which column each cell starts in. The rows are still checked. An attribute can't be determined when:

- its value is only known at render time
- a spread attribute may set or override it
- it belongs to a framework component that has an `as` attribute but no matching pretender, so the component may set it or use the prop itself

It is also unknown which cells a row has when they are rendered by an expression (`<tr>{cells}</tr>`) or by a component without a matching [pretender](/docs/guides/beyond-html#pretenders), or when some of them are in a loop or in a branch of a condition (`{#each}`, `{#if}`). A row is reported only when nothing in it may render a cell. A column is reported only when no such cell may start in it. When some `<col>` or `<colgroup>` elements are in a branch of a condition, the table is checked with each combination of the branches, and a column that such an element declares is reported only when no cell starts in it in any of them. The columns are not checked when there are more than 16 combinations, or when a loop or a component may render these elements.

Rows in different branches of a condition (`<tr v-if>` and `<tr v-else>`, `{a ? <tr>…</tr> : <tr>…</tr>}`) are never rendered together, so a cell that spans several columns is checked only against the rows that are rendered with it. See [How rules interpret components and conditions](/docs/guides/beyond-html#what-the-rules-read).

❌ Examples of **incorrect** code for this rule

```html
<!-- No cell begins in the third column declared by column markup -->
<table>
  <colgroup>
    <col />
    <col />
    <col />
  </colgroup>
  <tr>
    <td></td>
    <td></td>
  </tr>
</table>

<!-- No cell begins in the second row -->
<table>
  <tr>
    <td></td>
  </tr>
  <tr></tr>
</table>
```

✅ Examples of **correct** code for this rule

```html
<table>
  <colgroup>
    <col />
    <col />
  </colgroup>
  <tr>
    <td></td>
    <td></td>
  </tr>
</table>
```
