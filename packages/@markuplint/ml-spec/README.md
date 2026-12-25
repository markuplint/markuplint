# @markuplint/ml-spec

[![npm version](https://badge.fury.io/js/%40markuplint%2Fml-spec.svg)](https://www.npmjs.com/package/@markuplint/ml-spec)

The type definitions and JSON schemas of markuplint's specification data, and the algorithms of the specifications that work on them. It has:

- type definitions for the specifications of markup languages (HTML, ARIA, SVG, MathML)
- algorithms of the W3C and WHATWG specifications (HTML Standard, WAI-ARIA 1.1/1.2/1.3)
- JSON schemas that define the structure of an element specification
- functions that look up specifications and check attributes and content models

The data of the HTML elements is in `@markuplint/html-spec`, which depends on this package for the types and the algorithms.

## Package architecture

```
@markuplint/ml-spec (Foundation Layer)
  ↓ provides types, algorithms, schemas
@markuplint/html-spec (Data Layer)
  ↓ provides HTML specification data
Framework-specific specs (Extension Layer)
  ↓ provide framework extensions
Core packages (Application Layer)
  ↓ check markup against the specifications
```

## Package contents

### Type definitions

- Core types: `ElementSpec`, `ExtendedSpec`, `MLMLSpec`, `ARIAVersion`
- ARIA types: WAI-ARIA 1.1, 1.2 and 1.3
- Attribute types: the definitions of HTML attributes and their validation rules
- Content model types: the permitted contents of an element

Generated TypeScript types (do not edit directly):

- `src/types/attributes.ts` - Attribute specification types
- `src/types/aria.ts` - ARIA specification types
- `src/types/permitted-structures.ts` - Content model types

### W3C specification algorithms

HTML Standard:

- Focusable area (`src/algorithm/html/may-be-focusable.ts`)
- Interactive content
- Content model (`src/algorithm/html/get-content-model.ts`)
- Computed heading level and offset (`src/algorithm/html/computed-heading-level.ts`)
- Possible heading levels, for when a `headingoffset` or `headingreset` can't be determined from the source: its value is known only at run time, a spread attribute or a component may set it, or it is above a file that is only part of a page. `getPossibleHeadingLevels` returns the levels that one element may have, and `getPossibleHeadingLevelPairs` the levels that two headings in a tree may have together. In a pair, an offset above both headings has one value for both (same file)

DOM tree:

- Parent element in a tree and in the accessibility tree (`getTreeParentElement`, `getComposedParentElement`, `isShadowRoot` in `src/algorithm/dom/tree-boundary.ts`)
- Whether a tree may have an element whose `id` can't be determined from the source (`hasElementOfUnknownId` in `src/algorithm/dom/has-unknown-id.ts`), and whether an `aria-labelledby` may refer to such an element (`labelledbyMayReferToUnknownId`, same file)

WAI-ARIA:

- Accessible name, by W3C AccName 1.2 and HTML-AAM §4.1 (`src/algorithm/aria/accname/`)
- Explicit and implicit roles, and the resolution of role conflicts (`src/algorithm/aria/get-computed-role.ts`)
- Whether an element is in the accessibility tree (`src/algorithm/aria/is-exposed.ts`)
- Values of ARIA properties, including the equivalent HTML attributes (`src/algorithm/aria/get-computed-aria-props.ts`)
- Whether a role requires a property of an element, and whether the element satisfies it. The accessibility properties and the rules share this (`src/algorithm/aria/required-state.ts`)
- Required owned elements of composite roles (`src/algorithm/aria/has-required-owned-elements.ts`)

Access to the specification data:

- Specification of a tag name (`src/utils/get-spec-by-tag-name.ts`)
- ARIA version (`src/utils/resolve-version.ts`)
- Conversion from the schema to the specification used at run time (`src/utils/schema-to-spec.ts`)

### JSON schemas

- `schemas/element.schema.json` - Element specification schema
- `schemas/aria.schema.json` - ARIA specification schema
- `schemas/content-models.schema.json` - Content model schema
- `schemas/global-attributes.schema.json` (generated) - Global attribute categories
- `schemas/attributes.schema.json` (generated) - Attribute definition schema

### Schema generators

- `gen/gen.ts` - Generates the schema files from the data
- `gen/global-attribute.data.*` - Source data for global attribute categories

### Runtime utilities

- Specifications: `getSpecByTagName`, `getAttrSpecs`, `getRoleSpec`
- Content models: `getContentModel`, `isPalpableElement`, `isVoidElement`
- ARIA: `getARIA`, `getARIARequiredStates`, `getPermittedRoles`, `hasRequiredOwnedElement`, `isValidAriaValue`, `isValidAriaValueType`
- Accessibility: `getAccname`, `isExposed`, `mayBeFocusable`
- Schemas: `schemaToSpec`, `resolveNamespace`, `validateAriaVersion`. `schemaToSpec` merges the HTML specification with the extensions for a framework

The types of attribute values are defined in `@markuplint/types`. The schemas here refer to `@markuplint/types/types.schema.json`.

## Relationship to @markuplint/html-spec

`@markuplint/html-spec` has the data of the HTML elements:

- Output: `index.json` (the data of all the elements)
- Sources: `src/spec.*.jsonc` (the specification of each element)
- Build: `build.ts` runs the scripts in `generator/`, which add the W3C ARIA data and `@mdn/browser-compat-data`

`@markuplint/ml-spec` (this package) has:

- the type definitions that `@markuplint/html-spec` uses for its data
- the JSON schemas that validate the format of the data
- the algorithms that compute values from the data
- the functions that look up the data at run time

Because the packages are separate, the data can be updated without changing the types, the algorithms can be improved without regenerating the data, and framework specs can reuse both.

### Install

The `markuplint` package includes this package. To install it on its own:

```bash
npm install @markuplint/ml-spec
# or
yarn add @markuplint/ml-spec
```

### Terminology

- "HTML Schema" and "Specs" are used interchangeably in markuplint to mean the JSON Schema that
  describes HTML element specs (attributes, ARIA, content models, etc) and their TypeScript types.

### License

MIT
