# @markuplint/pretenders

[![npm version](https://badge.fury.io/js/%40markuplint%2Fpretenders.svg)](https://www.npmjs.com/package/@markuplint/pretenders)

This module features both an API and a CLI that generate **[Pretenders](https://markuplint.dev/docs/guides/besides-html#pretenders) data** from the loaded components.

## Supported Frameworks

| Framework   | Extensions                   | Scanner           | Approach                              |
| ----------- | ---------------------------- | ----------------- | ------------------------------------- |
| React / JSX | `.js`, `.jsx`, `.ts`, `.tsx` | `jsxScanner`      | TypeScript compiler API               |
| Vue         | `.vue`                       | `templateScanner` | MLAST via `@markuplint/vue-parser`    |
| Svelte      | `.svelte`                    | `templateScanner` | MLAST via `@markuplint/svelte-parser` |
| Astro       | `.astro`                     | `templateScanner` | MLAST via `@markuplint/astro-parser`  |

## Installation

Installing `markuplint` does not install this package or the parsers behind it. Install it where you use it (the parsers are optional peer dependencies of this package):

```sh
npm install --save-dev @markuplint/pretenders
```

Scanning a Vue, Svelte or Astro file needs the parser package of that language next to it. Without it, the file is skipped with a warning:

| Language | Parser package              |
| -------- | --------------------------- |
| Vue      | `@markuplint/vue-parser`    |
| Svelte   | `@markuplint/svelte-parser` |
| Astro    | `@markuplint/astro-parser`  |

Reading JSX and TypeScript, the script of a Vue, Svelte or Astro file, and `tsconfig.json` goes through the compiler API of the `typescript` package (7.1), which this package depends on. It runs the compiler as a child process, so the platform package that `typescript` installs for your machine (`@typescript/typescript-<platform>`, an optional dependency of `typescript`, about 30 MB) must be installed: where it is not, scanning fails with an error that says so, and installing without optional dependencies leaves it out. A runtime or sandbox that cannot spawn the process fails the same way. The process starts with the first scan and stays until `clearPretenderCaches()`; it does not keep Node.js from exiting.

The JSX scanner needs no parser. The parser of a language also decides what a component name is in it (and, for Vue, which tags are native), so `@markuplint/jsx-parser` and `@markuplint/mdx-parser` matter when you resolve components of JSX and MDX through `pretenders.auto`; without the parser of a language, the rule that most languages share is used.

markuplint needs this package for the `pretenders.scan` and `pretenders.auto` options, and for a pretender that has a `filePath`: one written by hand, by a scan, or in the data of `pretenders.files` and `pretenders.imports` (the CLI below writes it). It fails with how to install this package when it is missing.

## CLI Usage

Install this package in the project first, so that `npx` runs it from there and the parsers are found next to it.

```sh
$ npx @markuplint/pretenders "./src/**/*.{jsx,tsx,vue,svelte,astro}" --out "./pretenders.json"
```

The CLI accepts glob patterns covering any combination of the supported frameworks. It dispatches files to the appropriate scanner based on file extension, runs them in parallel, and writes the merged results as JSON.

| Flag          | Description                                                                                                                                    |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `-O`, `--out` | Output file path (required)                                                                                                                    |
| `--ignore`    | Comma-separated list of component names to exclude (`base-button`, `baseButton` and `BaseButton` are one name for a Vue, Svelte or Astro file) |

### Configuration-based Scanning

Instead of the CLI, you can configure dynamic scanning directly in your markuplint config file. The `scan` field in `pretenders` accepts glob patterns and automatically dispatches to the appropriate scanner. The `files` field accepts either a single glob string or an array of globs:

```jsonc
// .markuplintrc
{
  "pretenders": {
    "scan": [
      {
        // Single glob string
        "files": "./src/components/**/*.{vue,tsx,svelte,astro}",
        "ignoreComponentNames": ["InternalHelper"],
      },
      {
        // Array of glob strings
        "files": ["./src/pages/**/*.tsx", "./src/layouts/**/*.astro"],
      },
    ],
  },
}
```

### On-demand Scanning

`scan` pre-scans a configured set of files once. Alternatively, the `auto` field resolves pretenders per lint target by walking the linted file's own import graph — no `files`/`scan` configuration needed, and same-named components in unrelated files can't collide since only files the linted file actually imports (transitively) are ever considered:

```jsonc
// .markuplintrc
{
  "pretenders": {
    "auto": true,
  },
}
```

The walk follows up to 8 import hops from the linted file. A re-export (`export ... from`) in a JS/TS file (or in the linted file itself when it is MDX) is followed like an import, so components imported through a barrel file are found, and passing through the barrel takes a hop. A component is resolved under the name the linted file gives it (`import { Named as A }`, `import B from './DefNamed'`, or a component renamed by a barrel file), in addition to the name it is declared under. A component that `lazy()`, `defineAsyncComponent()`, `dynamic()`, `loadable()` or `Loadable()` assigns to a variable (or to a Vue `components` key, or through another call such as `memo(lazy(...))`), or that an awaited dynamic `import()` is read into (`const { Item } = await import('./Item')`), or that the only statement of a `.then` callback (or the expression of its arrow function) assigns to a variable that holds nothing until then (`let Item; import('./Item').then(m => { Item = m.default })`; the variable has no initializer, or `null`, `undefined`, or `$state()` or `$state.raw()` with none of them or one of those two, is not exported (`export let Item`, `export { Item }`, `export default Item`), and is written nowhere else; `Item = m` binds the whole module as a namespace; a write that the template makes, such as `bind:this={Item}`, is not seen, as the script alone is read), is matched to the file it loads under that name, as the static import of that export is (the default export, unless the variable is read from one named export), whatever the variable is called as long as it is a component name (see below for a lowercase initial). A call that is not one of those loaders, such as `useMemo(() => import('./Item'), [])`, names nothing, and neither does a helper a project writes itself (`lazyWithRetry`): load the component with one of the loaders, or read it from an awaited import, to have it matched by name. An import in a type position (`typeof import('./Item')`) loads nothing and is not followed. A loader is recognized by its name alone (`x.lazy(...)` counts, and the module it is imported from is not checked), so a function of another library that is called `lazy` or `dynamic` is taken for one. A loader that the file calls under another name is followed to where that name comes from: an alias made by an assignment (`const l = React.lazy`, `const { lazy: l } = React`, `const d = require('next/dynamic')`) is a loader as an `import { lazy as l }` is. The name is that of the nearest declaration around the call, so a function, a parameter or a variable that holds something else under such a name (`function dynamic(...) {}`, in the file or in a function) is not a loader. A component that a file exports as a loader call (`export default lazy(() => import('./b/Item'))`, `export const Slow = lazy(...)`) is resolved to the component of the module it loads, whatever name another file imports it under. A namespace import (`import * as UI`, the whole module read into a variable with `const UI = await import('./ui')`, or a namespace that a module exports with `export * as UI from`) gets a pretender per component it exports, under the member tag (`<UI.Button>`, `<UI.Sub.Button>` for a nested namespace); the selector is written `UI\.Button`, as a selector reads a `.` as the start of a class. `default` is a member as well (`<UI.default>` for a module with a default export, which a plain `export *` does not pass on), and a namespace of a Svelte, Vue, or Astro file (`import * as m from './Item.svelte'`) has the one component of the file as `<m.default>`. A namespace is found when it is exported again as `import * as UI from './ui'; export { UI }` as well. A tag with a dot is a component whatever the case of the first letter, so the name of a namespace is not judged by it. A name that is not a namespace and is not a component name in the language of the file (`import myButton from './Foo'` in JSX, MDX, Svelte, and Astro) gets none: a tag with a lowercase initial is an HTML element there, not a reference to the variable, so a component under that name would turn `<myButton>` into the component. What a component name is is the rule of the parser of the language (`_Layout` is one in JSX, only a capital initial is in Astro). A Vue file is the exception: Vue resolves a tag to a component imported under it as written, camelized, or capitalized after camelizing, so `import myButton` gets a pretender, and the selector `myButton` stands for `<myButton>`, `<my-button>` and `<MyButton>` alike. A component registered by the Options API of Vue (`components: { 'foo-bar': Foo }`, `Btn: MyButton`) is named by its key (`foo-bar`, `Btn`), as the template names it. A name is resolved through at most 7 chained re-exports (`export { X } from`, `export * from`, `export * as X from`; the file that declares it is the 8th file of the chain), and one behind more is not resolved. The limit is fixed and is not the `depth` of the walk.

`auto` also accepts an object to change the limit:

```jsonc
// .markuplintrc
{
  "pretenders": {
    "auto": { "depth": 3 }, // `0` considers only the linted file itself
  },
}
```

A name imported from a package is not looked up among the components of the project, whether or not the package is installed. An import that cannot be resolved counts as such a package when its specifier has the form of a package name (lower case, so not `@/x` or `~/x`), no `paths` pattern of the governing TypeScript project matches it, and that project has no `baseUrl`. The governing project is the nearest `tsconfig.json` (or `jsconfig.json` when no tsconfig exists), or — when that file only `references` others — the referenced project whose `include`/`files` contain the importing file. So an alias that only a bundler knows (Vite's `resolve.alias`) is not told from a package: declare it in `paths` of the `tsconfig.json` / `jsconfig.json`.

In watch mode or an editor session, the component files `auto` (and `scan`) read are watched along with the config file, so editing one re-lints the files that use it. What is not watched, so a change to it is picked up only when the config changes: a component file that does not exist yet (including a new match of a `scan` glob, and a file that was removed and comes back), files under `node_modules`, and the files of `files` and `imports`. Edits to the linted file itself — adding, removing, or changing an import — are reflected on the next lint of that file.

## How It Works

### JSX Scanner

The JSX scanner analyzes components defined in files using the TypeScript compiler API. It searches for functions or function objects that return elements and maps their function names or the variable names holding these function objects. For example, if a function object named `Foo` returns a `<div>`, the component `Foo` is considered as pretending to be a `div`. A default export without a name of its own (`export default () => …`, `export default function () {…}`, `export default memo(() => …)`) is named after its file, as a template component is (see [Template Scanner](#template-scanner)).

A React class component is read as well: a class that extends `Component` or `PureComponent` (`React.Component` too, with or without type arguments) and has an instance `render` (a method, or a property that holds a function) pretends to be the element that its `render` returns, and `this.props.x` and `const { x } = this.props` are its props (`children` is the content, never a prop). A `static render` is not the `render` of the component. The base class is recognized by its name alone, as a loader is (the module that `Component` is imported from is not checked), so a class that extends any other name (a base class of the project, `Preact.Component`, `import { Component as C }`) is not read: the scanner does not type-check, so it cannot tell what a base class does with `render`.

```jsx
const Foo = () => <div />;

function Bar() {
  return <span />;
}
```

```json
[
  { "selector": "Foo", "as": { "element": "div", "slots": null } },
  { "selector": "Bar", "as": { "element": "span", "slots": null } }
]
```

`slots: null` records that the component does not render the children written at the usage site. The scanners always write it, because a bare element name (`"as": "div"`) means a component that renders them.

The JSX scanner also infers HTML elements from styled-components patterns and infers dependencies from wrapper function arguments:

```jsx
const Foo = styled.div`
  color: red;
`;

const Bar = styled(Foo)`
  background-color: blue;
`;
```

```json
[
  { "selector": "Foo", "as": "div" },
  { "selector": "Bar", "as": "div" }
]
```

The JSX scanner detects **slots** (children). If a component accepts `children` props, the resulting pretender includes `slots: true` in its `as` field. When an inner element directly wraps the children (`<div><p>{children}</p></div>`), that element is recorded instead (`slots: [{ "element": "p" }]`), and the static children around the slot are recorded as `contents`.

Which element a component is decided by what its own `return` statements can produce. A function nested in the returned element (`items.map(...)`) is not a return point of the component.

- Branches that render different elements produce no pretender.
- Branches that render the same element keep only the attributes they share, and the slot they agree on.
- `null`, `undefined`, `false`, and a result that cannot be determined statically (`return children`) are ignored.
- A fragment with several roots (`<><label /><input /></>`) is `element: "#fragment"`.
- An attribute whose value is an expression is `{ "expression": "code" }`, the code as it is written (`aria-busy={true}` is `{ "expression": "true" }`, `title={'x'}` is `{ "expression": "'x'" }`, `tabIndex={selected ? 0 : -1}` is `{ "expression": "selected ? 0 : -1" }`). The scanner does not tell whether it is a literal: `@markuplint/ml-core` reads the code as it reads an element written directly, so a literal is rendered as the framework renders it (`aria-busy={true}` is `aria-busy="true"` and `disabled={false}` is no attribute) and any other code is a dynamic value. A string literal attribute (`title="x"`) is a static value.
- An attribute whose value is just a prop of the component (`aria-label={label}`, or `aria-label={props.label}`) is `{ "fromAttr": "label", "omitIfMissing": true }`: it takes the value the usage site writes, and is omitted when the usage site does not write it. A prop with a default value (`({ type = 'button' })`), the rest of the props, and an expression that does more than name the prop (`label ?? 'x'`) are `{ "expression": "code" }`, which is dynamic. It is decided by syntax alone, so a name that the component declares again inside is not trusted to be the prop.
- Only the JSX scanner writes `omitInheritedAttrs` and `elementFromAttr`; the template scanners do not.
- The spread of the rest of the props (`({ align, ...rest }) => <p {...rest} />`) is `inheritAttrs`, and the props that the pattern takes beside the rest are `omitInheritedAttrs` (`["align"]`): the rest does not hold them. A pattern that the body gives the props to (`const { align, ...rest } = props`) is read as well, and a spread of anything else (`{...props}`) passes every prop on.
- A tag that is a prop with a default string (`({ as: Tag = 'p', ...rest }) => <Tag {...rest} />`) is `element: "p"` and `elementFromAttr: "as"`: the element is the value that the usage site writes for the prop, and `p` when it writes none. Without a default, `element` stays the name of the tag, a component that is not resolved until the usage site writes one.
- The scanners write `aria-label` and the like as attributes, never `aria`: `aria.name` would take precedence over `aria-labelledby`, which no component source says, while the accessible name algorithm computes the name from the attributes.

Known limitations:

- When a component renders another component (`<Base><span /></Base>`), it takes the mapping of `Base`. Its own `slots` and `contents` are composed into it (the `span` above is placed where `Base` renders its children). The attributes it writes on `Base` (`<Base type="submit">`) are added only when `Base` spreads its props (`inheritAttrs`), because they reach the element only through them; a name both write is kept when the values agree and is dynamic otherwise. The result spreads its props only when both do. An attribute of `Base` that takes a prop of `Base` (`{ "fromAttr" }`) takes what the outer component writes for it instead, and is omitted when the outer component does not pass the prop on. ARIA properties are not merged.
- `permitted-contents`, `require-owned-elements` and the accessible name computation (for example `require-accessible-name`) read `contents` as the children of the element. The ids of the elements it declares, and of the slot wrappers, are ids of the tree the component is in: a reference to one is not reported by `no-refer-to-non-existent-id`, a landmark that refers to one has its name, and `no-duplicate-id` counts them (a repeat is reported on the component). What those elements hold is not declared, so `require-accessible-name` does not report a name that comes from a reference to one, and `require-adjacent-popover`, `require-dialog-autofocus` and `no-redundant-accessible-name` do not judge against one. In the name computation, `{ "dynamic": true }` is not a source of a name (a component whose only possible name is such an entry is not reported by `require-accessible-name`, because the entry may be the name), an attribute that is `{ "expression": "code" }` is a name when the code is a literal that the framework renders (`aria-label={'x'}`) and is dynamic, so that the name may be there, for any other code, and children given to a component with `slots: null` are not used. Other rules that look at the children of the element see only the children given at the usage site.

### Template Scanner

The template scanner delegates to each parser package's `component-scanner` subpath export (e.g., `@markuplint/vue-parser/component-scanner`). Each parser's component-scanner uses its own MLAST parser to extract the root element at depth=0, detect attributes (an attribute whose value is an expression, such as `:type` in Vue or `type={kind}` in Svelte and Astro, is recorded as `{ "expression": "code" }` under its own name, the code as it is written; one whose code is not known (`data-id="id-{kind}"`) is `{ "dynamic": true }`; event handlers and other directives are not attributes), slot/children usage, and extract script source blocks. This keeps framework-specific scanning logic co-located with the parser that understands the framework best.

A template component is named after its file in PascalCase (`button-group.vue` is `ButtonGroup`; an `index` file takes the name of its directory). A file whose name does not make a JavaScript identifier (`[id].vue`, `+page.svelte`, `Button.client.vue`) gives no name, so it gets no pretender.

In a Vue template an attribute reaches a prop by the camelCase of its name, so the prop `myLabel` takes `my-label` and `myLabel` at the usage site alike (and the prop declared as `'my-label'` is the same one); the same holds for an attribute that a Vue component writes on the component it renders.

The scanner reads the script (`<script setup>` of Vue, the instance script of Svelte, the frontmatter of Astro) for the props the component declares, and an attribute whose expression is just one of them (`:aria-label="label"` after `defineProps(['label'])`, `aria-label={label}` after `let { label } = $props()`, `export let label`, or `const { label } = Astro.props`) is `{ "fromAttr": "label", "omitIfMissing": true }`. Not read: the Options API `props`, a type that is not a literal (`defineProps<Props>()`), and a prop with a default value. A Boolean-typed Vue prop that the usage site omits is `false`, not `undefined`, so the attribute it is passed to is rendered with `"false"`; the scanner omits it, as no type is resolved. `inheritAttrs` is set when the root spreads the props (`{...rest}` of a destructuring, `{...$$restProps}`, `{...Astro.props}`). Vue falls the attributes through to the root of a template that has one root, so it is set for such a component unless it says `inheritAttrs: false` or declares props (the props are not attributes, and `inheritAttrs` cannot say which ones are); `v-bind="$attrs"` on the root sets it as well.

```vue
<template>
  <button type="submit"><slot /></button>
</template>
```

```json
[
  {
    "selector": "SubmitButton",
    "as": {
      "element": "button",
      "attrs": [{ "name": "type", "value": "submit" }],
      "slots": true
    }
  }
]
```

Slot detection covers:

- `<slot>` elements in Vue, Svelte, and Astro
- `{@render children()}` snippets in Svelte 5

The element that directly wraps a slot and the static children around it are recorded in the same way as the JSX scanner (`slots` and `contents`).

### Import Resolver

The import resolver analyzes a component file and extracts import bindings, linking component usage to source file locations for cross-file dependency resolution.

- Vue `<script setup>` (via `@markuplint/vue-parser/component-scanner`)
- Vue Options API `<script>` (fallback when no `<script setup>`; only imports registered in `components: { ... }` are returned)
- Svelte `<script>` (via `@markuplint/svelte-parser/component-scanner`; prefers instance script over module script)
- Astro frontmatter (via `@markuplint/astro-parser/component-scanner`)
- MDX top-level ESM (built-in)
- JS/TS/JSX/TSX (`.js`, `.jsx`, `.ts`, `.tsx`, `.mjs`, `.cjs`, `.mts`, `.cts`): analyzed directly via the TypeScript AST, so JSX syntax and non-standard TS constructs (which `es-module-lexer` cannot parse) are handled correctly

Dynamic imports with string literal specifiers (`import('./path')`) are included in bindings with `type: 'dynamic'`. Template literal and variable specifiers are excluded.

A dynamic import is bound under the name it is assigned to, when the call that takes its loader function is a loader judged by its name: `lazy` (also as `React.lazy`), `defineAsyncComponent`, `dynamic` (Next.js), `loadable` and `Loadable` (react-loadable), and a renamed import of one (`import { lazy as l } from 'react'`; the default import of `next/dynamic` and `@loadable/component` under any name; and a variable that an assignment makes one: `const l = React.lazy`, `const { lazy: l } = React`, `const d = require('next/dynamic')`). `const Item = lazy(() => import('./Item'))` (React), `const Item = defineAsyncComponent(() => import('./Item.vue'))` or `defineAsyncComponent({ loader: () => import('./Item.vue') })` (Vue), or a `Item: defineAsyncComponent(...)` entry of a Vue `components` option, gives `localName: 'Item'` and `importedName: 'default'`. The loader function may pass the `import()` through a call that takes it first (`lazy(() => delayForDemo(import('./Item')))`), and the loader call may be the first argument of another call (`const Item = memo(lazy(...))`). A `.then(m => m.X)`, `.then(({ X }) => X)` or `.then(m => ({ default: m.X }))` after the `import()` gives `importedName: 'X'`, and a `.then(m => m)` gives `'default'`. A `.then` with a second argument (a rejection handler) names nothing, as a `.catch` after it does not. An `async` loader that reads the module in its first statement and returns it in its second (`async () => { const m = await import('./Item'); return m; }`, or `return m.X`, `return { default: m.X }`) is read the same way. A call that is not a loader (`useMemo(() => import('./Item'), [])` holds a Promise, not a component) and a helper a project writes itself keep `localName: '*'`.

An awaited import read into a variable is bound under that variable without a loader call: `(await import('./Item')).default`, `const { default: Item } = await import('./Item')` and `const { X: Item } = await import('./Item')` give `localName: 'Item'` with `importedName` `'default'`, `'default'` and `'X'`; `const { X } = await import('./Item')` gives `'X'` for both. The whole module read into a variable (`const ui = await import('./ui')`, or `await import('./ui').then(m => m)`) is a `type: 'namespace'` binding under that variable with `importedName: '*'`, as `import * as ui from './ui'` is. A pattern that takes more than one export keeps `localName: '*'` and `importedName: '*'` with `type: 'dynamic'`, as do `export default lazy(...)` (its import is named through the export table instead, see below) and a callback that does more than read one export.

Barrel file re-exports can be resolved with `resolveBarrelExport`, which maps a named import from a directory with an index file back to its original source module (single-level only).

### Lint-time Disambiguation

When the same component name is declared in more than one scanned file (e.g., two unrelated `Item` components rendering different elements), the generated pretenders keep independent entries for each — but `markuplint`'s lint pipeline still needs to know, for the specific file being linted, which one it actually refers to. `disambiguatePretenders` keeps the entry whose `filePath` / `localName` match the lint target's import of that name (import wins over a same-file candidate; Vue may use a filename self-reference when there is no import; Svelte and Astro do not treat the filename as self). It follows an imported barrel file's re-exports (`export { X } from`, `export * from`) to the file that declares the component; it's normally invoked automatically by `markuplint`'s config resolution, not called directly. A component loaded with `lazy(() => import('./b/Item'))` is matched to `b/Item` as a static `import` of it is, also when a file exports the loader call (`export default lazy(() => import('./b/Item'))`, `export const Slow = lazy(...)`) and another file imports it under any name: the export table records the module the call loads, and resolution follows it as it follows a re-export.

A JSX/TSX default export without a name of its own is named after its file, so one file can hold two components of one name (`export const Button` and `export default () => …` in `Button.tsx`). Each scanned JSX/TSX entry carries `localName`, the name it is declared under (`default` for such a default export), and the import picks the entry of the declaration it resolves to: a default import the default export, a named import the named one. A default export never stands for a tag in its own file.

A name the file imports from a package (installed or not, directly or through a re-export) is none of the project's components, so every scanned component of that name is dropped for that file — even when there is only one. Without this, a `Button` imported from a package would be linted as the project's own `Button`. To give a package's component a pretender, write the entry by hand in the config (an entry without a `filePath` is never touched).

In long-running hosts (watch mode, editor extensions) that keep re-resolving pretenders across file edits, call `clearPretenderCaches()` after each edit — otherwise a renamed export or a newly valid tsconfig `paths` alias keeps resolving as it did before the change for the rest of the process's lifetime.

## API

### `scan(files, options)`

The unified entry point. Dispatches files to the appropriate scanner based on file extension, runs both scanners in parallel, and returns the merged, sorted results.

```ts
import { scan } from '@markuplint/pretenders';

const pretenders = await scan([
  '/absolute/path/to/Button.tsx',
  '/absolute/path/to/Card.vue',
  '/absolute/path/to/Alert.svelte',
]);
```

#### Parameters

| Parameter                      | Type                 | Description                                                                                                                                                                                                                                       |
| ------------------------------ | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `files`                        | `readonly string[]`  | Absolute file paths to scan                                                                                                                                                                                                                       |
| `options.ignoreComponentNames` | `readonly string[]`  | Component names to exclude from results (for a Vue, Svelte or Astro file a name is read as PascalCase: `base-button` is `BaseButton`)                                                                                                             |
| `options.followImports`        | `boolean`            | Whether the JSX scanner also scans the files the given JS/TS files import (default `true`; `autoScan` passes `false` to keep its own depth limit)                                                                                                 |
| `options.dependencies`         | `Set<string>`        | A set the scan adds the files its result depends on to (see [Dependencies](#dependencies))                                                                                                                                                        |
| `options.entry`                | `PretenderScanEntry` | The file being linted, `{ filePath: string; bindings: readonly ImportBinding[] }` (`filePath` is absolute): the names it gives the components it imports are added as pretenders. `autoScan` passes it; a `scan` of a fixed set of files has none |

### `jsxScanner(files, options)`

Scans JSX/TSX files using the TypeScript compiler API.

```ts
import { jsxScanner } from '@markuplint/pretenders';

const pretenders = await jsxScanner(['/absolute/path/to/Component.jsx'], {
  cwd: process.cwd(),
  asFragment: [/(?:^|\.)provider$/i],
  ignoreComponentNames: [],
  taggedStylingComponent: [/^styled\.(?<tagName>[a-z][\da-z]*)$/i, /^styled\s*\(\s*(?<tagName>[a-z][\da-z]*)\s*\)$/i],
  extendingWrapper: [],
});
```

#### Parameters

| Parameter                        | Type                                                             | Description                                                                    |
| -------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `files`                          | `readonly string[]`                                              | Absolute file paths to scan                                                    |
| `options.cwd`                    | `string`                                                         | Current working directory                                                      |
| `options.asFragment`             | `readonly (RegExp \| string)[]`                                  | Patterns for components treated as transparent fragments                       |
| `options.ignoreComponentNames`   | `readonly string[]`                                              | Component names to ignore (read as PascalCase for a Vue, Svelte or Astro file) |
| `options.taggedStylingComponent` | `readonly (RegExp \| string)[]`                                  | Patterns for styled-components tagged template expressions                     |
| `options.extendingWrapper`       | `readonly (string \| RegExp \| ExtendingWrapperCallerOptions)[]` | Patterns for HOC/wrapper components                                            |

### `templateScanner(files, options)`

Scans Vue, Svelte, and Astro component files using markuplint's own parsers (MLAST-based).

```ts
import { templateScanner } from '@markuplint/pretenders';

const pretenders = await templateScanner(
  ['/absolute/path/to/Button.vue', '/absolute/path/to/Alert.svelte', '/absolute/path/to/Card.astro'],
  {
    ignoreComponentNames: ['InternalHelper'],
  },
);
```

#### Parameters

| Parameter                      | Type                | Description                                                                                                                           |
| ------------------------------ | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `files`                        | `readonly string[]` | Absolute file paths to scan                                                                                                           |
| `options.cwd`                  | `string`            | Current working directory (for relative paths)                                                                                        |
| `options.ignoreComponentNames` | `readonly string[]` | Component names to exclude from results (for a Vue, Svelte or Astro file a name is read as PascalCase: `base-button` is `BaseButton`) |

### `analyzeImports(filePath, source)`

Extracts import bindings from a component file. Detects the framework from the file extension and extracts the appropriate source automatically — `.vue`, `.svelte`, `.astro`, and `.mdx` extract a script/frontmatter/ESM block first, while `.js`, `.jsx`, `.ts`, `.tsx`, `.mjs`, `.cjs`, `.mts`, and `.cts` are analyzed directly via the TypeScript AST (which, unlike `es-module-lexer`, can parse JSX syntax).

Returns `null` if the file extension is not one of the above.

```ts
import { analyzeImports } from '@markuplint/pretenders';

const result = await analyzeImports('App.vue', source);
// result.bindings: [{ localName: 'MyButton', importedName: 'default', source: './components/MyButton.vue', type: 'default' }, ...]
```

#### Parameters

| Parameter  | Type     | Description                                           |
| ---------- | -------- | ----------------------------------------------------- |
| `filePath` | `string` | File path (used for framework detection by extension) |
| `source`   | `string` | Full source text of the component file                |

#### Returns

`Promise<ImportAnalysisResult | null>` — The analysis result with all import bindings, or `null` if the framework is not supported.

### `resolveComponentImport(componentName, bindings, filePath?)`

Resolves a component name used in a template to its import binding. A name is looked up as it is or, if it is kebab-case, as its PascalCase (e.g., `<my-button>` resolves to `MyButton`). In a Vue file (pass its path) it is looked up as Vue does: as written, then camelized, then capitalized after camelizing, so `<my-button>`, `<myButton>` and `<MyButton>` resolve to the binding `MyButton`, and `<my-button>` and `<myButton>` resolve to `myButton`.

```ts
import { resolveComponentImport } from '@markuplint/pretenders';

const binding = resolveComponentImport('my-button', bindings, 'App.vue');
// binding: { localName: 'MyButton', importedName: 'default', source: './components/MyButton.vue', type: 'default' }
```

#### Parameters

| Parameter       | Type                       | Description                                                                |
| --------------- | -------------------------- | -------------------------------------------------------------------------- |
| `componentName` | `string`                   | Component name as used in the template                                     |
| `bindings`      | `readonly ImportBinding[]` | Import bindings from `analyzeImports`                                      |
| `filePath`      | `string` (optional)        | The file the template is in; a Vue file is looked up as Vue itself does it |

#### Returns

`ImportBinding | undefined` — The matching binding, or `undefined` if no match.

### `resolveBarrelExport(specifier, importedName, importerPath)`

Resolves a barrel file (`index.ts`/`index.js`) re-export to the original source module path. Only handles relative specifiers and single-level barrel resolution.

```ts
import { analyzeImports, resolveComponentImport, resolveBarrelExport } from '@markuplint/pretenders';

const result = await analyzeImports('App.vue', source);
const binding = resolveComponentImport('Button', result.bindings);

if (binding) {
  const originalSource = resolveBarrelExport(binding.source, binding.importedName, '/absolute/path/to/App.vue');
  // originalSource: './Button.vue' (resolved from './components' barrel)
}
```

#### Parameters

| Parameter      | Type     | Description                                     |
| -------------- | -------- | ----------------------------------------------- |
| `specifier`    | `string` | The import specifier (e.g., `'./components'`)   |
| `importedName` | `string` | The name being imported (e.g., `'Button'`)      |
| `importerPath` | `string` | Absolute path of the file containing the import |

#### Returns

`string | null` — The relative source path from the barrel file, or `null` if not a barrel or name not found.

### `disambiguatePretenders(pretenders, options)`

Given a flat pretender list and the file currently being linted, resolves which of several same-selector candidates that file actually refers to. Entries without a `filePath`, or whose `selector` isn't a plain identifier, are never touched. Normally invoked automatically as part of `markuplint`'s config resolution.

```ts
import { disambiguatePretenders } from '@markuplint/pretenders';

const resolved = await disambiguatePretenders(pretenders, {
  filePath: '/absolute/path/to/Page.tsx',
  sourceCode: source,
});
```

#### Parameters

| Parameter              | Type                   | Description                                                                                                  |
| ---------------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------ |
| `pretenders`           | `readonly Pretender[]` | The resolved pretender list to disambiguate                                                                  |
| `options.filePath`     | `string`               | Absolute path of the file being linted                                                                       |
| `options.sourceCode`   | `string`               | Full source text of the file being linted                                                                    |
| `options.dependencies` | `Set<string>`          | A set to add the `tsconfig.json` files the imports were resolved with to (see [Dependencies](#dependencies)) |
| `options.cwd`          | `string`               | The project root. Give it when the project itself sits under a `node_modules` directory                      |

#### Returns

`Promise<readonly Pretender[]>` — The disambiguated pretender list, or `pretenders` itself when there was nothing to resolve or nothing could be confirmed.

### `autoScan(entryAbsPath, sourceCode, options)`

Resolves pretenders on demand by walking a single lint target's own import graph (breadth-first, extension-agnostic — a `.tsx` entry can import a `.vue` file and vice versa) and scanning the collected files in one batch. This is the resolution logic behind the `pretenders.auto` config option; it's normally invoked automatically as part of `markuplint`'s config resolution, not called directly.

```ts
import { autoScan } from '@markuplint/pretenders';

const pretenders = await autoScan('/absolute/path/to/Page.tsx', sourceCode);
```

#### Parameters

| Parameter              | Type          | Description                                                                                                                                              |
| ---------------------- | ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `entryAbsPath`         | `string`      | Absolute path of the file being linted                                                                                                                   |
| `sourceCode`           | `string`      | The entry file's current text (may be unsaved editor content)                                                                                            |
| `options.depth`        | `number`      | How many import hops from the entry file are followed; `0` scans only the entry file (default `8`)                                                       |
| `options.dependencies` | `Set<string>` | A set to add the files the result depends on to, the entry file included — also when the result comes from the cache (see [Dependencies](#dependencies)) |

#### Returns

`Promise<Pretender[]>` — Discovered pretender mappings for the entry file and its import graph.

Results are cached per entry path, keyed on `sourceCode` and `options.depth` equality (not mtime, which doesn't exist for unsaved editor content); `node_modules` is never traversed into, and import cycles are handled via a visited set. In a JS/TS file, and in the top-level ESM of an MDX entry file, re-exports (`export ... from`, except type-only ones) are followed like imports, so a barrel file leads on to the files it re-exports from. The depth limit holds for every file type, JSX/TSX included: the collected files are scanned without letting TypeScript follow their imports any further.

### Dependencies

`scan`, `autoScan` and `disambiguatePretenders` take an optional `dependencies` set and add to it the normalized (`/`-delimited) absolute paths of the files their result depends on: the files given to the scan, the source files the TypeScript program reaches from them through relative imports, the files read to resolve an imported component (barrels and what they re-export from), and the project config the imports were resolved with (`tsconfig.json` or `jsconfig.json`), together with the configs it `extends` and the referenced projects (`references`) it was compared with. A watch-mode host watches them to learn when to resolve again.

Not recorded: declaration files and anything under `node_modules`; files that do not exist yet (a candidate of an import, a nearer `tsconfig.json`, a new match of a glob); files that a plain `scan()` could reach only through a `paths` alias, because the JSX scanner's TypeScript program reads no `tsconfig.json` and follows relative imports only (`autoScan` resolves aliases itself).

### `clearPretenderCaches()`

Clears the module-level caches that back import/export resolution (module resolution, export tables, `autoScan` results), and stops the TypeScript compiler process (see [Installation](#installation)); the next scan starts it again, which is the cost of the first scan after each call. None of these caches expire on their own, so a long-running host (watch mode, an editor extension) that keeps resolving pretenders across file edits must call this after each edit to a file in the `dependencies` — otherwise a renamed export or a newly valid tsconfig `paths` alias keeps resolving as it did before the change for the rest of the process's lifetime.

```ts
import { clearPretenderCaches } from '@markuplint/pretenders';

clearPretenderCaches();
```
