---
id: no-table-span-overflow
description: Warns when a cell's rowspan reaches past the end of its row group.
---

# `no-table-span-overflow`

Warns when the `rowspan` of a `<th>` / `<td>` reaches past the last row of its `<thead>`, `<tbody>`, or `<tfoot>`. [HTML Living Standard §4.9.12](https://html.spec.whatwg.org/multipage/tables.html#forming-a-table) states "a cell cannot cover slots that are from two or more row groups", so the _ending a row group_ algorithm clips such a cell to its group. This is a table model error.

Split out of the former `table-row-column-alignment` rule, alongside [`no-table-cell-overlap`](/docs/rules/no-table-cell-overlap), [`no-empty-table-track`](/docs/rules/no-empty-table-track), and [`consistent-table-row-length`](/docs/rules/consistent-table-row-length). When cells overlap, the row groups derived from the table are unreliable, so this rule reports nothing on a table that `no-table-cell-overlap` reports.

A cell is not reported when enough rows for it to cover may be rendered after it in the same row group. An expression (`{rows}`), a component without a matching [pretender](/docs/guides/beyond-html#pretenders) (`<Row />`), and a loop may render any number of rows. A condition is counted by its branch with the most rows. See [How rules interpret components and conditions](/docs/guides/beyond-html#what-the-rules-read).

❌ Examples of **incorrect** code for this rule

```html
<table>
  <tbody>
    <tr>
      <td rowspan="3">Spanning cell</td>
    </tr>
    <tr>
      <td>Cell</td>
    </tr>
  </tbody>
</table>
```

✅ Examples of **correct** code for this rule

```html
<table>
  <tbody>
    <tr>
      <td rowspan="2">Spanning cell</td>
    </tr>
    <tr>
      <td>Cell</td>
    </tr>
  </tbody>
</table>
```
