# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

# [5.12.0](https://github.com/markuplint/markuplint/compare/v5.11.0...v5.12.0) (2027-01-01)

### Bug Fixes

* **html-parser:** build the tree of each branch, and put a parse error where it is ([8d12adc](https://github.com/markuplint/markuplint/commit/8d12adc530b4c5e19370c3ba5c63b31726f77056))
* **html-parser:** give an end tag to one `template` only ([8d11cc4](https://github.com/markuplint/markuplint/commit/8d11cc430127b9a4846efa5722eff5b11f9b3ae6))
* **html-parser:** give head and body their names back by their place ([9cdec21](https://github.com/markuplint/markuplint/commit/9cdec2129b036d73979e84dd4e8a9eae09688f76))
* **html-parser:** keep the end tags of a source that has nothing else ([a6508c1](https://github.com/markuplint/markuplint/commit/a6508c132ea98b99ee09f05aa5cea0c8263c2c5d))
* **html-parser:** name `<image>` img, and place what is moved out of a table before it ([4122b24](https://github.com/markuplint/markuplint/commit/4122b2498d058939f04643532178c1f594b0ab36)), closes [#5577](https://github.com/markuplint/markuplint/issues/5577) [#5578](https://github.com/markuplint/markuplint/issues/5578)
* **html-parser:** read a CDATA section in the title of an SVG as a text ([d6dffa9](https://github.com/markuplint/markuplint/commit/d6dffa97c0d896c5437a917ae9b891950becdfe7)), closes [#5558](https://github.com/markuplint/markuplint/issues/5558)
* **html-parser:** read the tags that the tree construction ignores from the tokens ([641ad7c](https://github.com/markuplint/markuplint/commit/641ad7c5ecf0f6bb1763b523dd2023e8fdc6bfa8))

### Features

* **html-parser:** export what an end tag closes, by the scopes of the parser ([5a5eaf6](https://github.com/markuplint/markuplint/commit/5a5eaf61d2065ea6ff5026b1893cedd901e12934))
* **html-parser:** let a parser say that its markup is in pieces in code ([ffddf40](https://github.com/markuplint/markuplint/commit/ffddf40ac336c624c548965ff206a3e0d58edf86))
* **html-parser:** tell the namespace of what a template patches in ([6d0eb9b](https://github.com/markuplint/markuplint/commit/6d0eb9b63991fe2878da1d958e6d484dca749c0a))
* **html-parser:** tell which start tag an element that is made again has ([51cd18f](https://github.com/markuplint/markuplint/commit/51cd18f9fb3091b76de693200a48883935f1abe3)), closes [#5382](https://github.com/markuplint/markuplint/issues/5382)


# [5.11.0](https://github.com/markuplint/markuplint/compare/v5.10.0...v5.11.0) (2026-12-19)

**Note:** Version bump only for package @markuplint/html-parser





# [5.10.0](https://github.com/markuplint/markuplint/compare/v5.9.0...v5.10.0) (2026-12-17)

### Bug Fixes

* **html-parser:** read the content of <template for> in the namespace it patches into ([8542de7](https://github.com/markuplint/markuplint/commit/8542de73b439ee1e1f26bb7d861eed8a3a5f4e57))


# [5.9.0](https://github.com/markuplint/markuplint/compare/v5.8.0...v5.9.0) (2026-12-07)

**Note:** Version bump only for package @markuplint/html-parser





# [5.8.0](https://github.com/markuplint/markuplint/compare/v5.7.0...v5.8.0) (2026-12-02)

**Note:** Version bump only for package @markuplint/html-parser





# [5.7.0](https://github.com/markuplint/markuplint/compare/v5.6.1...v5.7.0) (2026-11-30)

### Bug Fixes

* **html-parser:** close body and html at their first end tag ([bfd1626](https://github.com/markuplint/markuplint/commit/bfd1626429a7307ebb1368ad0487df447691ad52)), closes [#4862](https://github.com/markuplint/markuplint/issues/4862)
* **html-parser:** do not report an end tag that the parser processed as an orphaned one ([3135370](https://github.com/markuplint/markuplint/commit/3135370591481644fe3d3c960f1271e90ca3b09e)), closes [#4832](https://github.com/markuplint/markuplint/issues/4832) [#4835](https://github.com/markuplint/markuplint/issues/4835)
* **html-parser:** make the element that the parser makes again a ghost element ([b3fd8a2](https://github.com/markuplint/markuplint/commit/b3fd8a22f12ab4c4557143d731df8a6b8bbb55bd))
* **html-parser:** own the end tags that parse5 records, and pair one of a remade element ([54c822d](https://github.com/markuplint/markuplint/commit/54c822db14af9cc7313347b88cfe2b643aae31d8)), closes [#4923](https://github.com/markuplint/markuplint/issues/4923)
* **html-parser:** pair `</html>` with html in a frameset document ([284df5d](https://github.com/markuplint/markuplint/commit/284df5dae0935fb76b11337ab3cb6fbf88df3766)), closes [#4755](https://github.com/markuplint/markuplint/issues/4755)


## [5.6.1](https://github.com/markuplint/markuplint/compare/v5.6.0...v5.6.1) (2026-11-13)

**Note:** Version bump only for package @markuplint/html-parser





# [5.6.0](https://github.com/markuplint/markuplint/compare/v5.5.0...v5.6.0) (2026-11-12)

**Note:** Version bump only for package @markuplint/html-parser





# [5.5.0](https://github.com/markuplint/markuplint/compare/v5.4.0...v5.5.0) (2026-11-10)

### Bug Fixes

* **html-parser:** mask a leading BOM ([0b7a829](https://github.com/markuplint/markuplint/commit/0b7a829d6eb31023fcdbda444b026c783d48a5f0)), closes [#4488](https://github.com/markuplint/markuplint/issues/4488)

### Features

* **ml-ast:** split the parse error code into parse5's and a framework parser's ([0bef7e8](https://github.com/markuplint/markuplint/commit/0bef7e890bb76e8500d59b5bbc4f868d76d2ef55))


# [5.4.0](https://github.com/markuplint/markuplint/compare/v5.3.0...v5.4.0) (2026-10-29)

**Note:** Version bump only for package @markuplint/html-parser





# [5.3.0](https://github.com/markuplint/markuplint/compare/v5.2.0...v5.3.0) (2026-10-21)

### Bug Fixes

* **html-parser:** treat xmp content as RAWTEXT ([cbf0d18](https://github.com/markuplint/markuplint/commit/cbf0d181dc64b44a885fbe32e961304548fe708b)), closes [#4180](https://github.com/markuplint/markuplint/issues/4180)
* make published packages loadable from require() and put types first ([723106f](https://github.com/markuplint/markuplint/commit/723106f51aac4e60dc02db2c1a894617368b0253)), closes [#4198](https://github.com/markuplint/markuplint/issues/4198)


# [5.2.0](https://github.com/markuplint/markuplint/compare/v5.1.1...v5.2.0) (2026-10-13)

### Bug Fixes

- use caret ranges for third-party dependencies of published packages ([5fb5d2e](https://github.com/markuplint/markuplint/commit/5fb5d2ee81eaeea45fe7256a40dd41c95ff0d672))

## [5.1.1](https://github.com/markuplint/markuplint/compare/v5.1.0...v5.1.1) (2026-10-09)

**Note:** Version bump only for package @markuplint/html-parser

# [5.1.0](https://github.com/markuplint/markuplint/compare/v5.0.1...v5.1.0) (2026-10-08)

**Note:** Version bump only for package @markuplint/html-parser

## [5.0.1](https://github.com/markuplint/markuplint/compare/v5.0.0...v5.0.1) (2026-09-22)

**Note:** Version bump only for package @markuplint/html-parser

# [5.0.0](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.7...v5.0.0) (2026-09-11)

**Note:** Version bump only for package @markuplint/html-parser

# [5.0.0-rc.7](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.6...v5.0.0-rc.7) (2026-08-31)

**Note:** Version bump only for package @markuplint/html-parser

# [5.0.0-rc.6](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.5...v5.0.0-rc.6) (2026-08-30)

**Note:** Version bump only for package @markuplint/html-parser

# [5.0.0-rc.5](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.4...v5.0.0-rc.5) (2026-08-28)

### Features

- **html-parser:** honour parserOptions.documentMode ([36aa8b9](https://github.com/markuplint/markuplint/commit/36aa8b9eea2d28f7799a77164b20e635b4be947d)), closes [#3844](https://github.com/markuplint/markuplint/issues/3844)
- **html-parser:** wire parse5 onParseError into MLASTDocument.parseErrors ([e3d0927](https://github.com/markuplint/markuplint/commit/e3d09278015d59dd33753d3e64ab05d3d0814bc7)), closes [#3844](https://github.com/markuplint/markuplint/issues/3844)

# [5.0.0-rc.4](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.3...v5.0.0-rc.4) (2026-04-19)

**Note:** Version bump only for package @markuplint/html-parser

# [5.0.0-rc.3](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.2...v5.0.0-rc.3) (2026-04-19)

**Note:** Version bump only for package @markuplint/html-parser

# [5.0.0-rc.2](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.1...v5.0.0-rc.2) (2026-04-15)

- build!: remove ESLint and replace with oxlint ([1e0a337](https://github.com/markuplint/markuplint/commit/1e0a337707f76b903b16beeeb8c4d4fc0d8fc9e4))

### BREAKING CHANGES

- ESLint is no longer used. Use oxlint instead.

# [5.0.0-rc.1](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.0...v5.0.0-rc.1) (2026-03-27)

**Note:** Version bump only for package @markuplint/html-parser

# [5.0.0-rc.0](https://github.com/markuplint/markuplint/compare/v5.0.0-alpha.3...v5.0.0-rc.0) (2026-03-12)

**Note:** Version bump only for package @markuplint/html-parser

# [5.0.0-alpha.3](https://github.com/markuplint/markuplint/compare/v5.0.0-alpha.2...v5.0.0-alpha.3) (2026-02-26)

**Note:** Version bump only for package @markuplint/html-parser

# [5.0.0-alpha.2](https://github.com/markuplint/markuplint/compare/v5.0.0-alpha.1...v5.0.0-alpha.2) (2026-02-23)

**Note:** Version bump only for package @markuplint/html-parser

# [5.0.0-alpha.1](https://github.com/markuplint/markuplint/compare/v5.0.0-alpha.0...v5.0.0-alpha.1) (2026-02-22)

**Note:** Version bump only for package @markuplint/html-parser

# [5.0.0-alpha.0](https://github.com/markuplint/markuplint/compare/v4.14.1...v5.0.0-alpha.0) (2026-02-20)

### Bug Fixes

- **ml-core:** improve detection of namespace ([5b507ad](https://github.com/markuplint/markuplint/commit/5b507ad7c19c5015b8ce587845d901e31dfa6518))

- refactor(html-parser)!: update for simplified AST token properties ([524ce5d](https://github.com/markuplint/markuplint/commit/524ce5d6fc23c8bff73583ed4ac42fdff1759938))

### BREAKING CHANGES

- Adapt to renamed MLASTToken properties.

* Use getEndPosition() for ghost element position calculation
* Update test assertions: startCol -> col, startOffset -> offset,
  startLine -> line
* Remove endOffset/endLine/endCol assertions from tests

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>

## [4.6.23](https://github.com/markuplint/markuplint/compare/@markuplint/html-parser@4.6.22...@markuplint/html-parser@4.6.23) (2026-02-10)

**Note:** Version bump only for package @markuplint/html-parser

## [4.6.22](https://github.com/markuplint/markuplint/compare/@markuplint/html-parser@4.6.21...@markuplint/html-parser@4.6.22) (2025-11-05)

**Note:** Version bump only for package @markuplint/html-parser

## [4.6.21](https://github.com/markuplint/markuplint/compare/@markuplint/html-parser@4.6.20...@markuplint/html-parser@4.6.21) (2025-08-24)

**Note:** Version bump only for package @markuplint/html-parser

## [4.6.20](https://github.com/markuplint/markuplint/compare/@markuplint/html-parser@4.6.19...@markuplint/html-parser@4.6.20) (2025-08-13)

### Bug Fixes

- ensure that each `clean` command correctly removes build files ([110b78e](https://github.com/markuplint/markuplint/commit/110b78e85379d29a84ca68325127344a87a570b6))

## [4.6.19](https://github.com/markuplint/markuplint/compare/@markuplint/html-parser@4.6.18...@markuplint/html-parser@4.6.19) (2025-04-13)

**Note:** Version bump only for package @markuplint/html-parser

## [4.6.18](https://github.com/markuplint/markuplint/compare/@markuplint/html-parser@4.6.17...@markuplint/html-parser@4.6.18) (2025-03-09)

**Note:** Version bump only for package @markuplint/html-parser

## [4.6.17](https://github.com/markuplint/markuplint/compare/@markuplint/html-parser@4.6.16...@markuplint/html-parser@4.6.17) (2025-02-27)

**Note:** Version bump only for package @markuplint/html-parser

## [4.6.16](https://github.com/markuplint/markuplint/compare/@markuplint/html-parser@4.6.15...@markuplint/html-parser@4.6.16) (2025-02-11)

**Note:** Version bump only for package @markuplint/html-parser

## [4.6.15](https://github.com/markuplint/markuplint/compare/@markuplint/html-parser@4.6.14...@markuplint/html-parser@4.6.15) (2025-02-04)

**Note:** Version bump only for package @markuplint/html-parser

## [4.6.14](https://github.com/markuplint/markuplint/compare/@markuplint/html-parser@4.6.13...@markuplint/html-parser@4.6.14) (2024-12-04)

**Note:** Version bump only for package @markuplint/html-parser

## [4.6.13](https://github.com/markuplint/markuplint/compare/@markuplint/html-parser@4.6.12...@markuplint/html-parser@4.6.13) (2024-11-17)

**Note:** Version bump only for package @markuplint/html-parser

## [4.6.12](https://github.com/markuplint/markuplint/compare/@markuplint/html-parser@4.6.11...@markuplint/html-parser@4.6.12) (2024-10-31)

**Note:** Version bump only for package @markuplint/html-parser

## [4.6.11](https://github.com/markuplint/markuplint/compare/@markuplint/html-parser@4.6.10...@markuplint/html-parser@4.6.11) (2024-10-28)

**Note:** Version bump only for package @markuplint/html-parser

## [4.6.10](https://github.com/markuplint/markuplint/compare/@markuplint/html-parser@4.6.9...@markuplint/html-parser@4.6.10) (2024-10-27)

**Note:** Version bump only for package @markuplint/html-parser

## [4.6.9](https://github.com/markuplint/markuplint/compare/@markuplint/html-parser@4.6.8...@markuplint/html-parser@4.6.9) (2024-10-15)

**Note:** Version bump only for package @markuplint/html-parser

## [4.6.8](https://github.com/markuplint/markuplint/compare/@markuplint/html-parser@4.6.7...@markuplint/html-parser@4.6.8) (2024-10-14)

**Note:** Version bump only for package @markuplint/html-parser

## [4.6.7](https://github.com/markuplint/markuplint/compare/@markuplint/html-parser@4.6.6...@markuplint/html-parser@4.6.7) (2024-09-23)

**Note:** Version bump only for package @markuplint/html-parser

## [4.6.6](https://github.com/markuplint/markuplint/compare/@markuplint/html-parser@4.6.5...@markuplint/html-parser@4.6.6) (2024-09-02)

**Note:** Version bump only for package @markuplint/html-parser

## [4.6.5](https://github.com/markuplint/markuplint/compare/@markuplint/html-parser@4.6.4...@markuplint/html-parser@4.6.5) (2024-06-25)

**Note:** Version bump only for package @markuplint/html-parser

## [4.6.4](https://github.com/markuplint/markuplint/compare/@markuplint/html-parser@4.6.3...@markuplint/html-parser@4.6.4) (2024-06-09)

### Bug Fixes

- fix to export type files ([eff4bbf](https://github.com/markuplint/markuplint/commit/eff4bbfd127574809dc5e15d7cafe87699758ee0))

## [4.6.3](https://github.com/markuplint/markuplint/compare/@markuplint/html-parser@4.6.2...@markuplint/html-parser@4.6.3) (2024-05-28)

**Note:** Version bump only for package @markuplint/html-parser

## [4.6.2](https://github.com/markuplint/markuplint/compare/@markuplint/html-parser@4.6.1...@markuplint/html-parser@4.6.2) (2024-05-12)

**Note:** Version bump only for package @markuplint/html-parser

## [4.6.1](https://github.com/markuplint/markuplint/compare/@markuplint/html-parser@4.6.1-alpha.0...@markuplint/html-parser@4.6.1) (2024-05-04)

**Note:** Version bump only for package @markuplint/html-parser

## [4.6.1-alpha.0](https://github.com/markuplint/markuplint/compare/@markuplint/html-parser@4.6.0...@markuplint/html-parser@4.6.1-alpha.0) (2024-05-04)

**Note:** Version bump only for package @markuplint/html-parser
