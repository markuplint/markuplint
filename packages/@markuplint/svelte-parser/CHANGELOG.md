# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

# [5.12.0](https://github.com/markuplint/markuplint/compare/v5.11.0...v5.12.0) (2027-01-01)

### Bug Fixes

* **svelte-parser:** decode the attribute values of a scanned component ([8c46a03](https://github.com/markuplint/markuplint/commit/8c46a03e7457dc7155ab2bcd413ef8f3f566432d))
* **svelte-parser:** end an attribute value where the compiler ends it ([628c116](https://github.com/markuplint/markuplint/commit/628c116e94e29b2bb86b93ff2e9047616fc16345)), closes [#5609](https://github.com/markuplint/markuplint/issues/5609)
* **svelte-parser:** give both scripts of a component to the import resolver ([fbaedd3](https://github.com/markuplint/markuplint/commit/fbaedd39fd4acea6cd8080d7d6c1834fd3e05571))
* **svelte-parser:** limit how many snippets a scan puts in place of the tags that call them ([20ba205](https://github.com/markuplint/markuplint/commit/20ba205f6f4e94305d7f6be19f2a958ff0acb8a8))
* **svelte-parser:** read `<svelte:element>` and dynamic components as elements ([38fe7ff](https://github.com/markuplint/markuplint/commit/38fe7ff9e88b17c59b2d6200fff0bcd6891ac44f))
* **svelte-parser:** read every tag of a block, and the elements after an `{#if}` in `{:else}` ([7e2bacb](https://github.com/markuplint/markuplint/commit/7e2bacba57047cb521bd2c7085348d1bf12447cf))
* **svelte-parser:** read no attribute from a comment in a tag ([fb22de1](https://github.com/markuplint/markuplint/commit/fb22de1e5c31503bd79958d35104cf51e922b811))
* **svelte-parser:** read the SVG at a root, a name in a string, and a doctype ([499f34d](https://github.com/markuplint/markuplint/commit/499f34d4ec4659ae3184145c34135a017c14f453))
* **svelte-parser:** tell a tag that renders no element, or nothing ([005e5ac](https://github.com/markuplint/markuplint/commit/005e5acf320dca2a3edfaab586ff0ac7d8436091))

### Features

* **svelte-parser:** read the text as the compiler of Svelte writes it ([b9f9732](https://github.com/markuplint/markuplint/commit/b9f973243b2fae29f0946aeea2747a53427f5e8c))
* **svelte-parser:** tell the names that a template declares ([564383c](https://github.com/markuplint/markuplint/commit/564383c89bda9498598cdfbd234d9d39f54dded0))


# [5.11.0](https://github.com/markuplint/markuplint/compare/v5.10.0...v5.11.0) (2026-12-19)

**Note:** Version bump only for package @markuplint/svelte-parser





# [5.10.0](https://github.com/markuplint/markuplint/compare/v5.9.0...v5.10.0) (2026-12-17)

**Note:** Version bump only for package @markuplint/svelte-parser





# [5.9.0](https://github.com/markuplint/markuplint/compare/v5.8.0...v5.9.0) (2026-12-07)

**Note:** Version bump only for package @markuplint/svelte-parser





# [5.8.0](https://github.com/markuplint/markuplint/compare/v5.7.0...v5.8.0) (2026-12-02)

**Note:** Version bump only for package @markuplint/svelte-parser





# [5.7.0](https://github.com/markuplint/markuplint/compare/v5.6.1...v5.7.0) (2026-11-30)

### Bug Fixes

* follow foreignObject only in JSX, MDX and Svelte ([81531d7](https://github.com/markuplint/markuplint/commit/81531d72b56e5d3db8d14be8989ae6e02e77acc5))
* give the component scanners the encoding of an annotation-xml ([064d75e](https://github.com/markuplint/markuplint/commit/064d75e24c42119cc83d78a4acca7c89c31d1ec9))
* **svelte-parser:** follow the integration points of the HTML parser ([f1a8215](https://github.com/markuplint/markuplint/commit/f1a8215370e9c893f105c28f6f638b0a4c4ba862))
* **svelte-parser:** hand over the text as the compiler of Svelte reads it ([6179f3a](https://github.com/markuplint/markuplint/commit/6179f3a0f77daa6c01863470e3c6f3fb4e13e436))


## [5.6.1](https://github.com/markuplint/markuplint/compare/v5.6.0...v5.6.1) (2026-11-13)

**Note:** Version bump only for package @markuplint/svelte-parser





# [5.6.0](https://github.com/markuplint/markuplint/compare/v5.5.0...v5.6.0) (2026-11-12)

### Features

* **svelte-parser:** declare that slot is the placeholder of the framework ([47d05dc](https://github.com/markuplint/markuplint/commit/47d05dc73500c2b2e8a60f65a708acf252504678))


# [5.5.0](https://github.com/markuplint/markuplint/compare/v5.4.0...v5.5.0) (2026-11-10)

### Bug Fixes

* **svelte-parser:** keep only the top-level style out of the markup ([26a2761](https://github.com/markuplint/markuplint/commit/26a276177f659f70cc9d585cbede21b60a390cd9))
* **svelte-parser:** mask a leading BOM ([0e712ab](https://github.com/markuplint/markuplint/commit/0e712abecdc27b89fa1206e98f91a1baf7dd070f)), closes [#4488](https://github.com/markuplint/markuplint/issues/4488)
* **svelte-parser:** parse `<style` in attributes and expressions as text ([285bed7](https://github.com/markuplint/markuplint/commit/285bed7fd8a501a20c9b76746ed46421ec97d562)), closes [#4498](https://github.com/markuplint/markuplint/issues/4498)

### Features

* **svelte-parser:** read a quoted expression and an attachment as Svelte does ([c274bef](https://github.com/markuplint/markuplint/commit/c274bef110ebf2df85efe58c18274503821a9fdb))


# [5.4.0](https://github.com/markuplint/markuplint/compare/v5.3.0...v5.4.0) (2026-10-29)

**Note:** Version bump only for package @markuplint/svelte-parser





# [5.3.0](https://github.com/markuplint/markuplint/compare/v5.2.0...v5.3.0) (2026-10-21)

### Bug Fixes

* make published packages loadable from require() and put types first ([723106f](https://github.com/markuplint/markuplint/commit/723106f51aac4e60dc02db2c1a894617368b0253)), closes [#4198](https://github.com/markuplint/markuplint/issues/4198)
* **svelte-parser:** do not report a root that is neither a component nor an element ([b8b78e5](https://github.com/markuplint/markuplint/commit/b8b78e52ebf8f0b4d22f72e4ae65b9cbe4026d5b))
* **svelte-parser:** read the content of the shorthand await block and cut the clauses in place ([481b3b4](https://github.com/markuplint/markuplint/commit/481b3b48a1867f1050540993988a3367aa58385a)), closes [#await](https://github.com/markuplint/markuplint/issues/await)

### Features

* **parser-utils:** let a parser say how an attribute name gets into the DOM ([abd81e5](https://github.com/markuplint/markuplint/commit/abd81e5d20f4ffeb0ba878e77fd4122c1a803a9f))
* **svelte-parser:** report the await blocks of the template from the component scanner ([4185f5f](https://github.com/markuplint/markuplint/commit/4185f5f4a62f399fb46d7045ccf965a311bc6555)), closes [#await](https://github.com/markuplint/markuplint/issues/await)


# [5.2.0](https://github.com/markuplint/markuplint/compare/v5.1.1...v5.2.0) (2026-10-13)

### Bug Fixes

- use caret ranges for third-party dependencies of published packages ([5fb5d2e](https://github.com/markuplint/markuplint/commit/5fb5d2ee81eaeea45fe7256a40dd41c95ff0d672))

### Features

- **svelte-parser:** report the namespace of a slot wrapper ([557503d](https://github.com/markuplint/markuplint/commit/557503d1fd6ddccf5e2e9bf864b8ab07e7d3c7e6))

## [5.1.1](https://github.com/markuplint/markuplint/compare/v5.1.0...v5.1.1) (2026-10-09)

**Note:** Version bump only for package @markuplint/svelte-parser

# [5.1.0](https://github.com/markuplint/markuplint/compare/v5.0.1...v5.1.0) (2026-10-08)

### Bug Fixes

- **svelte-parser:** treat only known prefixes as directives in the scanned attributes ([c75b999](https://github.com/markuplint/markuplint/commit/c75b999c4aa30aae73777eeec37f45a989c10c58)), closes [#4058](https://github.com/markuplint/markuplint/issues/4058)

### Features

- **svelte-parser:** report an attribute with an expression value as dynamic ([f30ffdd](https://github.com/markuplint/markuplint/commit/f30ffdd2771c2e21ff2791f6537646f015f5dcf8)), closes [#4058](https://github.com/markuplint/markuplint/issues/4058)
- **svelte-parser:** report the expression of a dynamic attribute and the spreads of the root ([8496c6e](https://github.com/markuplint/markuplint/commit/8496c6e8079ce8393caa658eef6aad7c5c93c521))
- **svelte-parser:** report the slot wrappers and the direct children of the root ([edfa78e](https://github.com/markuplint/markuplint/commit/edfa78eb90e3d3fc64020c32e38f479073760ebb)), closes [#4054](https://github.com/markuplint/markuplint/issues/4054)

## [5.0.1](https://github.com/markuplint/markuplint/compare/v5.0.0...v5.0.1) (2026-09-22)

**Note:** Version bump only for package @markuplint/svelte-parser

# [5.0.0](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.7...v5.0.0) (2026-09-11)

**Note:** Version bump only for package @markuplint/svelte-parser

# [5.0.0-rc.7](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.6...v5.0.0-rc.7) (2026-08-31)

**Note:** Version bump only for package @markuplint/svelte-parser

# [5.0.0-rc.6](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.5...v5.0.0-rc.6) (2026-08-30)

**Note:** Version bump only for package @markuplint/svelte-parser

# [5.0.0-rc.5](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.4...v5.0.0-rc.5) (2026-08-28)

**Note:** Version bump only for package @markuplint/svelte-parser

# [5.0.0-rc.4](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.3...v5.0.0-rc.4) (2026-04-19)

**Note:** Version bump only for package @markuplint/svelte-parser

# [5.0.0-rc.3](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.2...v5.0.0-rc.3) (2026-04-19)

**Note:** Version bump only for package @markuplint/svelte-parser

# [5.0.0-rc.2](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.1...v5.0.0-rc.2) (2026-04-15)

**Note:** Version bump only for package @markuplint/svelte-parser

# [5.0.0-rc.1](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.0...v5.0.0-rc.1) (2026-03-27)

- feat!: adapt framework parsers to UUID-based node references ([6d543b8](https://github.com/markuplint/markuplint/commit/6d543b8c11506fe113d0ceeae3526f552f4ee26d))

### Features

- **svelte-parser:** add component-scanner subpath export for pretenders auto scan ([fc8db17](https://github.com/markuplint/markuplint/commit/fc8db17ec40af73911d52ec9b03ca9143b115315))

### BREAKING CHANGES

- Parser output no longer contains parentNode/pairNode
  object references. Use parentNodeUuid/pairNodeUuid string fields instead.

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>

# [5.0.0-rc.0](https://github.com/markuplint/markuplint/compare/v5.0.0-alpha.3...v5.0.0-rc.0) (2026-03-12)

**Note:** Version bump only for package @markuplint/svelte-parser

# [5.0.0-alpha.3](https://github.com/markuplint/markuplint/compare/v5.0.0-alpha.2...v5.0.0-alpha.3) (2026-02-26)

**Note:** Version bump only for package @markuplint/svelte-parser

# [5.0.0-alpha.2](https://github.com/markuplint/markuplint/compare/v5.0.0-alpha.1...v5.0.0-alpha.2) (2026-02-23)

**Note:** Version bump only for package @markuplint/svelte-parser

# [5.0.0-alpha.1](https://github.com/markuplint/markuplint/compare/v5.0.0-alpha.0...v5.0.0-alpha.1) (2026-02-22)

**Note:** Version bump only for package @markuplint/svelte-parser

# [5.0.0-alpha.0](https://github.com/markuplint/markuplint/compare/v4.14.1...v5.0.0-alpha.0) (2026-02-20)

### Bug Fixes

- disable unicorn/no-array-sort rule and fix no-immediate-mutation ([bf76be2](https://github.com/markuplint/markuplint/commit/bf76be26478aa2a03528f9182cb11d123b44db44))
- **ml-core:** improve detection of namespace ([5b507ad](https://github.com/markuplint/markuplint/commit/5b507ad7c19c5015b8ce587845d901e31dfa6518))
- **svelte-parser:** map IDL attribute names to content attribute names ([3e5006f](https://github.com/markuplint/markuplint/commit/3e5006f2b9f6dd5ca3af3c8727439d9ab04d696b))

- refactor(svelte-parser)!: use blockBehavior and simplified tokens ([7342981](https://github.com/markuplint/markuplint/commit/734298138b1d56685499415db397be7136fcb75d))

### BREAKING CHANGES

- Replace conditionalType with blockBehavior objects
  containing type and expression fields. Update token property
  access from startOffset to offset in parse-block.ts.

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>

## [4.7.13](https://github.com/markuplint/markuplint/compare/@markuplint/svelte-parser@4.7.12...@markuplint/svelte-parser@4.7.13) (2026-02-10)

**Note:** Version bump only for package @markuplint/svelte-parser

## [4.7.12](https://github.com/markuplint/markuplint/compare/@markuplint/svelte-parser@4.7.11...@markuplint/svelte-parser@4.7.12) (2025-11-05)

**Note:** Version bump only for package @markuplint/svelte-parser

## [4.7.11](https://github.com/markuplint/markuplint/compare/@markuplint/svelte-parser@4.7.10...@markuplint/svelte-parser@4.7.11) (2025-08-24)

**Note:** Version bump only for package @markuplint/svelte-parser

## [4.7.10](https://github.com/markuplint/markuplint/compare/@markuplint/svelte-parser@4.7.9...@markuplint/svelte-parser@4.7.10) (2025-08-13)

### Bug Fixes

- ensure that each `clean` command correctly removes build files ([110b78e](https://github.com/markuplint/markuplint/commit/110b78e85379d29a84ca68325127344a87a570b6))

## [4.7.9](https://github.com/markuplint/markuplint/compare/@markuplint/svelte-parser@4.7.8...@markuplint/svelte-parser@4.7.9) (2025-04-13)

**Note:** Version bump only for package @markuplint/svelte-parser

## [4.7.8](https://github.com/markuplint/markuplint/compare/@markuplint/svelte-parser@4.7.7...@markuplint/svelte-parser@4.7.8) (2025-03-09)

### Bug Fixes

- **svelte-parser:** handle script tag with lang attribute in svelte parser ([c4986a4](https://github.com/markuplint/markuplint/commit/c4986a4f961816826fc0cae6278d046fa92ef86c)), closes [#2505](https://github.com/markuplint/markuplint/issues/2505)

## [4.7.7](https://github.com/markuplint/markuplint/compare/@markuplint/svelte-parser@4.7.6...@markuplint/svelte-parser@4.7.7) (2025-02-27)

**Note:** Version bump only for package @markuplint/svelte-parser

## [4.7.6](https://github.com/markuplint/markuplint/compare/@markuplint/svelte-parser@4.7.5...@markuplint/svelte-parser@4.7.6) (2025-02-11)

**Note:** Version bump only for package @markuplint/svelte-parser

## [4.7.5](https://github.com/markuplint/markuplint/compare/@markuplint/svelte-parser@4.7.4...@markuplint/svelte-parser@4.7.5) (2025-02-04)

**Note:** Version bump only for package @markuplint/svelte-parser

## [4.7.4](https://github.com/markuplint/markuplint/compare/@markuplint/svelte-parser@4.7.3...@markuplint/svelte-parser@4.7.4) (2024-12-04)

**Note:** Version bump only for package @markuplint/svelte-parser

## [4.7.3](https://github.com/markuplint/markuplint/compare/@markuplint/svelte-parser@4.7.2...@markuplint/svelte-parser@4.7.3) (2024-11-17)

**Note:** Version bump only for package @markuplint/svelte-parser

## [4.7.2](https://github.com/markuplint/markuplint/compare/@markuplint/svelte-parser@4.7.1...@markuplint/svelte-parser@4.7.2) (2024-10-31)

**Note:** Version bump only for package @markuplint/svelte-parser

## [4.7.1](https://github.com/markuplint/markuplint/compare/@markuplint/svelte-parser@4.7.0...@markuplint/svelte-parser@4.7.1) (2024-10-28)

**Note:** Version bump only for package @markuplint/svelte-parser

# [4.7.0](https://github.com/markuplint/markuplint/compare/@markuplint/svelte-parser@4.6.9...@markuplint/svelte-parser@4.7.0) (2024-10-27)

### Features

- **svelte-parser:** use new modern parser of Svelte ([3967060](https://github.com/markuplint/markuplint/commit/3967060a437af78515d5cfb8ec54905e9680ac7e))

## [4.6.9](https://github.com/markuplint/markuplint/compare/@markuplint/svelte-parser@4.6.8...@markuplint/svelte-parser@4.6.9) (2024-10-15)

**Note:** Version bump only for package @markuplint/svelte-parser

## [4.6.8](https://github.com/markuplint/markuplint/compare/@markuplint/svelte-parser@4.6.7...@markuplint/svelte-parser@4.6.8) (2024-10-14)

**Note:** Version bump only for package @markuplint/svelte-parser

## [4.6.7](https://github.com/markuplint/markuplint/compare/@markuplint/svelte-parser@4.6.6...@markuplint/svelte-parser@4.6.7) (2024-09-23)

**Note:** Version bump only for package @markuplint/svelte-parser

## [4.6.6](https://github.com/markuplint/markuplint/compare/@markuplint/svelte-parser@4.6.5...@markuplint/svelte-parser@4.6.6) (2024-09-02)

**Note:** Version bump only for package @markuplint/svelte-parser

## [4.6.5](https://github.com/markuplint/markuplint/compare/@markuplint/svelte-parser@4.6.4...@markuplint/svelte-parser@4.6.5) (2024-06-25)

**Note:** Version bump only for package @markuplint/svelte-parser

## [4.6.4](https://github.com/markuplint/markuplint/compare/@markuplint/svelte-parser@4.6.3...@markuplint/svelte-parser@4.6.4) (2024-06-09)

### Bug Fixes

- fix to export type files ([eff4bbf](https://github.com/markuplint/markuplint/commit/eff4bbfd127574809dc5e15d7cafe87699758ee0))

## [4.6.3](https://github.com/markuplint/markuplint/compare/@markuplint/svelte-parser@4.6.2...@markuplint/svelte-parser@4.6.3) (2024-05-28)

**Note:** Version bump only for package @markuplint/svelte-parser

## [4.6.2](https://github.com/markuplint/markuplint/compare/@markuplint/svelte-parser@4.6.1...@markuplint/svelte-parser@4.6.2) (2024-05-12)

**Note:** Version bump only for package @markuplint/svelte-parser

## [4.6.1](https://github.com/markuplint/markuplint/compare/@markuplint/svelte-parser@4.6.1-alpha.0...@markuplint/svelte-parser@4.6.1) (2024-05-04)

**Note:** Version bump only for package @markuplint/svelte-parser

## [4.6.1-alpha.0](https://github.com/markuplint/markuplint/compare/@markuplint/svelte-parser@4.6.0...@markuplint/svelte-parser@4.6.1-alpha.0) (2024-05-04)

**Note:** Version bump only for package @markuplint/svelte-parser
