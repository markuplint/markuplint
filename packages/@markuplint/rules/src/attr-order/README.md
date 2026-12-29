---
id: attr-order
description: Enforces a consistent order of attributes on elements.
---

# `attr-order`

Enforces a consistent order of attributes on elements. By default, attributes are sorted alphabetically. You can configure priority lists, predefined groups (`global`, `event`, `aria`, `role`, `data`, `spread`), and custom patterns to define the desired order.

:::info

Not included in any preset: the HTML specification doesn't require any particular attribute order, so this is a matter of project style. The rule needs to be configured to be useful.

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
| `global` | HTML global attributes (`id`, `class`, `style`, etc.), including those defined by a prefix (`msg-username` for `msg-*`) |
| `event`  | Event handler attributes (`onclick`, `onchange`, etc.)                                                                  |
| `aria`   | ARIA attributes (`aria-label`, `aria-hidden`, etc.)                                                                     |
| `role`   | The `role` attribute                                                                                                    |
| `data`   | Custom data attributes (`data-*`)                                                                                       |
| `spread` | Spread attributes (JSX `{...props}`)                                                                                    |

A directive belongs to the group of the name that it resolves to: `@click` of Vue and `data-hx-on:click` of htmx belong to `event`. If the configuration has no `event` group, `data-hx-on:click` belongs to `data`.

### Pattern matching

```json
{
  "attr-order": [{ "pattern": "^data-" }]
}
```

A pattern is matched against the attribute name as written in the source. An attribute that a framework writes in another way (`@click` of Vue, `className` of React) is matched by its name in the DOM (`onclick`, `class`) first. Only when no entry matches that name is it matched by the name as written. A plain string is treated as a regular expression without flags, so it is case-sensitive: `^id$` matches `id` but not `ID`.

To ignore case, write the pattern in the form of a regular expression literal, `/pattern/flags`: `"/^id$/i"` matches both `id` and `ID`. The flags are `d`, `g`, `i`, `m`, `s`, `u`, `v` and `y`, and they work the same way as in the other settings that accept this form.

A string that starts with a slash but isn't in this form is treated as a plain string. For example, `z` isn't a flag, so `"/^id$/z"` becomes a regular expression without flags, which matches no attribute name in the HTML syntax. A plain string that isn't a valid regular expression matches nothing, but an invalid regular expression literal (`"/[/"`, `"/^id$/gg"`) causes an error for the file.

```json
{
  "attr-order": [{ "pattern": "/^id$/i" }, { "name": "class" }]
}
```

### Attribute name case

Attribute names are compared in the same way as the DOM compares them: `ID` and `id` on an HTML element are the same attribute, so `<div class ID>` is already in alphabetical order (`class` before `id`). This applies to the alphabetical order, the predefined groups, `name` entries, and `order` arrays within a group. A `name` entry and an `order` array also accept a directive as written (`@click`). Names that refer to the same attribute keep their source order, and a fix keeps the spelling of each name. Some syntaxes set attributes through the DOM API without lowercasing the names (an `<svg>` in JSX, for example). On those elements, names are compared exactly as written. `pattern` entries are an exception, as described above.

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

- `"alphabetical"` (default): sorts alphabetically within the group.
- `"source-order"`: keeps the original order within the group.
- `string[]`: a fixed order. Unlisted attributes are appended alphabetically.

### Spread attributes and template languages

A spread overrides the attributes before it, but not those after it. An attribute on the wrong side of a spread is therefore reported, but a fix doesn't move it to the other side: decide which of the two should win and move it yourself. Alpine's `x-bind="{…}"` overrides the attributes on both sides of it, so a fix does move attributes across it. The position of the spread itself is checked only when the configuration has the `spread` group.

In a template language, attributes in different [branches](/docs/guides/beyond-html#branches) of the same condition have no order between them. A fix never moves an attribute into or out of a branch, and it doesn't move an attribute that also appears in another branch.

A fix moves only the attributes. Everything between them (whitespace, line breaks, comments, the tags of a template language) stays where it is.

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
