# @markuplint/html-spec

[![npm version](https://badge.fury.io/js/%40markuplint%2Fhtml-spec.svg)](https://www.npmjs.com/package/@markuplint/html-spec)

The data of the HTML elements that markuplint checks against. It has:

- the elements of the HTML Living Standard and their attributes
- the WAI-ARIA mappings of each element (implicit role, permitted roles, ARIA properties)
- the content model of each element
- status flags (experimental, deprecated, obsolete and non-standard). The flags that a specification defines are written in the source files, and the others come from `@mdn/browser-compat-data`

Part of the data is fetched from the W3C ARIA documents when the package is generated. The data has the structure and the references but not the text of the specifications. For the text, see the HTML Living Standard and WAI-ARIA.

The type definitions and the JSON schemas are in `@markuplint/ml-spec`, which this package depends on.

## Package architecture

```
@markuplint/ml-spec (Foundation Layer)
  ↓ provides types, algorithms, schemas
@markuplint/html-spec (Data Layer) ← this package
  ↓ provides HTML specification data
Framework-specific specs (Extension Layer)
  ↓ provide framework extensions
Core packages (Application Layer)
  ↓ check markup against the specifications
```

## Package contents

### Generated output (do not edit)

- `index.json`: the data of all the elements

### Source files (edit these)

- `src/spec.*.jsonc`: the specification of each element
- `src/spec-common.attributes.jsonc`: the categories of global attributes
- `src/spec-common.contents.jsonc`: the categories of the content models

### Build

- `build.ts` runs the modules in `generator/`. It fetches the current WAI-ARIA, Graphics ARIA, DPub ARIA and HTML-ARIA mappings from W3C, and reads the status flags from the pinned `@mdn/browser-compat-data`

## Relationship to @markuplint/ml-spec

`@markuplint/ml-spec` has:

- the type definitions of this data (`ElementSpec`, `ExtendedSpec`, `MLMLSpec`)
- the JSON schemas that validate its format
- the algorithms that compute values from it

`@markuplint/html-spec` (this package) has:

- the HTML data, in the types of `@markuplint/ml-spec`
- the scripts that generate the data and add the information from the W3C ARIA documents and `@mdn/browser-compat-data`

## Install

The [`markuplint`](https://www.npmjs.com/package/markuplint) package includes this package.

<details>
<summary>To install it on its own:</summary>

```shell
$ npm install @markuplint/html-spec

$ yarn add @markuplint/html-spec
```

</details>

## License

MIT
