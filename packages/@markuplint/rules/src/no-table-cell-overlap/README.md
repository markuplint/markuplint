---
id: no-table-cell-overlap
description: Warns when two cells in a table cover the same slot.
---

# `no-table-cell-overlap`

Warns when the `rowspan` / `colspan` attributes in a `<table>` make two cells cover the same slot. This is a table model error under [HTML Living Standard §4.9.12.1 _Forming a table_, Step 14](https://html.spec.whatwg.org/multipage/tables.html#forming-a-table).

Split out of the former `table-row-column-alignment` rule, alongside [`no-table-span-overflow`](/docs/rules/no-table-span-overflow), [`no-empty-table-track`](/docs/rules/no-empty-table-track), and [`consistent-table-row-length`](/docs/rules/consistent-table-row-length). When cells overlap, the grid that those three rules derive from the table is unreliable, so they report nothing on a table that this rule reports.

Rows in different branches of a condition (`<tr v-if>` and `<tr v-else>`, `{a ? <tr>…</tr> : <tr>…</tr>}`) are never in the table at the same time, so their cells don't overlap. The rule doesn't report an overlap that can't be determined from the source because it depends on, for example, the rows of `{rows}` or a conditional cell before the other cell. See [How rules interpret components and conditions](/docs/guides/beyond-html#what-the-rules-read).

❌ Examples of **incorrect** code for this rule

```html
<table>
  <tr>
    <td></td>
    <td></td>
    <td rowspan="5"></td>
    <td></td>
    <td></td>
  </tr>
  <tr>
    <td></td>
    <td></td>
    <td></td>
    <td></td>
  </tr>
  <tr>
    <td colspan="5"></td>
  </tr>
  <tr>
    <td></td>
    <td></td>
    <td></td>
    <td></td>
  </tr>
  <tr>
    <td></td>
    <td></td>
    <td></td>
    <td></td>
  </tr>
</table>
```

✅ Examples of **correct** code for this rule

```html
<table>
  <tr>
    <th rowspan="2">Row span</th>
    <th colspan="2">Col span</th>
  </tr>
  <tr>
    <th>1</th>
    <th>2</th>
  </tr>
</table>
```
