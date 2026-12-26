---
id: require-element
description: Warns if specified elements are missing from a document or an element.
---

# `require-element`

Warns if specified elements are missing from a document or an element. Specify them with selectors.

This is a generic rule for requiring elements. It searches the tree of the document or of the element. An element in the content of a `template` element or in a declarative shadow root doesn't satisfy the rule, because each of these is a separate tree.

:::info

To require an h1 element, use the [`require-h1`](../require-h1/) rule. To check the structure of landmark elements, use the [`no-nested-top-level-landmark`](../no-nested-top-level-landmark/) rule. To check conformance to the HTML Standard, use the [`permitted-contents`](../permitted-contents) rule.

:::

❌ Examples of **incorrect** code for this rule

```html
<!-- "require-element": ["meta[charset=\"UTF-8\"]"] -->
<head>
  <title>Page title</title>
</head>
```

✅ Examples of **correct** code for this rule

```html
<!-- "require-element": ["meta[charset=\"UTF-8\"]"] -->
<head>
  <meta charset="UTF-8" />
  <title>Page title</title>
</head>
```

---

## Configuration example

If you specify it in `rules`, the rule searches the whole document.

```json class=config
{
  "rules": {
    "require-element": ["meta[charset=\"UTF-8\"]"]
  }
}
```

If you specify it in `nodeRules` or `childNodeRules`, the rule searches the child elements of the target element.

```json class=config
{
  "nodeRules": [
    {
      "selector": "head",
      "rules": {
        "require-element": ["meta[charset=\"UTF-8\"]"]
      }
    }
  ]
}
```

### Setting `ignoreHasMutableContents` option {#setting-ignore-has-mutable-contents}

- Type: `boolean`
- Default: `true`

Skips the check when unknown content may render the required element. What counts as unknown content depends on where you set the rule:

- For an element, it is a child that is a block of a preprocessor language such as _Pug_'s `include`, a `<slot>`, or a component without a matching [pretender](/docs/guides/beyond-html#pretenders), such as `<Meta />` in JSX. It is also an expression that may render an element (`{children}` in JSX, `{@html text}` in Svelte), and an attribute that gives the content (`v-html`). What a descendant of a child renders is not a child of the element, so the check is not skipped for it.
- For the whole document, it is any of those, anywhere in the document.

Code that outputs only text (`{text}` in Svelte, `{{ text }}` in Vue, `<%= text %>` in EJS) is not unknown content, because it can't render the element.

A component with a matching pretender is checked as the element that it is mapped to.

A child in a branch of a condition (`{#if}`, `<template v-if>`) satisfies the rule, because the branch may be rendered.

```html
<!-- "require-element": ["meta[charset=\"UTF-8\"]"] -->
<head>
  <meta />
</head>
```

To check the children as they are written, set `ignoreHasMutableContents` to `false`.

### Setting `ignoreOmittedElements` option {#setting-ignore-omitted-elements}

HTML allows certain tags to be omitted (e.g., `<tbody>`). The HTML parser implicitly creates the elements for these omitted tags. By default, this rule **ignores** such elements, and only elements written in the source satisfy the requirement. To let omitted elements satisfy it too, set `ignoreOmittedElements` to `false`.

```json class=config
{
  "nodeRules": [
    {
      "selector": "table",
      "rules": {
        "require-element": {
          "value": ["tbody"],
          "options": {
            "ignoreOmittedElements": false
          }
        }
      }
    }
  ]
}
```
