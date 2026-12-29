---
name: framework-parsers
metadata:
  internal: true
description: >
  Create and maintain framework parser and spec packages for markuplint —
  package types, naming, and the architectural constraints that break the
  build or runtime contracts when violated. Use when adding or modifying any
  @markuplint/*-parser or @markuplint/*-spec package. Trigger keywords: new
  parser, template engine parser, framework parser, spec package,
  ExtendedSpec, ignoreTags, component-scanner.
---

# framework-parsers

Create and maintain framework parser and spec packages for markuplint.

## Architecture

The parser hierarchy, extension points, and design rationale are documented in the `Parser` class JSDoc in `packages/@markuplint/parser-utils/src/parser.ts`. Read it before extending. For concrete patterns, read an existing sibling package (template engine: `ejs-parser`; full framework: `astro-parser`; spec: `react-spec`) — new packages follow the sibling's structure.

## Package types and naming

- `@markuplint/<lang>-parser` — parser package. Two kinds:
  - **Template engine parsers** extend `HtmlParser` and configure only `ignoreTags`.
  - **Full framework parsers** extend `Parser` and implement `tokenize()`, `nodeize()`, `visitAttr()`, `detectElementType()`, delegating tokenization to the framework's own parser library. `jsx-parser` is the exception: its parser is our own, in Rust (`crates/markuplint-jsx-parser`, on Oxc), and gives the final list of nodes, so the package has no `nodeize()` and no `visitAttr()`. A change to how JSX is read is made there (`crates/CLAUDE.md`). `tagged-template-literal-parser` finds its templates with the same crate (`templates.rs`), and gives each to `HtmlParser`.
- `@markuplint/<lang>-spec` — spec package exporting an `ExtendedSpec` object (global attributes + per-element overrides).

## Rules (constraints — violations break the build or runtime contracts)

1. **Template parsers must only configure `ignoreTags`** — never override `tokenize()` or `nodeize()`. When the patterns of a tag cannot tell where a block ends, give its `findBlocks`.
2. **Full parsers must delegate tokenization to an external parser library** — never implement framework parsing from scratch.
3. **Spec packages must only export an `ExtendedSpec` object** — no parsing logic.
4. **Use `potentialName` for attribute mapping** — it tells markuplint which standard HTML attribute a framework attribute corresponds to.
5. **Test with `nodeListToDebugMaps`** — the standard assertion pattern across all parsers.
6. **Parsers for formats that define components in the template file (vue, svelte, astro) must ship a `component-scanner` subpath export** (`"./component-scanner"` in `package.json` `exports`) — `@markuplint/pretenders` dynamically imports it at runtime for auto scan. Without it, the framework's components are not detected. `jsx-parser` and `pug-parser` ship none: their components are not declared in the template file.
7. **Never import from `@markuplint/pretenders` inside component-scanner** — define local types structurally compatible with its `ComponentScanner` interface. Importing pretenders creates a circular dependency in the lerna build graph.
8. **Markup that the framework's compiler rejects or removes, but that the parser can still read, is a non-fatal parse error, not a thrown `ParserError`** — return `parseErrors` from `tokenize()` with a code of `MLASTFrameworkParseErrorCode` (`@markuplint/ml-ast`), and list the code in the `parse-error` page of the migration guide (both languages). The channel is off until the user sets `severity.parseError`, and a thrown error stops every rule for the file. `parse-error-code-sync.spec.ts` compares only parse5's codes, so a framework code is not covered by it.
9. **Where an element is output is the framework's, so the spec says it, not the parser** — an element that the framework moves elsewhere (`movedToHead` of `ExtendedSpec`) is declared in the `-spec` package. A parser shared by several frameworks (`jsx-parser` serves React, SolidJS and Qwik) must not turn it into a PSBlock, which would hide it from every framework that outputs it where it is written. A parser may make a block of an element that its own framework's compiler removes whatever the spec (Vue's `<style>` and `<script>` in a template).
10. **A parser for a framework whose `<slot>` is the placeholder of a component declares `slotElement: 'framework'`** (`MLParser#slotElement` of `@markuplint/ml-ast`: vue, svelte and astro do). Without it `@markuplint/ml-core` reads the `slot` in a declarative shadow root (`<template shadowrootmode>`) of the file as the HTML `slot` element and computes which nodes it takes, so the rules report on what the framework renders differently. It is the parser that says it, not a `-spec` package: a file is read by its parser whatever the configuration `specs` is, and astro has no spec package. A parser shared by several frameworks (`jsx-parser`) or a template engine's does not declare it.
11. **A parser for a framework that creates a `template` element in the tree and appends its children to it declares `templateContent: 'in-place'`** (`MLParser#templateContent` of `@markuplint/ml-ast`: vue does). Without it a `template` of the file is the HTML `template` element whose content is a tree of its own, so the rules do not read the content where it is written, unless the configuration names the `-spec` package that says the same. A parser shared by several frameworks (`jsx-parser`: React creates it in place, SolidJS and Qwik compile it into an HTML string) leaves it to the spec of the framework (`@markuplint/react-spec`). A framework that puts the children in the `content` (svelte) or renders HTML for the browser to parse (astro, pug, a template engine) keeps the default.
12. **An attribute of an element that decides whether the framework renders it (Vue's `v-if`, `v-else-if`, `v-else` and `v-for`) is not a block: the element carries the behavior (`MLASTElement#blockBehavior`) and stays an element**, as it has to for its attributes to be validated. `conditionalChildNodes()` does not enumerate it; what asks whether a node may be left out (`mayBeLeftOut` of `@markuplint/ml-core`, such as the accessible name) reads it. When an element has `v-if` and `v-for`, it carries the conditional one.
13. **A parser for a framework whose components can be used in an `svg` overrides `detectFragmentNamespace()`** (vue, svelte and astro do; `jsx-parser` does the same in Rust). Without it the elements that only SVG has are HTML at the root of a component. What is rendered in a place that the source does not tell is told by `rendersElsewhere()`.
14. **An element whose name a string gives (`<component is="p">`) has that name as `nodeName`, and what the tag has as `writtenName`** (`valueName` of `visitElement()`). What asks how the compiler reads the tag asks `writtenName`, or `rawName` of an `MLElement`. A parser of a language whose markup the browser's HTML parser reads as written gives each element to `renameAsHTMLParser()`, which makes `<image>` an `img` (`renamedFrom`), as a parser built on `HtmlParser` does by itself.
15. **A parser for a language in which what is written in a component is its prop `children` declares `hasChildrenProp: true`** (`MLParser#hasChildrenProp` of `@markuplint/ml-ast`: jsx, mdx and svelte do). An attribute or a spread can give the children there, so `@markuplint/ml-core` does not take a component that is written without any for an empty one. A language with slots of its own (vue, astro) does not declare it.
