---
sidebar_position: 5
title: 'Framework parsers'
---

# Framework parsers

The packages for htmx and Alpine.js changed. The other parser packages still exist. This page only covers package names in a v4 config that can no longer be resolved.

## htmx

`@markuplint/htmx-parser` is removed. Use `@markuplint/htmx-spec`, without a `parser` entry.

```json
{
  "specs": { "\\.[jt]sx?$": "@markuplint/htmx-spec" }
}
```

## Alpine.js

Keep `@markuplint/alpine-parser` for `<template x-for>`. Change the spec from `@markuplint/alpine-parser/spec` to `@markuplint/alpine-spec`.

```json
{
  "parser": { "\\.html$": "@markuplint/alpine-parser" },
  "specs": { "\\.html$": "@markuplint/alpine-spec" }
}
```

## Spec authors

`ExtendedSpec.directivePatterns` maps directive attribute names to HTML attribute names without a parser. `@markuplint/htmx-spec` uses it.

Set `rendersTemplateContent: true` for a directive that renders the content of a `<template>`, as `x-if` of Alpine.js does. Set `rendersTemplateContentElsewhere: true` for one that renders it in another place of the page, as `x-teleport` does: the content is then a part of the document, but not of the elements it is written in. The content of a `<template>` with any other directive is not a part of the document, as in HTML.

`useIDLAttributeNames` is renamed to `acceptedAttrNames` (for example `'idl'`). `@markuplint/react-spec` and `@markuplint/svelte-spec` use the new name.
