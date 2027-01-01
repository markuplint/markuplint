# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

# [5.12.0](https://github.com/markuplint/markuplint/compare/v5.11.0...v5.12.0) (2027-01-01)

### Bug Fixes

* **html-spec:** keep HTML out of an annotation-xml of another encoding ([b500490](https://github.com/markuplint/markuplint/commit/b500490268791618bfa97c65ec82046c136611db))
* **parser-utils:** read the encoding of an annotation-xml written in Pug ([101245c](https://github.com/markuplint/markuplint/commit/101245c7d2ad068c6f6c2bc1b004f4ed22bf7803))
* **pug-parser:** do not give the whole document as the text of a syntax error ([4c9c47d](https://github.com/markuplint/markuplint/commit/4c9c47db6df3bdc9f365a5c241ab8ac4dae3f523))
* **pug-parser:** do not judge the content of a mixin by its parent ([33dfecf](https://github.com/markuplint/markuplint/commit/33dfecfa363a7fd506a084cee26a32b1876c0c2d))
* **pug-parser:** give a text after CRLF its column ([007e034](https://github.com/markuplint/markuplint/commit/007e034fba3238bb1888a7d65544f1e347c81e8d))
* **pug-parser:** keep the place and the name that the html parser gives a node ([bcc5ef4](https://github.com/markuplint/markuplint/commit/bcc5ef41fd525fe4de1e0f609efc2af5468d2b7b))
* **pug-parser:** read a CDATA section over the code, branches and tags in it ([f9aee1a](https://github.com/markuplint/markuplint/commit/f9aee1a55ef1938efcf0c546fd1cff8639581dbc))
* **pug-parser:** read a statement that parts an element of HTML in its texts ([a1931d9](https://github.com/markuplint/markuplint/commit/a1931d97b3dbf12baebbb8577b9e277608bd2470))
* **pug-parser:** read a tag whose name is code and a call of a mixin as elements ([2f0231a](https://github.com/markuplint/markuplint/commit/2f0231a802cbd4959b01b0bd15e461274530d078))
* **pug-parser:** read HTML in a tag interpolation, and give each syntax error a position ([0b98186](https://github.com/markuplint/markuplint/commit/0b9818666a84277ac6fecd6c9e700dfc18d332ee))
* **pug-parser:** read the HTML in the texts and the branches as Pug does ([e0aa1df](https://github.com/markuplint/markuplint/commit/e0aa1df8fe5bad32909bdf6009397f248b126b60))
* **pug-parser:** tell what code renders ([3d08810](https://github.com/markuplint/markuplint/commit/3d088107c5677cd7be318a634d06436ccca71f32))

### Features

* **pug-parser:** tell which nodes of a block are rendered together ([63d06ae](https://github.com/markuplint/markuplint/commit/63d06ae3eb51267a55d19e6c9efb024b278c71eb))

### Performance Improvements

* **pug-parser:** find tokens and offsets without a walk from the start ([71ff401](https://github.com/markuplint/markuplint/commit/71ff401aaf13b5ff4ac55e0a7268d99d4915cdfc))


# [5.11.0](https://github.com/markuplint/markuplint/compare/v5.10.0...v5.11.0) (2026-12-19)

**Note:** Version bump only for package @markuplint/pug-parser





# [5.10.0](https://github.com/markuplint/markuplint/compare/v5.9.0...v5.10.0) (2026-12-17)

### Bug Fixes

* **pug-parser:** read a quoted attribute name and an unescaped value as the attribute they are ([a2f9421](https://github.com/markuplint/markuplint/commit/a2f9421bc5cba51c1956bd871500b5705a16862a))


# [5.9.0](https://github.com/markuplint/markuplint/compare/v5.8.0...v5.9.0) (2026-12-07)

**Note:** Version bump only for package @markuplint/pug-parser





# [5.8.0](https://github.com/markuplint/markuplint/compare/v5.7.0...v5.8.0) (2026-12-02)

**Note:** Version bump only for package @markuplint/pug-parser





# [5.7.0](https://github.com/markuplint/markuplint/compare/v5.6.1...v5.7.0) (2026-11-30)

**Note:** Version bump only for package @markuplint/pug-parser





## [5.6.1](https://github.com/markuplint/markuplint/compare/v5.6.0...v5.6.1) (2026-11-13)

**Note:** Version bump only for package @markuplint/pug-parser





# [5.6.0](https://github.com/markuplint/markuplint/compare/v5.5.0...v5.6.0) (2026-11-12)

**Note:** Version bump only for package @markuplint/pug-parser





# [5.5.0](https://github.com/markuplint/markuplint/compare/v5.4.0...v5.5.0) (2026-11-10)

### Bug Fixes

* **pug-parser:** count a leading BOM in the positions ([6d47ba9](https://github.com/markuplint/markuplint/commit/6d47ba911af99c3c4c7cc5848ef1b168f0719e33)), closes [#4488](https://github.com/markuplint/markuplint/issues/4488)

### Features

* **pug-parser:** record every value after `=` as the code that it is ([58ae2d8](https://github.com/markuplint/markuplint/commit/58ae2d8a7866aee37a1932d51a05e4feead02435))


# [5.4.0](https://github.com/markuplint/markuplint/compare/v5.3.0...v5.4.0) (2026-10-29)

**Note:** Version bump only for package @markuplint/pug-parser





# [5.3.0](https://github.com/markuplint/markuplint/compare/v5.2.0...v5.3.0) (2026-10-21)

### Bug Fixes

* make published packages loadable from require() and put types first ([723106f](https://github.com/markuplint/markuplint/commit/723106f51aac4e60dc02db2c1a894617368b0253)), closes [#4198](https://github.com/markuplint/markuplint/issues/4198)


# [5.2.0](https://github.com/markuplint/markuplint/compare/v5.1.1...v5.2.0) (2026-10-13)

### Bug Fixes

- **pug-parser:** do not enter a namespace by the name of an authored element ([4d11916](https://github.com/markuplint/markuplint/commit/4d11916346c357b3a55d09b49cbd47e88c6dec70))
- use caret ranges for third-party dependencies of published packages ([5fb5d2e](https://github.com/markuplint/markuplint/commit/5fb5d2ee81eaeea45fe7256a40dd41c95ff0d672))

## [5.1.1](https://github.com/markuplint/markuplint/compare/v5.1.0...v5.1.1) (2026-10-09)

**Note:** Version bump only for package @markuplint/pug-parser

# [5.1.0](https://github.com/markuplint/markuplint/compare/v5.0.1...v5.1.0) (2026-10-08)

**Note:** Version bump only for package @markuplint/pug-parser

## [5.0.1](https://github.com/markuplint/markuplint/compare/v5.0.0...v5.0.1) (2026-09-22)

**Note:** Version bump only for package @markuplint/pug-parser

# [5.0.0](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.7...v5.0.0) (2026-09-11)

**Note:** Version bump only for package @markuplint/pug-parser

# [5.0.0-rc.7](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.6...v5.0.0-rc.7) (2026-08-31)

**Note:** Version bump only for package @markuplint/pug-parser

# [5.0.0-rc.6](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.5...v5.0.0-rc.6) (2026-08-30)

**Note:** Version bump only for package @markuplint/pug-parser

# [5.0.0-rc.5](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.4...v5.0.0-rc.5) (2026-08-28)

### Features

- **markdown-parser,pug-parser:** force fragment parsing for embedded HTML ([57c4172](https://github.com/markuplint/markuplint/commit/57c4172d5a68adb7e20a4f4e4d8dbe802983e3ca)), closes [#3844](https://github.com/markuplint/markuplint/issues/3844)
- **markdown-parser,pug-parser:** forward embedded HTML parseErrors to outer document ([9ec7988](https://github.com/markuplint/markuplint/commit/9ec79882840cbedd76c5b8f774ff10c876d2c858)), closes [#3844](https://github.com/markuplint/markuplint/issues/3844)

# [5.0.0-rc.4](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.3...v5.0.0-rc.4) (2026-04-19)

**Note:** Version bump only for package @markuplint/pug-parser

# [5.0.0-rc.3](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.2...v5.0.0-rc.3) (2026-04-19)

**Note:** Version bump only for package @markuplint/pug-parser

# [5.0.0-rc.2](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.1...v5.0.0-rc.2) (2026-04-15)

**Note:** Version bump only for package @markuplint/pug-parser

# [5.0.0-rc.1](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.0...v5.0.0-rc.1) (2026-03-27)

- feat!: adapt framework parsers to UUID-based node references ([6d543b8](https://github.com/markuplint/markuplint/commit/6d543b8c11506fe113d0ceeae3526f552f4ee26d))

### BREAKING CHANGES

- Parser output no longer contains parentNode/pairNode
  object references. Use parentNodeUuid/pairNodeUuid string fields instead.

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>

# [5.0.0-rc.0](https://github.com/markuplint/markuplint/compare/v5.0.0-alpha.3...v5.0.0-rc.0) (2026-03-12)

**Note:** Version bump only for package @markuplint/pug-parser

# [5.0.0-alpha.3](https://github.com/markuplint/markuplint/compare/v5.0.0-alpha.2...v5.0.0-alpha.3) (2026-02-26)

**Note:** Version bump only for package @markuplint/pug-parser

# [5.0.0-alpha.2](https://github.com/markuplint/markuplint/compare/v5.0.0-alpha.1...v5.0.0-alpha.2) (2026-02-23)

**Note:** Version bump only for package @markuplint/pug-parser

# [5.0.0-alpha.1](https://github.com/markuplint/markuplint/compare/v5.0.0-alpha.0...v5.0.0-alpha.1) (2026-02-22)

**Note:** Version bump only for package @markuplint/pug-parser

# [5.0.0-alpha.0](https://github.com/markuplint/markuplint/compare/v4.14.1...v5.0.0-alpha.0) (2026-02-20)

### Bug Fixes

- **ml-core:** improve detection of namespace ([5b507ad](https://github.com/markuplint/markuplint/commit/5b507ad7c19c5015b8ce587845d901e31dfa6518))

- refactor(pug-parser)!: update for simplified AST token properties ([7e0704e](https://github.com/markuplint/markuplint/commit/7e0704e32761f418a0c2e078557e797dae80b722))

### Features

- **pug-parser:** support loop blocks ([1ed3ab8](https://github.com/markuplint/markuplint/commit/1ed3ab82203dbb32389c78a669a43412a8b407e2))

### BREAKING CHANGES

- Adapt to renamed token properties and add
  blockBehavior to visitElement calls.

* Token property access: startOffset -> offset, startLine -> line,
  startCol -> col
* Update test assertions for new property names
* Add blockBehavior: null to element creation

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>

## [4.6.23](https://github.com/markuplint/markuplint/compare/@markuplint/pug-parser@4.6.22...@markuplint/pug-parser@4.6.23) (2026-02-10)

**Note:** Version bump only for package @markuplint/pug-parser

## [4.6.22](https://github.com/markuplint/markuplint/compare/@markuplint/pug-parser@4.6.21...@markuplint/pug-parser@4.6.22) (2025-11-05)

**Note:** Version bump only for package @markuplint/pug-parser

## [4.6.21](https://github.com/markuplint/markuplint/compare/@markuplint/pug-parser@4.6.20...@markuplint/pug-parser@4.6.21) (2025-08-24)

**Note:** Version bump only for package @markuplint/pug-parser

## [4.6.20](https://github.com/markuplint/markuplint/compare/@markuplint/pug-parser@4.6.19...@markuplint/pug-parser@4.6.20) (2025-08-13)

### Bug Fixes

- ensure that each `clean` command correctly removes build files ([110b78e](https://github.com/markuplint/markuplint/commit/110b78e85379d29a84ca68325127344a87a570b6))

## [4.6.19](https://github.com/markuplint/markuplint/compare/@markuplint/pug-parser@4.6.18...@markuplint/pug-parser@4.6.19) (2025-04-13)

**Note:** Version bump only for package @markuplint/pug-parser

## [4.6.18](https://github.com/markuplint/markuplint/compare/@markuplint/pug-parser@4.6.17...@markuplint/pug-parser@4.6.18) (2025-03-09)

**Note:** Version bump only for package @markuplint/pug-parser

## [4.6.17](https://github.com/markuplint/markuplint/compare/@markuplint/pug-parser@4.6.16...@markuplint/pug-parser@4.6.17) (2025-02-27)

**Note:** Version bump only for package @markuplint/pug-parser

## [4.6.16](https://github.com/markuplint/markuplint/compare/@markuplint/pug-parser@4.6.15...@markuplint/pug-parser@4.6.16) (2025-02-11)

### Bug Fixes

- **pug-parser:** implemented previously unsupported nodes, including `InterpolatedTag` ([a89e39a](https://github.com/markuplint/markuplint/commit/a89e39ab5bc09bfef2c7bc7fdcba65f6b672eb34)), closes [#2440](https://github.com/markuplint/markuplint/issues/2440)

## [4.6.15](https://github.com/markuplint/markuplint/compare/@markuplint/pug-parser@4.6.14...@markuplint/pug-parser@4.6.15) (2025-02-04)

**Note:** Version bump only for package @markuplint/pug-parser

## [4.6.14](https://github.com/markuplint/markuplint/compare/@markuplint/pug-parser@4.6.13...@markuplint/pug-parser@4.6.14) (2024-12-04)

**Note:** Version bump only for package @markuplint/pug-parser

## [4.6.13](https://github.com/markuplint/markuplint/compare/@markuplint/pug-parser@4.6.12...@markuplint/pug-parser@4.6.13) (2024-11-17)

**Note:** Version bump only for package @markuplint/pug-parser

## [4.6.12](https://github.com/markuplint/markuplint/compare/@markuplint/pug-parser@4.6.11...@markuplint/pug-parser@4.6.12) (2024-10-31)

### Performance Improvements

- **pug-parser:** prevent redundant recursive parsing ([d883826](https://github.com/markuplint/markuplint/commit/d883826d25745a31f45e5ba7cde1dfa8f32a358c))
- **pug-parser:** return null in `visitSpreadAttr` for Pug, as the method is unnecessary ([56e0d61](https://github.com/markuplint/markuplint/commit/56e0d61e370872a4328ff3e70a89947bc6fbcf7a))

## [4.6.11](https://github.com/markuplint/markuplint/compare/@markuplint/pug-parser@4.6.10...@markuplint/pug-parser@4.6.11) (2024-10-28)

**Note:** Version bump only for package @markuplint/pug-parser

## [4.6.10](https://github.com/markuplint/markuplint/compare/@markuplint/pug-parser@4.6.9...@markuplint/pug-parser@4.6.10) (2024-10-27)

**Note:** Version bump only for package @markuplint/pug-parser

## [4.6.9](https://github.com/markuplint/markuplint/compare/@markuplint/pug-parser@4.6.8...@markuplint/pug-parser@4.6.9) (2024-10-15)

### Bug Fixes

- **pug-parser:** fix parsing outdent code ([dd50bb4](https://github.com/markuplint/markuplint/commit/dd50bb423bbd1c466fe10c59a1778b5572d60457))

## [4.6.8](https://github.com/markuplint/markuplint/compare/@markuplint/pug-parser@4.6.7...@markuplint/pug-parser@4.6.8) (2024-10-14)

### Bug Fixes

- **pug-parser:** fix to support `BlockComment` node ([afa721c](https://github.com/markuplint/markuplint/commit/afa721cd29cab8a47fa27cefe808d3fb7066b42e))

## [4.6.7](https://github.com/markuplint/markuplint/compare/@markuplint/pug-parser@4.6.6...@markuplint/pug-parser@4.6.7) (2024-09-23)

**Note:** Version bump only for package @markuplint/pug-parser

## [4.6.6](https://github.com/markuplint/markuplint/compare/@markuplint/pug-parser@4.6.5...@markuplint/pug-parser@4.6.6) (2024-09-02)

**Note:** Version bump only for package @markuplint/pug-parser

## [4.6.5](https://github.com/markuplint/markuplint/compare/@markuplint/pug-parser@4.6.4...@markuplint/pug-parser@4.6.5) (2024-06-25)

**Note:** Version bump only for package @markuplint/pug-parser

## [4.6.4](https://github.com/markuplint/markuplint/compare/@markuplint/pug-parser@4.6.3...@markuplint/pug-parser@4.6.4) (2024-06-09)

### Bug Fixes

- fix to export type files ([eff4bbf](https://github.com/markuplint/markuplint/commit/eff4bbfd127574809dc5e15d7cafe87699758ee0))

## [4.6.3](https://github.com/markuplint/markuplint/compare/@markuplint/pug-parser@4.6.2...@markuplint/pug-parser@4.6.3) (2024-05-28)

### Bug Fixes

- **pug-parser:** add to parse `NamedBlock` ([f5197ff](https://github.com/markuplint/markuplint/commit/f5197ffd5281a9a67ad62dfc340b4422a3c20237)), closes [#1741](https://github.com/markuplint/markuplint/issues/1741)

## [4.6.2](https://github.com/markuplint/markuplint/compare/@markuplint/pug-parser@4.6.1...@markuplint/pug-parser@4.6.2) (2024-05-12)

**Note:** Version bump only for package @markuplint/pug-parser

## [4.6.1](https://github.com/markuplint/markuplint/compare/@markuplint/pug-parser@4.6.1-alpha.0...@markuplint/pug-parser@4.6.1) (2024-05-04)

**Note:** Version bump only for package @markuplint/pug-parser

## [4.6.1-alpha.0](https://github.com/markuplint/markuplint/compare/@markuplint/pug-parser@4.6.0...@markuplint/pug-parser@4.6.1-alpha.0) (2024-05-04)

**Note:** Version bump only for package @markuplint/pug-parser
