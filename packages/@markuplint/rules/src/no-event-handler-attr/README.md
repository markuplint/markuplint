---
id: no-event-handler-attr
description: Warn when specifying the event handler attribute.
---

# `no-event-handler-attr`

Warn when specifying the event handler attribute.

❌ Examples of **incorrect** code for this rule

```html
<div onclick="() => doSomething()">Click</div>
```

✅ Examples of **correct** code for this rule

```html
<div id="foo">Click</div>

<script>
  document.getElementById('foo').addEventListener('click', () => doSomething());
</script>
```

## Details

### Setting value

Type: `boolean` | `string[]`

- `true` (default): Disallow all event handler attributes.
- `string[]`: Disallow only the specified events. Event handlers not listed will be allowed. Event names should be lowercase without the `on` prefix (e.g. `"click"`, not `"onclick"`). A regex pattern (e.g. `/^mouse/`, with the flags `d`, `g`, `i`, `m`, `s`, `u`, `v` and `y`) is also accepted.

```json class=config
{
  "rules": {
    "no-event-handler-attr": true
  }
}
```

To disallow only specific events:

```json class=config
{
  "rules": {
    "no-event-handler-attr": ["click"]
  }
}
```

```json class=config
{
  "rules": {
    "no-event-handler-attr": ["click", "mousedown"]
  }
}
```

Using a regex pattern:

```json class=config
{
  "rules": {
    "no-event-handler-attr": ["/^mouse/"]
  }
}
```

### `ignore` option

The `ignore` option excludes specific attributes by their **full attribute name** (with the `on` prefix, e.g. `"onclick"`). It is evaluated before the `value` filter. Both a plain string and a regex pattern are accepted.

```json class=config
{
  "rules": {
    "no-event-handler-attr": {
      "value": ["click", "mousedown"],
      "options": {
        "ignore": "onclick"
      }
    }
  }
}
```

In the example above, `onclick` is excluded by `ignore`, so only `onmousedown` is reported.

### Framework directives

Event-binding directives such as Vue's `@click`, Alpine.js's `x-on:click`, htmx's `hx-on:click` and `data-hx-on:click`, and Svelte's `on:click` are not reported, even though they resolve to an `onXxx` name. Each framework's spec package defines them as directives, and this rule skips directives.

```html
<!-- Not reported: a Vue directive, not a literal HTML attribute -->
<button @click="doSomething">Click</button>
```
