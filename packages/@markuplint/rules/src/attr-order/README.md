---
id: attr-order
description: Enforces a consistent order of attributes on elements.
---

# `attr-order`

Enforces a consistent order of **attributes** on elements. By default, attributes are sorted alphabetically. You can configure priority lists, predefined groups (`global`, `event`, `aria`, `role`, `data`, `spread`), and custom patterns to define the desired order.

:::info

Not included in any preset: the HTML specification doesn't require any particular attribute order, so this is purely a project style preference that needs configuring to be useful.

:::

❌ Examples of **incorrect** code for this rule

```html
<div style="color: red" class="foo" id="bar"></div>
```

✅ Examples of **correct** code for this rule

```html
<div class="foo" id="bar" style="color: red"></div>
```

## Configuration

### Priority list

```json
{
  "attr-order": ["id", "class", "style"]
}
```

Attributes matching the list are placed first in the specified order. Unmatched attributes follow alphabetically.

### Predefined groups

```json
{
  "attr-order": [
    { "group": "global" },
    { "group": "role" },
    { "group": "aria" },
    { "group": "event" },
    { "group": "data" }
  ]
}
```

| Group    | Matches                                                                                                                 |
| -------- | ----------------------------------------------------------------------------------------------------------------------- |
| `global` | HTML global attributes (`id`, `class`, `style`, etc.), with the members of a family of them (`msg-username` of `msg-*`) |
| `event`  | Event handler attributes (`onclick`, `onchange`, etc.)                                                                  |
| `aria`   | ARIA attributes (`aria-label`, `aria-hidden`, etc.)                                                                     |
| `role`   | The `role` attribute                                                                                                    |
| `data`   | Custom data attributes (`data-*`)                                                                                       |
| `spread` | Spread attributes (JSX `{...props}`)                                                                                    |

### Pattern matching

```json
{
  "attr-order": [{ "pattern": "^data-" }]
}
```

A pattern is matched against the attribute name **as written** in the source. A plain string is a regular expression with no flags, so it does not fold the case of the name: `^id$` matches `id` but not `ID`.

To ignore case, write the pattern in the form of a regular expression literal, `/pattern/flags`: `"/^id$/i"` matches both `id` and `ID`. The flags are `d`, `g`, `i`, `m`, `s`, `u`, `v` and `y`, read the same way as in the other settings that take this form. A string that starts with a solidus but is not such a literal (a letter after the last solidus that is not a flag, as in `"/^id$/z"`) is a plain string: it is read as a regular expression with no flags, which matches no attribute name of the HTML syntax. A plain string that is not a valid regular expression matches nothing, but a regular expression literal that is not valid (`"/[/"`, `"/^id$/gg"`) is an error of the file.

```json
{
  "attr-order": [{ "pattern": "/^id$/i" }, { "name": "class" }]
}
```

### Attribute name case

Attribute names are compared as the DOM compares them: `ID` and `id` on an HTML element are the same attribute, so `<div ID class>` is already in alphabetical order (`class` before `id`). This applies to the alphabetical order, the predefined groups, `name` entries, and `order` arrays within a group. Names that are the same attribute keep their source order, and a fix keeps the spelling of each name. On an element that a syntax sets through the DOM API without folding the case (an `<svg>` in JSX, for example), a name is compared exactly as it is written. The `pattern` entry is the exception described above.

### Group-internal sort order

```json
{
  "attr-order": [
    { "group": "global", "order": "alphabetical" },
    { "group": "aria", "order": ["aria-label", "aria-describedby", "aria-hidden"] },
    { "group": "event", "order": "source-order" }
  ]
}
```

- `"alphabetical"` (default) — Sort alphabetically within the group.
- `"source-order"` — Preserve the original order within the group.
- `string[]` — Fixed order. Unlisted attributes are appended alphabetically.

### Spread attributes and template languages

A spread overrides the attributes before it, and not those after it. So an attribute on the wrong side of a spread is reported, but a fix does not move it to the other side: decide by hand which of the two should win. `x-bind="{…}"` of Alpine overrides the attributes on both sides of it, so a fix moves an attribute over it. The place of the spread itself is checked only when the configuration has the `spread` group.

In a template language, attributes in two [branches](/docs/guides/beyond-html#branches) of one condition have no order between them. A fix moves no attribute into a branch or out of it, and does not move an attribute that is written again in another branch.

A fix moves the attributes only. What is between them (white space, line breaks, comments, the tags of a template language) stays where it is.

### Options

#### `alphabetical`

Type: `boolean` Default: `true`

Whether to sort unmatched attributes alphabetically. When `false`, unmatched attributes preserve their source order.

```json
{
  "attr-order": {
    "value": ["id", "class"],
    "options": { "alphabetical": false }
  }
}
```
