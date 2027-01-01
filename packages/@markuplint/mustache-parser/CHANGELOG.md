# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

# [5.12.0](https://github.com/markuplint/markuplint/compare/v5.11.0...v5.12.0) (2027-01-01)

### Bug Fixes

* declare the packages that the types of the parsers import ([e15ea81](https://github.com/markuplint/markuplint/commit/e15ea81aae831eea798ee00884c5e1b2cc148008)), closes [#5436](https://github.com/markuplint/markuplint/issues/5436)
* **mustache-parser:** do not judge the content of a partial by its parent ([0458a49](https://github.com/markuplint/markuplint/commit/0458a49968a102cb08a44c28f8dc757f690d86de))
* **mustache-parser:** read the branches of the conditions and the loops ([f78d813](https://github.com/markuplint/markuplint/commit/f78d813433e3f35d656affc2fb2bcc6df1c43994))

### Features

* **mustache-parser:** tell an output from a comment ([6705328](https://github.com/markuplint/markuplint/commit/67053288be6409b7c1a986f89ce18a9cee1c1160))


# [5.11.0](https://github.com/markuplint/markuplint/compare/v5.10.0...v5.11.0) (2026-12-19)

**Note:** Version bump only for package @markuplint/mustache-parser





# [5.10.0](https://github.com/markuplint/markuplint/compare/v5.9.0...v5.10.0) (2026-12-17)

**Note:** Version bump only for package @markuplint/mustache-parser





# [5.9.0](https://github.com/markuplint/markuplint/compare/v5.8.0...v5.9.0) (2026-12-07)

**Note:** Version bump only for package @markuplint/mustache-parser





# [5.8.0](https://github.com/markuplint/markuplint/compare/v5.7.0...v5.8.0) (2026-12-02)

**Note:** Version bump only for package @markuplint/mustache-parser





# [5.7.0](https://github.com/markuplint/markuplint/compare/v5.6.1...v5.7.0) (2026-11-30)

**Note:** Version bump only for package @markuplint/mustache-parser





## [5.6.1](https://github.com/markuplint/markuplint/compare/v5.6.0...v5.6.1) (2026-11-13)

**Note:** Version bump only for package @markuplint/mustache-parser





# [5.6.0](https://github.com/markuplint/markuplint/compare/v5.5.0...v5.6.0) (2026-11-12)

**Note:** Version bump only for package @markuplint/mustache-parser





# [5.5.0](https://github.com/markuplint/markuplint/compare/v5.4.0...v5.5.0) (2026-11-10)

**Note:** Version bump only for package @markuplint/mustache-parser





# [5.4.0](https://github.com/markuplint/markuplint/compare/v5.3.0...v5.4.0) (2026-10-29)

**Note:** Version bump only for package @markuplint/mustache-parser





# [5.3.0](https://github.com/markuplint/markuplint/compare/v5.2.0...v5.3.0) (2026-10-21)

### Bug Fixes

* make published packages loadable from require() and put types first ([723106f](https://github.com/markuplint/markuplint/commit/723106f51aac4e60dc02db2c1a894617368b0253)), closes [#4198](https://github.com/markuplint/markuplint/issues/4198)


# [5.2.0](https://github.com/markuplint/markuplint/compare/v5.1.1...v5.2.0) (2026-10-13)

**Note:** Version bump only for package @markuplint/mustache-parser

## [5.1.1](https://github.com/markuplint/markuplint/compare/v5.1.0...v5.1.1) (2026-10-09)

**Note:** Version bump only for package @markuplint/mustache-parser

# [5.1.0](https://github.com/markuplint/markuplint/compare/v5.0.1...v5.1.0) (2026-10-08)

**Note:** Version bump only for package @markuplint/mustache-parser

## [5.0.1](https://github.com/markuplint/markuplint/compare/v5.0.0...v5.0.1) (2026-09-22)

**Note:** Version bump only for package @markuplint/mustache-parser

# [5.0.0](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.7...v5.0.0) (2026-09-11)

**Note:** Version bump only for package @markuplint/mustache-parser

# [5.0.0-rc.7](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.6...v5.0.0-rc.7) (2026-08-31)

**Note:** Version bump only for package @markuplint/mustache-parser

# [5.0.0-rc.6](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.5...v5.0.0-rc.6) (2026-08-30)

**Note:** Version bump only for package @markuplint/mustache-parser

# [5.0.0-rc.5](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.4...v5.0.0-rc.5) (2026-08-28)

**Note:** Version bump only for package @markuplint/mustache-parser

# [5.0.0-rc.4](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.3...v5.0.0-rc.4) (2026-04-19)

**Note:** Version bump only for package @markuplint/mustache-parser

# [5.0.0-rc.3](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.2...v5.0.0-rc.3) (2026-04-19)

**Note:** Version bump only for package @markuplint/mustache-parser

# [5.0.0-rc.2](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.1...v5.0.0-rc.2) (2026-04-15)

**Note:** Version bump only for package @markuplint/mustache-parser

# [5.0.0-rc.1](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.0...v5.0.0-rc.1) (2026-03-27)

- feat!: adapt framework parsers to UUID-based node references ([6d543b8](https://github.com/markuplint/markuplint/commit/6d543b8c11506fe113d0ceeae3526f552f4ee26d))

### BREAKING CHANGES

- Parser output no longer contains parentNode/pairNode
  object references. Use parentNodeUuid/pairNodeUuid string fields instead.

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>

# [5.0.0-rc.0](https://github.com/markuplint/markuplint/compare/v5.0.0-alpha.3...v5.0.0-rc.0) (2026-03-12)

**Note:** Version bump only for package @markuplint/mustache-parser

# [5.0.0-alpha.3](https://github.com/markuplint/markuplint/compare/v5.0.0-alpha.2...v5.0.0-alpha.3) (2026-02-26)

**Note:** Version bump only for package @markuplint/mustache-parser

# [5.0.0-alpha.2](https://github.com/markuplint/markuplint/compare/v5.0.0-alpha.1...v5.0.0-alpha.2) (2026-02-23)

**Note:** Version bump only for package @markuplint/mustache-parser

# [5.0.0-alpha.1](https://github.com/markuplint/markuplint/compare/v5.0.0-alpha.0...v5.0.0-alpha.1) (2026-02-22)

**Note:** Version bump only for package @markuplint/mustache-parser

# [5.0.0-alpha.0](https://github.com/markuplint/markuplint/compare/v4.14.1...v5.0.0-alpha.0) (2026-02-20)

**Note:** Version bump only for package @markuplint/mustache-parser

## [4.6.23](https://github.com/markuplint/markuplint/compare/@markuplint/mustache-parser@4.6.22...@markuplint/mustache-parser@4.6.23) (2026-02-10)

**Note:** Version bump only for package @markuplint/mustache-parser

## [4.6.22](https://github.com/markuplint/markuplint/compare/@markuplint/mustache-parser@4.6.21...@markuplint/mustache-parser@4.6.22) (2025-11-05)

**Note:** Version bump only for package @markuplint/mustache-parser

## [4.6.21](https://github.com/markuplint/markuplint/compare/@markuplint/mustache-parser@4.6.20...@markuplint/mustache-parser@4.6.21) (2025-08-24)

**Note:** Version bump only for package @markuplint/mustache-parser

## [4.6.20](https://github.com/markuplint/markuplint/compare/@markuplint/mustache-parser@4.6.19...@markuplint/mustache-parser@4.6.20) (2025-08-13)

### Bug Fixes

- ensure that each `clean` command correctly removes build files ([110b78e](https://github.com/markuplint/markuplint/commit/110b78e85379d29a84ca68325127344a87a570b6))

## [4.6.19](https://github.com/markuplint/markuplint/compare/@markuplint/mustache-parser@4.6.18...@markuplint/mustache-parser@4.6.19) (2025-04-13)

**Note:** Version bump only for package @markuplint/mustache-parser

## [4.6.18](https://github.com/markuplint/markuplint/compare/@markuplint/mustache-parser@4.6.17...@markuplint/mustache-parser@4.6.18) (2025-03-09)

**Note:** Version bump only for package @markuplint/mustache-parser

## [4.6.17](https://github.com/markuplint/markuplint/compare/@markuplint/mustache-parser@4.6.16...@markuplint/mustache-parser@4.6.17) (2025-02-27)

**Note:** Version bump only for package @markuplint/mustache-parser

## [4.6.16](https://github.com/markuplint/markuplint/compare/@markuplint/mustache-parser@4.6.15...@markuplint/mustache-parser@4.6.16) (2025-02-11)

**Note:** Version bump only for package @markuplint/mustache-parser

## [4.6.15](https://github.com/markuplint/markuplint/compare/@markuplint/mustache-parser@4.6.14...@markuplint/mustache-parser@4.6.15) (2025-02-04)

**Note:** Version bump only for package @markuplint/mustache-parser

## [4.6.14](https://github.com/markuplint/markuplint/compare/@markuplint/mustache-parser@4.6.13...@markuplint/mustache-parser@4.6.14) (2024-12-04)

**Note:** Version bump only for package @markuplint/mustache-parser

## [4.6.13](https://github.com/markuplint/markuplint/compare/@markuplint/mustache-parser@4.6.12...@markuplint/mustache-parser@4.6.13) (2024-11-17)

**Note:** Version bump only for package @markuplint/mustache-parser

## [4.6.12](https://github.com/markuplint/markuplint/compare/@markuplint/mustache-parser@4.6.11...@markuplint/mustache-parser@4.6.12) (2024-10-31)

**Note:** Version bump only for package @markuplint/mustache-parser

## [4.6.11](https://github.com/markuplint/markuplint/compare/@markuplint/mustache-parser@4.6.10...@markuplint/mustache-parser@4.6.11) (2024-10-28)

**Note:** Version bump only for package @markuplint/mustache-parser

## [4.6.10](https://github.com/markuplint/markuplint/compare/@markuplint/mustache-parser@4.6.9...@markuplint/mustache-parser@4.6.10) (2024-10-27)

**Note:** Version bump only for package @markuplint/mustache-parser

## [4.6.9](https://github.com/markuplint/markuplint/compare/@markuplint/mustache-parser@4.6.8...@markuplint/mustache-parser@4.6.9) (2024-10-15)

**Note:** Version bump only for package @markuplint/mustache-parser

## [4.6.8](https://github.com/markuplint/markuplint/compare/@markuplint/mustache-parser@4.6.7...@markuplint/mustache-parser@4.6.8) (2024-10-14)

**Note:** Version bump only for package @markuplint/mustache-parser

## [4.6.7](https://github.com/markuplint/markuplint/compare/@markuplint/mustache-parser@4.6.6...@markuplint/mustache-parser@4.6.7) (2024-09-23)

**Note:** Version bump only for package @markuplint/mustache-parser

## [4.6.6](https://github.com/markuplint/markuplint/compare/@markuplint/mustache-parser@4.6.5...@markuplint/mustache-parser@4.6.6) (2024-09-02)

**Note:** Version bump only for package @markuplint/mustache-parser

## [4.6.5](https://github.com/markuplint/markuplint/compare/@markuplint/mustache-parser@4.6.4...@markuplint/mustache-parser@4.6.5) (2024-06-25)

**Note:** Version bump only for package @markuplint/mustache-parser

## [4.6.4](https://github.com/markuplint/markuplint/compare/@markuplint/mustache-parser@4.6.3...@markuplint/mustache-parser@4.6.4) (2024-06-09)

### Bug Fixes

- fix to export type files ([eff4bbf](https://github.com/markuplint/markuplint/commit/eff4bbfd127574809dc5e15d7cafe87699758ee0))

## [4.6.3](https://github.com/markuplint/markuplint/compare/@markuplint/mustache-parser@4.6.2...@markuplint/mustache-parser@4.6.3) (2024-05-28)

**Note:** Version bump only for package @markuplint/mustache-parser

## [4.6.2](https://github.com/markuplint/markuplint/compare/@markuplint/mustache-parser@4.6.1...@markuplint/mustache-parser@4.6.2) (2024-05-12)

**Note:** Version bump only for package @markuplint/mustache-parser

## [4.6.1](https://github.com/markuplint/markuplint/compare/@markuplint/mustache-parser@4.6.1-alpha.0...@markuplint/mustache-parser@4.6.1) (2024-05-04)

**Note:** Version bump only for package @markuplint/mustache-parser

## [4.6.1-alpha.0](https://github.com/markuplint/markuplint/compare/@markuplint/mustache-parser@4.6.0...@markuplint/mustache-parser@4.6.1-alpha.0) (2024-05-04)

**Note:** Version bump only for package @markuplint/mustache-parser
