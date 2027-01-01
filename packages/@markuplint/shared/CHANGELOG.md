# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

# [5.12.0](https://github.com/markuplint/markuplint/compare/v5.11.0...v5.12.0) (2027-01-01)

### Bug Fixes

* decide an allowed-in-body link by what is written ([4d7d2ae](https://github.com/markuplint/markuplint/commit/4d7d2ae19a6ba31232ac3e8b3d1601465e5cd2c2))
* **parser-utils:** stop a hang on a value in braces that is not read as script ([101ba77](https://github.com/markuplint/markuplint/commit/101ba773bb7b200bff794490e7e8414eaacd968b))
* **shared:** decode `&lang;`, `&rang;` and `&#x10FFFF;` as HTML does ([4188f38](https://github.com/markuplint/markuplint/commit/4188f3821b8bcf8cee988cb5bb2f64e30477af19)), closes [#x10FFFF](https://github.com/markuplint/markuplint/issues/x10FFFF) [#5396](https://github.com/markuplint/markuplint/issues/5396)

### Features

* **shared:** add readers of a text that has CDATA sections ([d5ff46d](https://github.com/markuplint/markuplint/commit/d5ff46d95372fd48f02c379f12db193f9f9a5cff))
* **shared:** add the white space rules of Astro, Vue and Svelte ([0feed9d](https://github.com/markuplint/markuplint/commit/0feed9da74a85a93ff1e9c4e8441e7487c3dca18))
* **shared:** compare strings of which only some texts are known ([a2caae2](https://github.com/markuplint/markuplint/commit/a2caae2afdfb9a4430f4f0d322a14adc34bb09d7))
* **shared:** read a text between the tags piece by piece ([5de47ad](https://github.com/markuplint/markuplint/commit/5de47ad22513c7f1adbabc1ab674d3600eb4a37e)), closes [#32](https://github.com/markuplint/markuplint/issues/32)

### Performance Improvements

* **shared:** make branchesToPatterns linear when there is one pattern ([312a3fa](https://github.com/markuplint/markuplint/commit/312a3fa746c86c93d3a2b9659e35ef7295b8c8db)), closes [#5435](https://github.com/markuplint/markuplint/issues/5435)


# [5.9.0](https://github.com/markuplint/markuplint/compare/v5.8.0...v5.9.0) (2026-12-07)

### Features

* **shared:** make regexParser the one reader of /pattern/flags and reject an invalid literal ([8f748c3](https://github.com/markuplint/markuplint/commit/8f748c308646f9493eebbbfc314ea43fa09798e3))


# [5.7.0](https://github.com/markuplint/markuplint/compare/v5.6.1...v5.7.0) (2026-11-30)

### Bug Fixes

* **shared:** add isValidInteger and isValidFloatingPointNumber ([b1d3d11](https://github.com/markuplint/markuplint/commit/b1d3d114acfa5154c7b436bed79c1c12ef4ed102))
* **shared:** decode a numeric reference of an MDX attribute as parse-entities does ([94ce9ec](https://github.com/markuplint/markuplint/commit/94ce9ec4dc2e03f476b5c4821f9ce8a04f3ab3b2)), closes [#128](https://github.com/markuplint/markuplint/issues/128) [#1](https://github.com/markuplint/markuplint/issues/1)
* **shared:** decode a numeric reference of MDX as micromark does ([fb784c8](https://github.com/markuplint/markuplint/commit/fb784c811640093fa85904396c1452d44859ec4d))
* **shared:** decode a reference to a surrogate to U+FFFD ([357b1db](https://github.com/markuplint/markuplint/commit/357b1db66bb0bf56f4f05074c9d2573825da1cba)), closes [#xD800](https://github.com/markuplint/markuplint/issues/xD800)

### Features

* **shared:** add hasText and trim ASCII white space in linear time ([3d89a4c](https://github.com/markuplint/markuplint/commit/3d89a4c45b5f3cf8efe7abb90505f88c75e1aa92))
* **shared:** add splitOnAsciiWhitespace and trimAsciiWhitespace ([feba16d](https://github.com/markuplint/markuplint/commit/feba16d4521204a00c1fee30f00ccb413320e4fa))
* **shared:** decode an attribute value with where each character is written ([bb62c9e](https://github.com/markuplint/markuplint/commit/bb62c9e43de9700732767e549409da274860d29d))
* **shared:** read a number as a browser reads a floating-point or a dimension value ([c49ec94](https://github.com/markuplint/markuplint/commit/c49ec94f5b0a1457b2f037e9f96facfbf45b7731))


# [5.6.0](https://github.com/markuplint/markuplint/compare/v5.5.0...v5.6.0) (2026-11-12)

**Note:** Version bump only for package @markuplint/shared





# [5.5.0](https://github.com/markuplint/markuplint/compare/v5.4.0...v5.5.0) (2026-11-10)

### Bug Fixes

* **shared:** read the message that Deno raises for a package that is not a dependency ([9ec5386](https://github.com/markuplint/markuplint/commit/9ec538678076bfd6bbf9b74bf716071798b08107))

### Features

* **shared:** add missingPackageOf to tell a missing package from a missing dependency ([f1fa430](https://github.com/markuplint/markuplint/commit/f1fa430fbfd2e099a8668879c83d6a334447e653))


# [5.4.0](https://github.com/markuplint/markuplint/compare/v5.3.0...v5.4.0) (2026-10-29)

### Features

* **shared:** keep the cause of a ConfigLoadError ([bc4da29](https://github.com/markuplint/markuplint/commit/bc4da2968f1fc0df094302196f652d1d22235659)), closes [#4413](https://github.com/markuplint/markuplint/issues/4413)


# [5.3.0](https://github.com/markuplint/markuplint/compare/v5.2.0...v5.3.0) (2026-10-21)

### Bug Fixes

* make published packages loadable from require() and put types first ([723106f](https://github.com/markuplint/markuplint/commit/723106f51aac4e60dc02db2c1a894617368b0253)), closes [#4198](https://github.com/markuplint/markuplint/issues/4198)
* **ml-core:** decide by the name that the DOM gives an attribute ([68f732c](https://github.com/markuplint/markuplint/commit/68f732ce3eec1203fbed479af1f1488e5f272a47))
* **rules:** tell the namespace of a component's prop by the name as written ([157f434](https://github.com/markuplint/markuplint/commit/157f434b9dc4bb0f51c3fb77b219f38ef4035dd8))

### Features

* **shared:** add asciiLowerCase ([c040680](https://github.com/markuplint/markuplint/commit/c040680b6818500f82657bfc2cea4dc169c1d27c))
* **shared:** add the name rules of a component in a Vue template ([fea50ef](https://github.com/markuplint/markuplint/commit/fea50ef09a4c66412603aa1e2bf2a3afc29566ed))


# [5.2.0](https://github.com/markuplint/markuplint/compare/v5.1.1...v5.2.0) (2026-10-13)

### Bug Fixes

- use caret ranges for third-party dependencies of published packages ([5fb5d2e](https://github.com/markuplint/markuplint/commit/5fb5d2ee81eaeea45fe7256a40dd41c95ff0d672))

## [5.1.1](https://github.com/markuplint/markuplint/compare/v5.1.0...v5.1.1) (2026-10-09)

**Note:** Version bump only for package @markuplint/shared

# [5.1.0](https://github.com/markuplint/markuplint/compare/v5.0.1...v5.1.0) (2026-10-08)

**Note:** Version bump only for package @markuplint/shared

## [5.0.1](https://github.com/markuplint/markuplint/compare/v5.0.0...v5.0.1) (2026-09-22)

**Note:** Version bump only for package @markuplint/shared

# [5.0.0](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.7...v5.0.0) (2026-09-11)

**Note:** Version bump only for package @markuplint/shared

# [5.0.0-rc.7](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.6...v5.0.0-rc.7) (2026-08-31)

**Note:** Version bump only for package @markuplint/shared

# [5.0.0-rc.6](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.5...v5.0.0-rc.6) (2026-08-30)

### Features

- split rule-deprecation notices out of config-error ([#4013](https://github.com/markuplint/markuplint/issues/4013)) ([812e6f3](https://github.com/markuplint/markuplint/commit/812e6f356839af8f257cfd91e6b16cfdfdd7cf33))

### BREAKING CHANGES

- violations for deprecated rule names now have
  `ruleId: 'rule-deprecation'` instead of `ruleId: 'config-error'`. Any
  consumer filtering `MLCore.verify()` output (or the markuplint CLI/API) by
  `ruleId === 'config-error'` to catch deprecation messages must also check
  for `rule-deprecation`.

- feat(markuplint): add --severity-deprecation CLI flag

Wires the new severity.deprecation config option (@markuplint/ml-config)
and the rule-deprecation ruleId (@markuplint/ml-core) through the CLI:

- --severity-deprecation flag, mirroring --severity-parse-error
- --show-config details now also surfaces ruleDeprecations
- per-run dedupe and failed-file counting generalized to cover both
  config-level ruleIds (config-error and rule-deprecation), not just
  config-error

* docs(website): document severity.deprecation (EN + JA)

# [5.0.0-rc.5](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.4...v5.0.0-rc.5) (2026-08-28)

**Note:** Version bump only for package @markuplint/shared

# [5.0.0-rc.4](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.3...v5.0.0-rc.4) (2026-04-19)

**Note:** Version bump only for package @markuplint/shared

# [5.0.0-rc.3](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.2...v5.0.0-rc.3) (2026-04-19)

**Note:** Version bump only for package @markuplint/shared

# [5.0.0-rc.2](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.1...v5.0.0-rc.2) (2026-04-15)

**Note:** Version bump only for package @markuplint/shared

# [5.0.0-rc.1](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.0...v5.0.0-rc.1) (2026-03-27)

### Bug Fixes

- address QA review findings for error consolidation ([ac994ee](https://github.com/markuplint/markuplint/commit/ac994ee4b4150dbcb18b30d412853df086627f87))

# [5.0.0-rc.0](https://github.com/markuplint/markuplint/compare/v5.0.0-alpha.3...v5.0.0-rc.0) (2026-03-12)

**Note:** Version bump only for package @markuplint/shared

# [5.0.0-alpha.3](https://github.com/markuplint/markuplint/compare/v5.0.0-alpha.2...v5.0.0-alpha.3) (2026-02-26)

### Features

- **shared:** add getPosition utility for offset-to-line/column conversion ([1cfab8b](https://github.com/markuplint/markuplint/commit/1cfab8b69614e9f9e8da87cfce5a96b2865b9a0e))

# [5.0.0-alpha.2](https://github.com/markuplint/markuplint/compare/v5.0.0-alpha.1...v5.0.0-alpha.2) (2026-02-23)

**Note:** Version bump only for package @markuplint/shared

# [5.0.0-alpha.1](https://github.com/markuplint/markuplint/compare/v5.0.0-alpha.0...v5.0.0-alpha.1) (2026-02-22)

**Note:** Version bump only for package @markuplint/shared

# [5.0.0-alpha.0](https://github.com/markuplint/markuplint/compare/v4.14.1...v5.0.0-alpha.0) (2026-02-20)

### Bug Fixes

- use explicit `export type` for type-only re-exports ([7c77c05](https://github.com/markuplint/markuplint/commit/7c77c05619518c8d18a183132040f5b2cd0ab6ec))

## [4.4.13](https://github.com/markuplint/markuplint/compare/@markuplint/shared@4.4.12...@markuplint/shared@4.4.13) (2026-02-10)

**Note:** Version bump only for package @markuplint/shared

## [4.4.12](https://github.com/markuplint/markuplint/compare/@markuplint/shared@4.4.11...@markuplint/shared@4.4.12) (2025-08-13)

### Bug Fixes

- ensure that each `clean` command correctly removes build files ([110b78e](https://github.com/markuplint/markuplint/commit/110b78e85379d29a84ca68325127344a87a570b6))

## [4.4.11](https://github.com/markuplint/markuplint/compare/@markuplint/shared@4.4.10...@markuplint/shared@4.4.11) (2025-04-13)

**Note:** Version bump only for package @markuplint/shared

## [4.4.10](https://github.com/markuplint/markuplint/compare/@markuplint/shared@4.4.9...@markuplint/shared@4.4.10) (2024-11-17)

**Note:** Version bump only for package @markuplint/shared

## [4.4.9](https://github.com/markuplint/markuplint/compare/@markuplint/shared@4.4.8...@markuplint/shared@4.4.9) (2024-10-28)

**Note:** Version bump only for package @markuplint/shared

## [4.4.8](https://github.com/markuplint/markuplint/compare/@markuplint/shared@4.4.7...@markuplint/shared@4.4.8) (2024-10-27)

**Note:** Version bump only for package @markuplint/shared

## [4.4.7](https://github.com/markuplint/markuplint/compare/@markuplint/shared@4.4.6...@markuplint/shared@4.4.7) (2024-10-15)

**Note:** Version bump only for package @markuplint/shared

## [4.4.6](https://github.com/markuplint/markuplint/compare/@markuplint/shared@4.4.5...@markuplint/shared@4.4.6) (2024-10-14)

**Note:** Version bump only for package @markuplint/shared

## [4.4.5](https://github.com/markuplint/markuplint/compare/@markuplint/shared@4.4.4...@markuplint/shared@4.4.5) (2024-09-23)

**Note:** Version bump only for package @markuplint/shared

## [4.4.4](https://github.com/markuplint/markuplint/compare/@markuplint/shared@4.4.3...@markuplint/shared@4.4.4) (2024-09-02)

**Note:** Version bump only for package @markuplint/shared

## [4.4.3](https://github.com/markuplint/markuplint/compare/@markuplint/shared@4.4.2...@markuplint/shared@4.4.3) (2024-06-25)

**Note:** Version bump only for package @markuplint/shared

## [4.4.2](https://github.com/markuplint/markuplint/compare/@markuplint/shared@4.4.1...@markuplint/shared@4.4.2) (2024-06-09)

### Bug Fixes

- fix to export type files ([eff4bbf](https://github.com/markuplint/markuplint/commit/eff4bbfd127574809dc5e15d7cafe87699758ee0))

## [4.4.1](https://github.com/markuplint/markuplint/compare/@markuplint/shared@4.4.0...@markuplint/shared@4.4.1) (2024-05-28)

**Note:** Version bump only for package @markuplint/shared

# [4.4.0](https://github.com/markuplint/markuplint/compare/@markuplint/shared@4.3.1...@markuplint/shared@4.4.0) (2024-05-12)

### Features

- **shared:** add `regexParser` function ([d8baa3d](https://github.com/markuplint/markuplint/commit/d8baa3d3ce33eb5e647d8353fd3065ba2926fd9f))

## [4.3.1](https://github.com/markuplint/markuplint/compare/@markuplint/shared@4.3.1-alpha.0...@markuplint/shared@4.3.1) (2024-05-04)

**Note:** Version bump only for package @markuplint/shared

## [4.3.1-alpha.0](https://github.com/markuplint/markuplint/compare/@markuplint/shared@4.3.0...@markuplint/shared@4.3.1-alpha.0) (2024-05-04)

**Note:** Version bump only for package @markuplint/shared
