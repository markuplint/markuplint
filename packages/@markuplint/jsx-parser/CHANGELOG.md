# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

# [5.12.0](https://github.com/markuplint/markuplint/compare/v5.11.0...v5.12.0) (2027-01-01)

### Bug Fixes

* **jsx-parser:** give a syntax error the position of the character that is wrong ([670537f](https://github.com/markuplint/markuplint/commit/670537f04f2c342173e669b38b03793f641189bc))
* **jsx-parser:** judge the elements that an expression renders ([a63629d](https://github.com/markuplint/markuplint/commit/a63629d8a4c6b51984f77d56e0fa77cc6c3405e2))
* **jsx-parser:** put the elements in the expression container that they are written in ([67ab939](https://github.com/markuplint/markuplint/commit/67ab939347935139e16a562add3e0b0e2619cd15))
* **jsx-parser:** read `\U` and `\X` in a string as the letters ([4af61e5](https://github.com/markuplint/markuplint/commit/4af61e59bbd3efe1c99d4aea4fc0b5bad7439066))
* **jsx-parser:** read `<a / >` as an element that closes itself ([dd4692c](https://github.com/markuplint/markuplint/commit/dd4692cd313285be201db7931797b07885c50f96))
* **jsx-parser:** read the SVG at the root of a component as SVG ([98c00ad](https://github.com/markuplint/markuplint/commit/98c00ad08fb1805e06ccb8229d5953a661f364fa))
* **jsx-parser:** read what a callback of `map` returns as the children of the expression ([e89f33d](https://github.com/markuplint/markuplint/commit/e89f33dfafe5b9239701fadea21afbcb4839667c))
* **jsx-parser:** tell what an expression renders, and read a function that is called in place ([cf03eb7](https://github.com/markuplint/markuplint/commit/cf03eb7422e3bb12a34003b286fd3a164b011eec))

### Features

* **jsx-parser:** declare that children are a prop ([93c58f7](https://github.com/markuplint/markuplint/commit/93c58f7b3791652b74975dc919e1f524696cc6f0))
* **jsx-parser:** give the text that the children of an element render as raw text ([ad95829](https://github.com/markuplint/markuplint/commit/ad95829391b506a179e6c4113e46676ad2bd7481))
* **jsx-parser:** read JSX with the parser in Rust ([d8773fa](https://github.com/markuplint/markuplint/commit/d8773fa54dbf730ad1e13283c155cee038bcb8f2))

### Performance Improvements

* **jsx-parser:** look only at the comments that are in a tag ([45de8b9](https://github.com/markuplint/markuplint/commit/45de8b9244e0a58cd5640d77155b63defbd15afc))


# [5.11.0](https://github.com/markuplint/markuplint/compare/v5.10.0...v5.11.0) (2026-12-19)

**Note:** Version bump only for package @markuplint/jsx-parser





# [5.10.0](https://github.com/markuplint/markuplint/compare/v5.9.0...v5.10.0) (2026-12-17)

**Note:** Version bump only for package @markuplint/jsx-parser





# [5.9.0](https://github.com/markuplint/markuplint/compare/v5.8.0...v5.9.0) (2026-12-07)

**Note:** Version bump only for package @markuplint/jsx-parser





# [5.8.0](https://github.com/markuplint/markuplint/compare/v5.7.0...v5.8.0) (2026-12-02)

**Note:** Version bump only for package @markuplint/jsx-parser





# [5.7.0](https://github.com/markuplint/markuplint/compare/v5.6.1...v5.7.0) (2026-11-30)

### Bug Fixes

* decode a string attribute of JSX and of MDX by their own rules ([36c2e8c](https://github.com/markuplint/markuplint/commit/36c2e8ca630ffab380b2ae881b56af0ee53e28a2))
* follow foreignObject only in JSX, MDX and Svelte ([81531d7](https://github.com/markuplint/markuplint/commit/81531d72b56e5d3db8d14be8989ae6e02e77acc5))
* **jsx-parser:** hand over the text as JSX decodes it ([faf110e](https://github.com/markuplint/markuplint/commit/faf110e0a20643dca8c9a8599f025935a419a872))
* **jsx-parser:** pass the options of parseCodeFragment through ([17d1107](https://github.com/markuplint/markuplint/commit/17d110744559c7314e095027ee19783a2deec99e))

### Features

* **jsx-parser:** keep the last of two attributes of one name ([d502b89](https://github.com/markuplint/markuplint/commit/d502b89782a402bb7423a4d9b1a0b59540f3ece6))


## [5.6.1](https://github.com/markuplint/markuplint/compare/v5.6.0...v5.6.1) (2026-11-13)

**Note:** Version bump only for package @markuplint/jsx-parser





# [5.6.0](https://github.com/markuplint/markuplint/compare/v5.5.0...v5.6.0) (2026-11-12)

### Bug Fixes

* **jsx-parser:** treat Fragment and React.Fragment as fragments ([05383b2](https://github.com/markuplint/markuplint/commit/05383b2da1801453260fe864d14394d38b8e0c0e))


# [5.5.0](https://github.com/markuplint/markuplint/compare/v5.4.0...v5.5.0) (2026-11-10)

### Features

* **jsx-parser:** say that an attribute value in braces is JavaScript ([1882a60](https://github.com/markuplint/markuplint/commit/1882a6021fffa1cb18e207711aa9f7ff90903785))


# [5.4.0](https://github.com/markuplint/markuplint/compare/v5.3.0...v5.4.0) (2026-10-29)

**Note:** Version bump only for package @markuplint/jsx-parser





# [5.3.0](https://github.com/markuplint/markuplint/compare/v5.2.0...v5.3.0) (2026-10-21)

### Bug Fixes

* **jsx-parser:** read a tag whose name starts with `$`, `_` or a non-ASCII letter ([ff9f42e](https://github.com/markuplint/markuplint/commit/ff9f42e7b601ac49a82caee56dbfbc0305f26ef9))
* make published packages loadable from require() and put types first ([723106f](https://github.com/markuplint/markuplint/commit/723106f51aac4e60dc02db2c1a894617368b0253)), closes [#4198](https://github.com/markuplint/markuplint/issues/4198)

### Features

* **jsx-parser:** answer what a component name is by the rule of JSX compilers ([a2d2b8e](https://github.com/markuplint/markuplint/commit/a2d2b8e07d1c049cebece7e276fbc7d19142f973))
* **jsx-parser:** declare attribute names as case-sensitive ([6aa2da0](https://github.com/markuplint/markuplint/commit/6aa2da0b93680b089ecaf0a36720ebb8b9f71e97)), closes [#4229](https://github.com/markuplint/markuplint/issues/4229)
* **parser-utils:** let a parser say how an attribute name gets into the DOM ([abd81e5](https://github.com/markuplint/markuplint/commit/abd81e5d20f4ffeb0ba878e77fd4122c1a803a9f))


# [5.2.0](https://github.com/markuplint/markuplint/compare/v5.1.1...v5.2.0) (2026-10-13)

**Note:** Version bump only for package @markuplint/jsx-parser

## [5.1.1](https://github.com/markuplint/markuplint/compare/v5.1.0...v5.1.1) (2026-10-09)

**Note:** Version bump only for package @markuplint/jsx-parser

# [5.1.0](https://github.com/markuplint/markuplint/compare/v5.0.1...v5.1.0) (2026-10-08)

**Note:** Version bump only for package @markuplint/jsx-parser

## [5.0.1](https://github.com/markuplint/markuplint/compare/v5.0.0...v5.0.1) (2026-09-22)

**Note:** Version bump only for package @markuplint/jsx-parser

# [5.0.0](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.7...v5.0.0) (2026-09-11)

**Note:** Version bump only for package @markuplint/jsx-parser

# [5.0.0-rc.7](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.6...v5.0.0-rc.7) (2026-08-31)

**Note:** Version bump only for package @markuplint/jsx-parser

# [5.0.0-rc.6](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.5...v5.0.0-rc.6) (2026-08-30)

**Note:** Version bump only for package @markuplint/jsx-parser

# [5.0.0-rc.5](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.4...v5.0.0-rc.5) (2026-08-28)

**Note:** Version bump only for package @markuplint/jsx-parser

# [5.0.0-rc.4](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.3...v5.0.0-rc.4) (2026-04-19)

**Note:** Version bump only for package @markuplint/jsx-parser

# [5.0.0-rc.3](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.2...v5.0.0-rc.3) (2026-04-19)

**Note:** Version bump only for package @markuplint/jsx-parser

# [5.0.0-rc.2](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.1...v5.0.0-rc.2) (2026-04-15)

**Note:** Version bump only for package @markuplint/jsx-parser

# [5.0.0-rc.1](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.0...v5.0.0-rc.1) (2026-03-27)

- feat!: adapt framework parsers to UUID-based node references ([6d543b8](https://github.com/markuplint/markuplint/commit/6d543b8c11506fe113d0ceeae3526f552f4ee26d))

### BREAKING CHANGES

- Parser output no longer contains parentNode/pairNode
  object references. Use parentNodeUuid/pairNodeUuid string fields instead.

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>

# [5.0.0-rc.0](https://github.com/markuplint/markuplint/compare/v5.0.0-alpha.3...v5.0.0-rc.0) (2026-03-12)

**Note:** Version bump only for package @markuplint/jsx-parser

# [5.0.0-alpha.3](https://github.com/markuplint/markuplint/compare/v5.0.0-alpha.2...v5.0.0-alpha.3) (2026-02-26)

**Note:** Version bump only for package @markuplint/jsx-parser

# [5.0.0-alpha.2](https://github.com/markuplint/markuplint/compare/v5.0.0-alpha.1...v5.0.0-alpha.2) (2026-02-23)

**Note:** Version bump only for package @markuplint/jsx-parser

# [5.0.0-alpha.1](https://github.com/markuplint/markuplint/compare/v5.0.0-alpha.0...v5.0.0-alpha.1) (2026-02-22)

**Note:** Version bump only for package @markuplint/jsx-parser

# [5.0.0-alpha.0](https://github.com/markuplint/markuplint/compare/v4.14.1...v5.0.0-alpha.0) (2026-02-20)

### Bug Fixes

- **jsx-parser:** add type assertion for error.location in parseError ([7fc2d5c](https://github.com/markuplint/markuplint/commit/7fc2d5c5c01cf3877ce28a218884acae313f39ea))
- **jsx-parser:** use error.location instead of getter properties for parse error position ([674ad9a](https://github.com/markuplint/markuplint/commit/674ad9a5b9d71feda6d3f64839896e962a4d9f63))
- **ml-core:** improve detection of namespace ([5b507ad](https://github.com/markuplint/markuplint/commit/5b507ad7c19c5015b8ce587845d901e31dfa6518))

- refactor(jsx-parser)!: update blockBehavior comment for new API ([efab137](https://github.com/markuplint/markuplint/commit/efab137c748647f64d6b4fbbcb0f48fc7f7a5217))

### Features

- **jsx-parser:** support loop blocks ([8b287a8](https://github.com/markuplint/markuplint/commit/8b287a811bab67a17a8dd9372058721e4416ab70))

### BREAKING CHANGES

- Replace conditionalType reference with
  blockBehavior in TODO comment.

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>

## [4.7.23](https://github.com/markuplint/markuplint/compare/@markuplint/jsx-parser@4.7.22...@markuplint/jsx-parser@4.7.23) (2026-02-10)

**Note:** Version bump only for package @markuplint/jsx-parser

## [4.7.22](https://github.com/markuplint/markuplint/compare/@markuplint/jsx-parser@4.7.21...@markuplint/jsx-parser@4.7.22) (2025-11-05)

**Note:** Version bump only for package @markuplint/jsx-parser

## [4.7.21](https://github.com/markuplint/markuplint/compare/@markuplint/jsx-parser@4.7.20...@markuplint/jsx-parser@4.7.21) (2025-08-24)

**Note:** Version bump only for package @markuplint/jsx-parser

## [4.7.20](https://github.com/markuplint/markuplint/compare/@markuplint/jsx-parser@4.7.19...@markuplint/jsx-parser@4.7.20) (2025-08-13)

### Bug Fixes

- ensure that each `clean` command correctly removes build files ([110b78e](https://github.com/markuplint/markuplint/commit/110b78e85379d29a84ca68325127344a87a570b6))

## [4.7.19](https://github.com/markuplint/markuplint/compare/@markuplint/jsx-parser@4.7.18...@markuplint/jsx-parser@4.7.19) (2025-04-13)

**Note:** Version bump only for package @markuplint/jsx-parser

## [4.7.18](https://github.com/markuplint/markuplint/compare/@markuplint/jsx-parser@4.7.17...@markuplint/jsx-parser@4.7.18) (2025-03-09)

**Note:** Version bump only for package @markuplint/jsx-parser

## [4.7.17](https://github.com/markuplint/markuplint/compare/@markuplint/jsx-parser@4.7.16...@markuplint/jsx-parser@4.7.17) (2025-02-27)

**Note:** Version bump only for package @markuplint/jsx-parser

## [4.7.16](https://github.com/markuplint/markuplint/compare/@markuplint/jsx-parser@4.7.15...@markuplint/jsx-parser@4.7.16) (2025-02-11)

**Note:** Version bump only for package @markuplint/jsx-parser

## [4.7.15](https://github.com/markuplint/markuplint/compare/@markuplint/jsx-parser@4.7.14...@markuplint/jsx-parser@4.7.15) (2025-02-04)

**Note:** Version bump only for package @markuplint/jsx-parser

## [4.7.14](https://github.com/markuplint/markuplint/compare/@markuplint/jsx-parser@4.7.13...@markuplint/jsx-parser@4.7.14) (2024-12-04)

**Note:** Version bump only for package @markuplint/jsx-parser

## [4.7.13](https://github.com/markuplint/markuplint/compare/@markuplint/jsx-parser@4.7.12...@markuplint/jsx-parser@4.7.13) (2024-11-17)

**Note:** Version bump only for package @markuplint/jsx-parser

## [4.7.12](https://github.com/markuplint/markuplint/compare/@markuplint/jsx-parser@4.7.11...@markuplint/jsx-parser@4.7.12) (2024-10-31)

**Note:** Version bump only for package @markuplint/jsx-parser

## [4.7.11](https://github.com/markuplint/markuplint/compare/@markuplint/jsx-parser@4.7.10...@markuplint/jsx-parser@4.7.11) (2024-10-28)

**Note:** Version bump only for package @markuplint/jsx-parser

## [4.7.10](https://github.com/markuplint/markuplint/compare/@markuplint/jsx-parser@4.7.9...@markuplint/jsx-parser@4.7.10) (2024-10-27)

**Note:** Version bump only for package @markuplint/jsx-parser

## [4.7.9](https://github.com/markuplint/markuplint/compare/@markuplint/jsx-parser@4.7.8...@markuplint/jsx-parser@4.7.9) (2024-10-15)

**Note:** Version bump only for package @markuplint/jsx-parser

## [4.7.8](https://github.com/markuplint/markuplint/compare/@markuplint/jsx-parser@4.7.7...@markuplint/jsx-parser@4.7.8) (2024-10-14)

**Note:** Version bump only for package @markuplint/jsx-parser

## [4.7.7](https://github.com/markuplint/markuplint/compare/@markuplint/jsx-parser@4.7.6...@markuplint/jsx-parser@4.7.7) (2024-09-23)

**Note:** Version bump only for package @markuplint/jsx-parser

## [4.7.6](https://github.com/markuplint/markuplint/compare/@markuplint/jsx-parser@4.7.5...@markuplint/jsx-parser@4.7.6) (2024-09-02)

**Note:** Version bump only for package @markuplint/jsx-parser

## [4.7.5](https://github.com/markuplint/markuplint/compare/@markuplint/jsx-parser@4.7.4...@markuplint/jsx-parser@4.7.5) (2024-06-25)

**Note:** Version bump only for package @markuplint/jsx-parser

## [4.7.4](https://github.com/markuplint/markuplint/compare/@markuplint/jsx-parser@4.7.3...@markuplint/jsx-parser@4.7.4) (2024-06-09)

### Bug Fixes

- fix to export type files ([eff4bbf](https://github.com/markuplint/markuplint/commit/eff4bbfd127574809dc5e15d7cafe87699758ee0))

## [4.7.3](https://github.com/markuplint/markuplint/compare/@markuplint/jsx-parser@4.7.2...@markuplint/jsx-parser@4.7.3) (2024-05-28)

**Note:** Version bump only for package @markuplint/jsx-parser

## [4.7.2](https://github.com/markuplint/markuplint/compare/@markuplint/jsx-parser@4.7.1...@markuplint/jsx-parser@4.7.2) (2024-05-12)

**Note:** Version bump only for package @markuplint/jsx-parser

## [4.7.1](https://github.com/markuplint/markuplint/compare/@markuplint/jsx-parser@4.7.1-alpha.0...@markuplint/jsx-parser@4.7.1) (2024-05-04)

**Note:** Version bump only for package @markuplint/jsx-parser

## [4.7.1-alpha.0](https://github.com/markuplint/markuplint/compare/@markuplint/jsx-parser@4.7.0...@markuplint/jsx-parser@4.7.1-alpha.0) (2024-05-04)

**Note:** Version bump only for package @markuplint/jsx-parser
