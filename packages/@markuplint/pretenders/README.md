# @markuplint/pretenders

[![npm version](https://badge.fury.io/js/%40markuplint%2Fpretenders.svg)](https://www.npmjs.com/package/@markuplint/pretenders)

An API and a CLI that generate the data for [pretenders](https://markuplint.dev/docs/guides/besides-html#pretenders) from your components.

## Supported frameworks

| Framework   | Extensions                   | Scanner           | Approach                              |
| ----------- | ---------------------------- | ----------------- | ------------------------------------- |
| React / JSX | `.js`, `.jsx`, `.ts`, `.tsx` | `jsxScanner`      | Native code (`@markuplint/js-native`) |
| Vue         | `.vue`                       | `templateScanner` | MLAST via `@markuplint/vue-parser`    |
| Svelte      | `.svelte`                    | `templateScanner` | MLAST via `@markuplint/svelte-parser` |
| Astro       | `.astro`                     | `templateScanner` | MLAST via `@markuplint/astro-parser`  |

## Installation

Installing `markuplint` does not install this package or the parsers that it uses. Install it in the project where you use it (the parsers are optional peer dependencies of this package):

```sh
npm install --save-dev @markuplint/pretenders
```

To scan Vue, Svelte or Astro files, also install the parser package for that language. Without it, the files are skipped with a warning:

| Language | Parser package              |
| -------- | --------------------------- |
| Vue      | `@markuplint/vue-parser`    |
| Svelte   | `@markuplint/svelte-parser` |
| Astro    | `@markuplint/astro-parser`  |

The JSX scanner needs no parser. The parser of a language also decides which names are component names in it (and, for Vue, which tags are native). To resolve components in JSX and MDX with `pretenders.auto`, install `@markuplint/jsx-parser` and `@markuplint/mdx-parser`. If the parser of a language is not installed, the rule that most languages share is used, and the imports in an MDX file are found only at its start.

markuplint needs this package for the `pretenders.scan`, `pretenders.auto` and `pretenders.globalComponents` options, and for a pretender that has a `filePath`. That includes a pretender written by hand, one from a scan, and one in the data of `pretenders.files` and `pretenders.imports` (the CLI below writes `filePath`). If the package is missing, markuplint fails with an error that says how to install it.

### Platforms

This package runs native code, which is installed with this package on macOS and Windows (x64 and arm64) and on Linux (x64 and arm64, with glibc 2.28 or later, or with musl). Every scan needs it, whatever the language of the components: it reads JavaScript and TypeScript, the scripts of Vue, Svelte and Astro files included, and finds the files that they import. If the code is not found, or on another platform, see [the FAQ](https://markuplint.dev/docs/guides/faq#the-jsx-parser-cannot-load-its-native-code).

## CLI usage

Install this package in the project first. `npx` then runs that copy, and the parsers next to it are found.

```sh
$ npx @markuplint/pretenders "./src/**/*.{jsx,tsx,vue,svelte,astro}" --out "./pretenders.json"
```

The CLI accepts glob patterns for any combination of the supported frameworks. It selects the scanner by file extension, runs the scanners in parallel, and writes the merged results as JSON. If no file is found for an argument, it prints a warning to the standard error.

The JSON has only what the scanners of that release could detect. If you commit the file, run the command again after you update this package. Otherwise the rules keep using the old description of the components.

| Flag          | Description                                                                                                                                         |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `-O`, `--out` | Output file path (required)                                                                                                                         |
| `--ignore`    | Comma-separated list of component names to exclude (in a Vue, Svelte or Astro file, `base-button`, `baseButton` and `BaseButton` are the same name) |

### Configuration-based scanning

Instead of using the CLI, you can have markuplint scan the components each time, with the `scan` field of `pretenders` in the config file. The scanner is selected by file extension. `files` is a glob string or an array of them:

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

### On-demand scanning

`scan` scans the configured files once, before linting. With the `auto` field, markuplint instead follows the imports of each linted file and resolves its pretenders from them. You don't need `files` or `scan`. Only the files that the linted file imports, directly or indirectly, are used, so components with the same name in unrelated files do not conflict:

```jsonc
// .markuplintrc
{
  "pretenders": {
    "auto": true,
  },
}
```

Up to 8 imports are followed in a row from the linted file. A re-export (`export ... from`) in a JS/TS file, or in the linted file itself when it is MDX, is followed like an import. Components imported through a barrel file are therefore found, and the barrel file counts as one step.

A component is resolved by the name that the linted file gives it, in addition to the name it is declared with. Examples are `import { Named as A }`, `import B from './DefNamed'`, and a component renamed by a barrel file.

#### Dynamic imports

A component loaded with a dynamic import is resolved by the name of the variable, as a static import of that export would be. It is the default export, unless the variable gets one named export. The variable can have any name that is a component name (see [Component names](#component-names) for names with a lowercase initial). These forms are supported:

- The result of `lazy()`, `defineAsyncComponent()`, `dynamic()`, `loadable()` or `Loadable()` is assigned to a variable or to a key of `components` in Vue. The call may be inside another call, such as `memo(lazy(...))`.
- An awaited `import()` is assigned to a variable (`const { Item } = await import('./Item')`).
- A `.then` callback assigns an export of the module to a variable (`let Item; import('./Item').then(m => { Item = m.default })`). `Item = m` makes the variable a namespace of the whole module.
- In Vue, a key of `components` has a function that loads the component (`components: { Item: () => import('./Item.vue') }`).

The `.then` form is supported only when all of these are true:

- The assignment is the only statement of the callback, or the expression of its arrow function.
- The variable has no value until then: it has no initializer, or its initializer is `null`, `undefined`, or `$state()` or `$state.raw()` with no argument or with one of those two.
- The variable is not exported (`export let Item`, `export { Item }`, `export default Item`).
- Nothing else assigns to the variable. Only the script is checked, so an assignment made by the template, such as `bind:this={Item}`, is not detected.

A variable that holds what an import or `require()` gives is resolved as well: `const Item = ui.Item`, `const Item = require('./Item').Item`.

A call to any other function, such as `useMemo(() => import('./Item'), [])` or your own helper (`lazyWithRetry`), is not resolved by name. Use one of the loaders above or an awaited import instead. An import in a type position (`typeof import('./Item')`) loads nothing and is not followed.

A loader is recognized only by its name. `x.lazy(...)` is a loader too, and the module that the function comes from is not checked, so a function called `lazy` or `dynamic` from another library is also treated as a loader. Aliases are followed: `import { lazy as l }`, `const l = React.lazy`, `const { lazy: l } = React` and `const d = require('next/dynamic')` are all loaders. The name refers to the nearest declaration around the call. If that is a function, a parameter or a variable that holds something else (`function dynamic(...) {}`, in the file or in a function), the call is not a loader.

A component can also be exported as a loader call (`export default lazy(() => import('./b/Item'))`, `export const Slow = lazy(...)`). It is resolved to the component in the loaded module, whatever name another file imports it by.

#### Namespace imports

Each component that a namespace exports gets a pretender for its member tag, such as `<UI.Button>`, or `<UI.Sub.Button>` for a nested namespace. The selector is written `UI\.Button`, because a `.` in a selector is the start of a class. These are namespaces:

- `import * as UI`
- the whole module assigned to a variable (`const UI = await import('./ui')`)
- a namespace that a module exports (`export * as UI from`, or `import * as UI from './ui'; export { UI }`)

`default` is a member as well. A module with a default export has `<UI.default>`, but a plain `export *` does not pass the default export on. A namespace of a Svelte, Vue or Astro file (`import * as m from './Item.svelte'`) has the one component of the file as `<m.default>`.

A tag with a dot is always a component, so the name of a namespace may start with a lowercase letter.

#### Component names

In JSX, MDX, Svelte and Astro, an imported name that is neither a namespace nor a component name gets no pretender (`import myButton from './Foo'`). In these languages, a tag with a lowercase initial is an HTML element, not a reference to the variable, so `<myButton>` is not the imported component. The parser of each language decides which names are component names. For example, `_Layout` is a component name in JSX, but Astro requires a capital initial.

Vue is different. It resolves a tag to a component imported with the same name as written, in camelCase, or in camelCase with a capital initial. `import myButton` therefore gets a pretender, and the selector `myButton` matches `<myButton>`, `<my-button>` and `<MyButton>`. A component registered with the Options API of Vue (`components: { 'foo-bar': Foo }`, `Btn: MyButton`) is named by its key (`foo-bar`, `Btn`), as in the template.

#### Limits

A name is resolved through at most 7 re-exports in a row (`export { X } from`, `export * from`, `export * as X from`), so the file that declares the component can be at most the 8th file. This limit is fixed, and `depth` does not change it.

To change the number of imports that are followed (8 by default), pass an object with `depth` to `auto`:

```jsonc
// .markuplintrc
{
  "pretenders": {
    "auto": { "depth": 3 }, // `0` uses only the linted file itself
  },
}
```

#### Path aliases

An import is resolved with the `paths` and `baseUrl` of the TypeScript project of the importing file, and with the `resolve.alias` of the nearest Vite config (`vite.config.js`, `.mjs`, `.ts`, `.cjs`, `.mts` or `.cts`). When both have an alias for the import, the config in the nearer directory is used first, or the Vite config when both are in the same directory. The other one is used if no file is found. The value of an alias, or the path of an import, that starts with `/` is looked for in the `root` of the Vite project first.

The Vite config is read, but not run. An alias is known when the file itself says what it is:

```ts
import path from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';

const resolve = (dir: string) => path.resolve(__dirname, dir);

export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      '~': path.resolve(__dirname, 'src'),
      ui: resolve('src/ui'),
      '#': '/src',
    },
  },
});
```

A list (`[{ find: /^@\//, replacement: '/src/' }]`), a function that returns the config, and `mergeConfig()` with configs in the same file work too. Markuplint can't follow an alias in these cases, and reports no error. If only the value is unknown, the import isn't resolved to an installed package of the same name either.

- Its value comes from another file, an environment variable or the options of a function.
- Its value is made in a way that is not followed, such as with `.map()` or `.replace()`.
- Its value differs between the configs that the file can return.
- The alias object is modified after it is created.
- A plugin adds it, or it has a `customResolver`.

Declare such an alias in `paths` in `tsconfig.json` or `jsconfig.json`. Do the same for the aliases of other bundlers, and for those in a `vitest.config.*` file, in the config of a framework (such as `astro.config.*` or `nuxt.config.*`) or in a Vite config with another name, which are not read.

#### Packages

A name imported from a package is not looked up among the components of the project, whether or not the package is installed. An import that cannot be resolved is treated as a package when all of these are true:

- Its specifier has the form of a package name (lower case, so not `@/x` or `~/x`).
- No `paths` pattern in the TypeScript project of the importing file matches it.
- That project has no `baseUrl`.
- No [alias of the Vite config](#path-aliases) matches it, or the value of the alias is the name of a package. The conditions above are then about that name, whatever the form of the specifier.

The TypeScript project of a file is the nearest `tsconfig.json` or `jsconfig.json`. If a directory has both, it is the `tsconfig.json`. If that file only has `references` to other projects, it is the referenced project whose `include` or `files` contain the importing file.

An alias whose name Markuplint cannot read, such as one of another bundler or one that a plugin adds, therefore looks like a package if it has the form of a package name. Declare it in `paths`.

#### Global components of Vue

A component that is registered for the whole app (`app.component('Item', Item)`) is available in every Vue template without an import, so nothing in the linted file leads to it. Give the file that registers the components, or the file in which a tool declares them to the type checker (`interface GlobalComponents`), to the `globalComponents` field. It works with `auto`, with `scan`, and without either:

```jsonc
// .markuplintrc
{
  "pretenders": {
    "auto": true,
    "globalComponents": "./src/main.ts", // or "./components.d.ts", or an array
  },
}
```

The files are read and not run. See [the documentation of the option](https://markuplint.dev/docs/configuration/properties#pretenders/global-components) for what can be read.

#### Watch mode and editors

In watch mode and in editors, the files used by `auto`, `scan` and `globalComponents` are watched along with the config file. So are the `tsconfig.json` (or `jsconfig.json`) and the Vite config that say where their imports lead. When you edit one, the files that use it are linted again. When you add, remove or change an import in the linted file, the change is applied the next time that file is linted.

The following are not watched, so changes to them are applied only when the config changes:

- a component file or a file of `globalComponents` that does not exist yet, including a new match of a glob and a file that was removed and comes back
- a `tsconfig.json`, `jsconfig.json` or Vite config that does not exist yet, and would be nearer than the one in use
- files under `node_modules`
- the files of `files` and `imports`

## How it works

### JSX scanner

The JSX scanner analyzes the components in a file with native code written in Rust (`@markuplint/js-native`). It searches for functions that return elements, and uses the name of the function or of the variable that holds it. For example, if a function named `Foo` returns a `<div>`, the component `Foo` pretends to be a `div`. A default export without a name (`export default () => …`, `export default function () {…}`, `export default memo(() => …)`) is named after its file, as a template component is (see [Template scanner](#template-scanner)).

React class components are supported too. A class that extends `Component` or `PureComponent` (also `React.Component`, with or without type arguments) and has an instance method `render`, or a property `render` that holds a function, pretends to be the element that `render` returns. Its props are `this.props.x` and `const { x } = this.props`. `children` is always the content, not a prop. A `static render` is not used.

A declaration with `@pretends null` in the JSDoc comment right before it is not scanned. The comment is before the statement, `export` included, or before the name of the variable:

```jsx
/** @pretends null */
export const Icon = () => <svg />;
```

The base class is recognized only by its name, like a loader, and the module that `Component` is imported from is not checked. A class that extends any other name (your own base class, `Preact.Component`, `import { Component as C }`) is skipped, because the scanner does not type-check and can't determine what the base class does with `render`.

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

`slots: null` means that the component does not render the children passed to it. The scanners always write it, because an element name alone (`"as": "div"`) means a component that renders its children.

The JSX scanner also detects the HTML element of a styled component, and the component that is passed to a wrapper function:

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

The JSX scanner detects slots (children). If a component accepts the `children` prop, the `as` field of the pretender has `slots: true`. If an inner element directly wraps the children (`<div><p>{children}</p></div>`), that element is recorded instead (`slots: [{ "element": "p" }]`).

What the component renders next to the children is recorded as `contents`: its elements with their contents, its texts, and the place of the children. Anything that is not always rendered (an element in a condition or a loop), or that can't be determined from the code, is `{ "dynamic": true }`. The exception is an element in a condition or a loop that contains the children. It is recorded as `optional`, so that the children are still checked inside it. The rules treat `contents` as if they were written where the component is used (see [`as.contents`](https://markuplint.dev/docs/configuration/properties#pretenders/as-contents)).

```jsx
const Field = ({ label, children }) => (
  <p>
    <b>{label}</b> <span>{children}</span>
  </p>
);
```

```json
[
  {
    "selector": "Field",
    "as": {
      "element": "p",
      "slots": [{ "element": "span" }],
      "contents": [
        { "element": "b", "contents": [{ "dynamic": true }] },
        { "text": " " },
        { "element": "span", "contents": [{ "slot": true }] }
      ]
    }
  }
]
```

The element of a component is determined by what its own `return` statements can return. A function nested in the returned element (`items.map(...)`) is not a return of the component. A value is followed through variables, conditions, objects and lists, and the calls of functions in the same file, so an element that is stored in a variable first (`const root = <div />; return root;`) is found too. What an imported function returns is unknown.

- If branches render different elements, no pretender is created.
- If branches render the same element, only the attributes that they share are kept, and the slot only if they agree on it.
- `null`, `undefined`, `false`, and a result that cannot be determined statically (`return children`) are ignored.
- A fragment with several roots (`<><label /><input /></>`) is `element: "#fragment"`.

Attributes are recorded as follows:

- A string literal (`title="x"`) is a static value.
- An expression is `{ "expression": "code" }`, with the code as it is written. For example, `aria-busy={true}` is `{ "expression": "true" }`, `title={'x'}` is `{ "expression": "'x'" }`, and `tabIndex={selected ? 0 : -1}` is `{ "expression": "selected ? 0 : -1" }`. The scanner does not check whether the code is a literal. `@markuplint/ml-core` interprets it in the same way as the code in an element written directly. A literal becomes what the framework renders (`aria-busy={true}` is `aria-busy="true"`, and `disabled={false}` is no attribute), and any other code is a dynamic value.
- A prop of the component passed on as it is (`aria-label={label}` or `aria-label={props.label}`) is `{ "fromAttr": "label", "omitIfMissing": true }`. The attribute gets the value written where the component is used, and is omitted if none is written there.
- A prop with a default value (`({ type = 'button' })`, [not supported yet](https://github.com/markuplint/markuplint/issues/5680)), the rest of the props, and an expression that is more than a prop (`label ?? 'x'`) are `{ "expression": "code" }`, which is dynamic. If the value is the same in every case, it is that value, also for a name (`` const id = `a-${1}` ``, or `const n = 1` for `tabIndex={n}`).
- An attribute that only some of the branches write is not recorded, and the pretender has `dynamicAttrs: true`: the element may have attributes that are not recorded.
- A spread of the rest of the props (`({ align, ...rest }) => <p {...rest} />`) is `inheritAttrs`. The props that are taken out before the rest are `omitInheritedAttrs` (`["align"]`), because the rest does not have them. Destructuring in the body (`const { align, ...rest } = props`) is supported too. A spread of all the props (`{...props}`) passes on every prop.
- A spread of an object that the component creates (`{...{ id: 'a' }}`, `{...defaults}`) is recorded as its attributes. A spread of anything else (`{...getProps()}`) is `dynamicAttrs: true`.
- If the tag is a prop with a default string (`({ as: Tag = 'p', ...rest }) => <Tag {...rest} />`, or `const Tag = props.as ?? 'p'`), it is `element: "p"` and `elementFromAttr: "as"`. The element is the value written for the prop where the component is used, or `p` if none is written. Without a default, `element` is the name of the tag, which is a component that stays unresolved until a value is written for the prop. Only the JSX scanner writes `elementFromAttr`. The template scanners do not.
- A character reference in a value (`title="a &amp; b"`) is recorded as the character that the language reads it as.
- `aria-label` and similar attributes are recorded as attributes, never as `aria`. `aria.name` would take precedence over `aria-labelledby`, and the source of a component does not say that. The accessible name is computed from the attributes.

If a component renders another component (`<Base><span /></Base>`), it uses the pretender of `Base`:

- Its own `slots` and `contents` are combined with those of `Base`. The `span` above is placed where `Base` renders its children.
- The attributes that it writes on `Base` (`<Base type="submit">`) are added only if `Base` spreads its props (`inheritAttrs`), because that is the only way they reach the element. If both write the same attribute, it is kept when the values are the same, and is dynamic otherwise.
- The result has `inheritAttrs` only if both components spread their props.
- If the outer component may write attributes that are not recorded (`dynamicAttrs`), so may each element that gets a prop of `Base`.
- An attribute of `Base` that uses a prop of `Base` (`{ "fromAttr" }`) gets the value that the outer component writes for that prop. It is omitted if the outer component does not pass the prop.
- ARIA properties are not merged.

Not supported yet:

- Content for a slot other than the default one (`<template #head>` in Vue, `slot="head"` in Astro) is not placed in `contents`. The place of such a slot is recorded as `{ "dynamic": true }` ([#5678](https://github.com/markuplint/markuplint/issues/5678)).
- If a part of a file declares a name that a component of the file has, such as the variable of an `{#each}` in Svelte (`{#each list as Item}`) or a parameter of a function, no tag with that name in the file gets a pretender, even outside that part ([#5679](https://github.com/markuplint/markuplint/issues/5679)). Use another name for the variable.

### Template scanner

The template scanner uses the `component-scanner` export of each parser package (e.g., `@markuplint/vue-parser/component-scanner`), so the code that scans a framework is in the package that parses it. Each one parses the file with its own MLAST parser. It extracts the root element, its attributes, the use of slots or children, and the source of the script blocks.

An attribute whose value is an expression, such as `:type` in Vue or `type={kind}` in Svelte and Astro, is recorded with its own name as `{ "expression": "code" }`, with the code as it is written. If the code is not available (`data-id="id-{kind}"`), it is `{ "dynamic": true }`. Event handlers and other directives are not recorded as attributes.

A template component is named after its file, in PascalCase. `button-group.vue` is `ButtonGroup`, and an `index` file gets the name of its directory. If the file name can't be made into a JavaScript identifier (`[id].vue`, `+page.svelte`, `Button.client.vue`), the component has no name. It gets a pretender only under the name that another file imports it by (`auto`) or registers it by (`globalComponents`).

In a Vue template, the name of an attribute is matched with a prop in camelCase. The prop `myLabel` gets its value from either `my-label` or `myLabel`, and a prop declared as `'my-label'` is the same prop. The same applies to an attribute that a Vue component writes on the component that it renders.

#### Props

The scanner gets the declared props from the script (`<script setup>` in Vue, the instance script in Svelte, the frontmatter in Astro). An attribute whose expression is just one of them is `{ "fromAttr": "label", "omitIfMissing": true }`:

- Vue: `:aria-label="label"` after `defineProps(['label'])`
- Svelte: `aria-label={label}` after `let { label } = $props()` or `export let label`
- Astro: `aria-label={label}` after `const { label } = Astro.props`

These are not supported yet ([#5680](https://github.com/markuplint/markuplint/issues/5680)): `props` in the Options API, a type that is not a literal (`defineProps<Props>()`), and a prop with a default value. If a Vue prop has the Boolean type and is not passed, its value is `false`, not `undefined`, so Vue renders the attribute with `"false"`. The scanner omits the attribute, because it does not resolve types.

`inheritAttrs` is set if the root element spreads the props (`{...rest}` from destructuring, `{...$$restProps}`, `{...Astro.props}`). In Vue, attributes fall through to the root element of a template with a single root, so it is set for those components unless they have `inheritAttrs: false`. `v-bind="$attrs"` on the root also sets it. A spread of anything else (`{...attrs}`, `v-bind="attrs"`) is `dynamicAttrs: true`. The props that the component declares are not passed on as attributes, so they are listed in `omitInheritedAttrs`.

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
      "slots": true,
      "attrs": [{ "name": "type", "value": "submit" }],
      "inheritAttrs": true
    }
  }
]
```

These are detected as slots:

- `<slot>` elements in Vue, Svelte, and Astro
- `{@render children()}` in Svelte 5

The element that directly wraps a slot, and what the component renders next to it, are recorded as in the JSX scanner (`slots` and `contents`).

### Import resolver

The import resolver extracts the import bindings of a component file, which connect the components used in it to the files that define them. It supports:

- Vue `<script setup>` (via `@markuplint/vue-parser/component-scanner`), and the normal `<script>` next to it
- Vue Options API `<script>` (when there is no `<script setup>`; only what is registered in `components: { ... }` is returned: imports, `() => import('./Item.vue')`, `require('./Item.vue')`, and members such as `ui.Item`)
- Svelte `<script>` (via `@markuplint/svelte-parser/component-scanner`; both the instance script and the module script are read, and a name of the instance hides that of the module)
- Astro frontmatter (via `@markuplint/astro-parser/component-scanner`)
- MDX ESM, in any part of the file (via `@markuplint/mdx-parser`; without it, or if the file has a syntax error, only the statements before the first other content are read, and one with an empty line in it is not)
- JS/TS/JSX/TSX (`.js`, `.jsx`, `.ts`, `.tsx`, `.mjs`, `.cjs`, `.mts`, `.cts`)

A dynamic import with a string literal specifier (`import('./path')`) is a binding with `type: 'dynamic'`. So is a variable whose value leads to an import or a `require()` (`const Item = ui.Item`). A template literal without substitutions is such a string too. Other template literals and variables are excluded.

A dynamic import gets the name that it is assigned to if its loader function is passed to a loader. Loaders are recognized by name: `lazy` (also `React.lazy`), `defineAsyncComponent`, `dynamic` (Next.js), and `loadable` and `Loadable` (react-loadable). Other names for a loader are recognized too:

- a renamed import (`import { lazy as l } from 'react'`)
- the default import of `next/dynamic` and `@loadable/component`, with any name
- a variable that a loader is assigned to (`const l = React.lazy`, `const { lazy: l } = React`, `const d = require('next/dynamic')`)

These give `localName: 'Item'` and `importedName: 'default'`:

- `const Item = lazy(() => import('./Item'))` (React)
- `const Item = defineAsyncComponent(() => import('./Item.vue'))` or `defineAsyncComponent({ loader: () => import('./Item.vue') })` (Vue)
- an entry `Item: defineAsyncComponent(...)` in `components` in Vue

These variations are supported as well:

- The loader function passes the `import()` as the first argument of another call (`lazy(() => delayForDemo(import('./Item')))`).
- The loader call is the first argument of another call (`const Item = memo(lazy(...))`).
- The `import()` is followed by `.then(m => m.X)`, `.then(({ X }) => X)` or `.then(m => ({ default: m.X }))`, which gives `importedName: 'X'`, or by `.then(m => m)`, which gives `'default'`. With a second argument (a rejection handler) in `.then`, or with a `.catch` after it, the import gets no name.
- An `async` loader function gets the module in its first statement and returns it in its second (`async () => { const m = await import('./Item'); return m; }`, or `return m.X`, `return { default: m.X }`).

A call that is not a loader has `localName: '*'`. Examples are `useMemo(() => import('./Item'), [])`, which holds a Promise and not a component, and your own helper functions.

An awaited import that is assigned to a variable gets the name of the variable without a loader:

| Code                                               | `localName` | `importedName` |
| -------------------------------------------------- | ----------- | -------------- |
| `const Item = (await import('./Item')).default`    | `'Item'`    | `'default'`    |
| `const { default: Item } = await import('./Item')` | `'Item'`    | `'default'`    |
| `const { X: Item } = await import('./Item')`       | `'Item'`    | `'X'`          |
| `const { X } = await import('./Item')`             | `'X'`       | `'X'`          |

The whole module assigned to a variable (`const ui = await import('./ui')`, or `await import('./ui').then(m => m)`) is a binding with `type: 'namespace'`, the name of the variable, and `importedName: '*'`, as `import * as ui from './ui'` is.

These have `localName: '*'` and `importedName: '*'` with `type: 'dynamic'`: a pattern that takes more than one export, a callback that does more than take one export, and `export default lazy(...)`. The import of the last one gets its name from the export table instead (see below).

`resolveBarrelExport` resolves a re-export of a barrel file. It returns the original source module of a named import from a directory with an index file (one level only).

### Components with the same name

When several scanned files declare components with the same name (e.g., two unrelated `Item` components that render different elements), each has its own entry in the generated pretenders. For each linted file, markuplint has to determine which one the file refers to.

`disambiguatePretenders` does this. markuplint calls it automatically when it resolves the config, so you don't usually call it yourself. It keeps the entry whose `filePath` and `localName` match the import of that name in the linted file:

- An import takes precedence over a component in the same file. A name that a function or a block declares takes precedence over both.
- In Vue, a component may refer to itself by its file name if there is no import. Svelte and Astro do not treat the file name as a reference to the file itself.
- The re-exports of an imported barrel file (`export { X } from`, `export * from`) are followed to the file that declares the component.
- A component loaded with `lazy(() => import('./b/Item'))` is matched to `b/Item`, as with a static `import`. This also works if one file exports the loader call (`export default lazy(() => import('./b/Item'))`, `export const Slow = lazy(...)`) and another file imports it by any name. The export table has the module that the call loads, and it is followed like a re-export.

A default export in JSX/TSX without a name is named after its file, so one file can have two components with the same name (`export const Button` and `export default () => …` in `Button.tsx`). Each entry from a JSX/TSX file has a `localName`, the name that it is declared with (`default` for such a default export). A default import uses the entry of the default export, and a named import uses the entry of the named export. A default export never matches a tag in its own file.

A name that the file imports from a package (installed or not, directly or through a re-export) is not a component of the project. All scanned components with that name are dropped for that file, even if there is only one. Otherwise a `Button` imported from a package would be linted as the project's own `Button`. To define a pretender for a component from a package, write the entry in the config by hand. An entry without a `filePath` is never changed.

Within a file, a component is the one that the name refers to there. If a file declares the name itself, a component of another file that only has the same name is not used for it. This applies to the files that are scanned and to the linted file. What declares a name:

- In JSX/TSX, a variable, a function, a class or a parameter that the tag refers to
- In MDX, a variable, a function or a class in an `export` statement. The expressions in the text are not read
- In Vue, a variable or a prop of `<script setup>`, and a component registered in the `components` option
- In Svelte and Astro, a variable or a prop of the script, and a name that the template declares (`{#each icons as Icon}`, `{icons.map(Icon => <Icon />)}`)

What a tag with such a name is depends on the value:

- A component of the same JSX/TSX file that the scanner can analyze is used for the tags of that file.
- If the value leads to an import, the tag is that component. `const Icon = ui.Icon` and `const Icon = require('./Icon.vue').default` are followed, and so is a function that loads the component in the `components` option (`components: { Icon: () => import('./Icon.vue') }`).
- Otherwise, markuplint doesn't know what the tag renders and no pretender is used. Examples are `const Icon = icons[kind]`, a call (`withTheme(Base)`, `memo(Base)`, `shallowRef(Base)`, `$derived(Base)`), and in Vue, Svelte and Astro a variable that the template or the user of the component can set (`let Icon = Base`, `export let Icon = Base`).

If the names of the registered components can't be read (`components: { ...all }`), the name of the tag alone decides, as for a name that the file does not declare.

A pretender applies to all the tags of a file with its name. If a parameter or an `{#each}` declares the name for a part of the file, no pretender is used for the tags outside that part either, even if the file imports the name.

An entry with a `filePath` that you write by hand is treated like a scanned one. To use it for a name that a file declares itself, leave out the `filePath`.

Programs that keep running and resolve pretenders again after files are edited (watch mode, editor extensions) must call [`clearPretenderCaches()`](#clearpretendercaches) after each edit. Otherwise changes such as a renamed export or a new alias in the `tsconfig.json` or the Vite config have no effect until the process ends.

## API

### `scan(files, options)`

Scans files of any supported framework. It selects the scanner by file extension, runs both scanners in parallel, and returns the merged and sorted results.

```ts
import { scan } from '@markuplint/pretenders';

const pretenders = await scan([
  '/absolute/path/to/Button.tsx',
  '/absolute/path/to/Card.vue',
  '/absolute/path/to/Alert.svelte',
]);
```

#### Parameters

| Parameter                      | Type                 | Description                                                                                                                                                                                                                                         |
| ------------------------------ | -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `files`                        | `readonly string[]`  | Absolute file paths to scan                                                                                                                                                                                                                         |
| `options.ignoreComponentNames` | `readonly string[]`  | Component names to exclude from results (in a Vue, Svelte or Astro file, names are converted to PascalCase: `base-button` is `BaseButton`)                                                                                                          |
| `options.followImports`        | `boolean`            | Whether the JSX scanner also scans the files that the given JS/TS files import, by a relative path, the name of a workspace package, or an alias of `paths` (default `true`; `autoScan` passes `false` to keep its own depth limit)                 |
| `options.dependencies`         | `Set<string>`        | A set to which the scan adds the files that its result depends on (see [Dependencies](#dependencies))                                                                                                                                               |
| `options.entry`                | `PretenderScanEntry` | The file being linted, `{ filePath: string; bindings: readonly ImportBinding[] }` (`filePath` is absolute). The names that it gives to imported components are added as pretenders. `autoScan` passes it. A `scan` of a fixed set of files has none |

### `jsxScanner(files, options)`

Scans JSX/TSX files with native code (see [Platforms](#platforms)).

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

| Parameter                        | Type                                                             | Description                                                                         |
| -------------------------------- | ---------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `files`                          | `readonly string[]`                                              | Absolute file paths to scan                                                         |
| `options.cwd`                    | `string`                                                         | Current working directory                                                           |
| `options.asFragment`             | `readonly (RegExp \| string)[]`                                  | Patterns for components treated as transparent fragments                            |
| `options.ignoreComponentNames`   | `readonly string[]`                                              | Component names to ignore (converted to PascalCase for a Vue, Svelte or Astro file) |
| `options.taggedStylingComponent` | `readonly (RegExp \| string)[]`                                  | Patterns for styled-components tagged template expressions                          |
| `options.extendingWrapper`       | `readonly (string \| RegExp \| ExtendingWrapperCallerOptions)[]` | Patterns for HOC/wrapper components                                                 |

### `templateScanner(files, options)`

Scans Vue, Svelte, and Astro component files with the parsers of markuplint (MLAST).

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

| Parameter                      | Type                | Description                                                                                                                                |
| ------------------------------ | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `files`                        | `readonly string[]` | Absolute file paths to scan                                                                                                                |
| `options.cwd`                  | `string`            | Current working directory (for relative paths)                                                                                             |
| `options.ignoreComponentNames` | `readonly string[]` | Component names to exclude from results (in a Vue, Svelte or Astro file, names are converted to PascalCase: `base-button` is `BaseButton`) |

### `analyzeImports(filePath, source)`

Extracts the import bindings of a component file. The framework is detected from the file extension. For `.vue`, `.svelte`, `.astro`, and `.mdx`, the script, the frontmatter or the ESM is extracted first. If the code has a syntax error, the bindings of the statements without one are still found. In MDX, those after the first content are then not found.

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

`Promise<ImportAnalysisResult | null>`: the import bindings, or `null` if the framework is not supported.

### `resolveComponentImport(componentName, bindings, filePath?)`

Resolves the name of a component used in a template to its import binding. A name is looked up as it is. If it is in kebab-case, it is also looked up in PascalCase (e.g., `<my-button>` resolves to `MyButton`).

If you pass the path of a Vue file, the name is looked up as Vue does it: as written, then in camelCase, then in camelCase with a capital initial. `<my-button>`, `<myButton>` and `<MyButton>` resolve to the binding `MyButton`, and `<my-button>` and `<myButton>` resolve to `myButton`.

```ts
import { resolveComponentImport } from '@markuplint/pretenders';

const binding = resolveComponentImport('my-button', bindings, 'App.vue');
// binding: { localName: 'MyButton', importedName: 'default', source: './components/MyButton.vue', type: 'default' }
```

#### Parameters

| Parameter       | Type                       | Description                                                                 |
| --------------- | -------------------------- | --------------------------------------------------------------------------- |
| `componentName` | `string`                   | Component name as used in the template                                      |
| `bindings`      | `readonly ImportBinding[]` | Import bindings from `analyzeImports`                                       |
| `filePath`      | `string` (optional)        | The file that has the template. Names in a Vue file are looked up as in Vue |

#### Returns

`ImportBinding | undefined`: the matching binding, or `undefined` if there is none.

### `resolveBarrelExport(specifier, importedName, importerPath)`

Resolves a re-export of a barrel file (`index.ts`/`index.js`) to the path of the original source module. It supports only relative specifiers and one level of barrel files.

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

`string | null`: the relative source path from the barrel file, or `null` if the file is not a barrel or the name is not found.

### `disambiguatePretenders(pretenders, options)`

Takes a list of pretenders and the linted file. If several entries have the same selector, it keeps the one that the file refers to. It drops all the entries, even a single one, for a name that the file imports from a package or declares itself (see [Components with the same name](#components-with-the-same-name)). Entries without a `filePath`, or whose `selector` isn't a plain identifier, are never changed. markuplint calls this automatically when it resolves the config.

```ts
import { disambiguatePretenders } from '@markuplint/pretenders';

const resolved = await disambiguatePretenders(pretenders, {
  filePath: '/absolute/path/to/Page.tsx',
  sourceCode: source,
});
```

#### Parameters

| Parameter              | Type                   | Description                                                                                                                                                   |
| ---------------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pretenders`           | `readonly Pretender[]` | The resolved list of pretenders. The path in each `filePath` must be absolute. An entry with a relative path is not dropped for a name that the file declares |
| `options.filePath`     | `string`               | Absolute path of the file being linted                                                                                                                        |
| `options.sourceCode`   | `string`               | Full source text of the file being linted                                                                                                                     |
| `options.dependencies` | `Set<string>`          | A set to which the config files used to resolve imports are added (see [Dependencies](#dependencies))                                                         |
| `options.cwd`          | `string`               | The project root. Set it when the project itself is under a `node_modules` directory                                                                          |

#### Returns

`Promise<readonly Pretender[]>`: the list with only the entries that the file refers to, or `pretenders` itself if there was nothing to resolve or nothing could be confirmed.

### `autoScan(entryAbsPath, sourceCode, options)`

Resolves the pretenders for one linted file. It follows the imports of the file breadth-first and scans the collected files together. The files can have different extensions: a `.tsx` file can import a `.vue` file and vice versa. This function implements the `pretenders.auto` option. markuplint calls it automatically when it resolves the config, so you don't usually call it yourself.

```ts
import { autoScan } from '@markuplint/pretenders';

const pretenders = await autoScan('/absolute/path/to/Page.tsx', sourceCode);
```

#### Parameters

| Parameter                  | Type               | Description                                                                                                                                                                                                                                                                                                    |
| -------------------------- | ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `entryAbsPath`             | `string`           | Absolute path of the file being linted                                                                                                                                                                                                                                                                         |
| `sourceCode`               | `string`           | The entry file's current text (may be unsaved editor content)                                                                                                                                                                                                                                                  |
| `options.depth`            | `number`           | How many imports in a row are followed from the entry file; `0` scans only that file (default `8`)                                                                                                                                                                                                             |
| `options.dependencies`     | `Set<string>`      | A set to which the files that the result depends on are added, including the entry file and also when the result is cached (see [Dependencies](#dependencies))                                                                                                                                                 |
| `options.globalComponents` | `GlobalComponents` | The global components of a Vue app (see [`readGlobalComponents`](#readglobalcomponentsfiles-options)). `scan` and `disambiguatePretenders` have this option too. `scan` has no linted file, so it uses them only to find what the scanned components render, and gives no pretender under the registered names |

#### Returns

`Promise<Pretender[]>`: the pretenders for the entry file and the files that it imports.

The result of the last entry file is cached. It is used again when the path, `sourceCode`, `options.depth` and `options.globalComponents` are the same. The modification time is not used, because unsaved content in an editor has none.

Files in `node_modules` are not followed, and circular imports are handled. In a JS/TS file, and in the ESM of an MDX entry file, re-exports (`export ... from`, except type-only ones) are followed like imports, so the files that a barrel file re-exports from are also found. The depth limit applies to every file type. In JSX/TSX files too, no import is followed beyond the collected files.

### `readGlobalComponents(files, options)`

Reads which components are registered for a whole Vue app. Pass the result to `scan`, `autoScan` and `disambiguatePretenders` as `options.globalComponents`. These functions implement the `pretenders.globalComponents` option together with `scanGlobalComponents`.

```ts
import { autoScan, readGlobalComponents, scanGlobalComponents } from '@markuplint/pretenders';

const globalComponents = readGlobalComponents(['/absolute/path/to/main.ts']);

// With the components that the file imports
const pretenders = await autoScan('/absolute/path/to/Page.vue', sourceCode, { globalComponents });

// Only the global components
const globals = await scanGlobalComponents('/absolute/path/to/Page.vue', sourceCode, globalComponents);
```

`options.dependencies` of both functions is described in [Dependencies](#dependencies). `options.cwd` of `readGlobalComponents` is the project root (default: the working directory).

### Dependencies

`scan`, `autoScan`, `disambiguatePretenders`, `readGlobalComponents` and `scanGlobalComponents` have an optional `dependencies` set. They add to it the absolute paths of the files that their result depends on, normalized with `/`. A program with a watch mode can watch these files to know when to resolve the pretenders again. The set gets:

- the files passed to the scan
- the JS/TS files that they import, and those that these import: by a relative path, by the name of a workspace package (a package that is linked into `node_modules` is recorded by its real path), or by an [alias](#path-aliases)
- the files used to resolve an imported component (barrel files and the files that they re-export from)
- the files passed to `readGlobalComponents`, and the files of the global components that the scanned files use
- the `tsconfig.json` or `jsconfig.json` used to resolve the imports, the projects that it references, and the configs that these `extends`
- the nearest Vite config

It does not get:

- declaration files, except those passed to `readGlobalComponents`, and anything under `node_modules`. This includes the `.ts` and `.tsx` source of an installed package, which a plain `scan()` scans and `autoScan` does not
- files that do not exist yet (a candidate for an import, a nearer `tsconfig.json` or Vite config, a new match of a glob)

### `clearPretenderCaches()`

Clears the caches used to resolve imports and exports (module resolution, export tables, parsed files, `autoScan` results). These caches never expire. A program that keeps running and resolves pretenders again after files are edited (watch mode, an editor extension) must call this after each edit to a file in the `dependencies`. Otherwise changes such as a renamed export or a new alias in the `tsconfig.json` or the Vite config have no effect until the process ends.

```ts
import { clearPretenderCaches } from '@markuplint/pretenders';

clearPretenderCaches();
```
