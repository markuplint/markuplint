# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

# [5.12.0](https://github.com/markuplint/markuplint/compare/v5.11.0...v5.12.0) (2027-01-01)

### Bug Fixes

* **vue-parser:** decode the attribute values of a scanned component ([fd68b0a](https://github.com/markuplint/markuplint/commit/fd68b0ad70ff6e0d0db4ed996a42dfe04157d4a8))
* **vue-parser:** keep the name of a slot as it is written ([6466f6f](https://github.com/markuplint/markuplint/commit/6466f6f15cbd8f433af7c2f5e2a897a1cd28df94))
* **vue-parser:** read every comment, and a file whatever is before its template ([e047c91](https://github.com/markuplint/markuplint/commit/e047c911ca55b57c474f2e2d83c1abf087e2648a))
* **vue-parser:** read the SVG at a root, a name in a string, and a file that ends in an end tag ([351bbb5](https://github.com/markuplint/markuplint/commit/351bbb5b5f71098f0c39d31934491beecbaf2f87))
* **vue-parser:** take an empty script setup for none ([1823323](https://github.com/markuplint/markuplint/commit/1823323a4bd9e98a592de184ded98cbf044355a7))
* **vue-parser:** tell that a mustache renders no element ([0f7ef14](https://github.com/markuplint/markuplint/commit/0f7ef14e9f996ca5d4c636c7bc3497cff8e00144))

### Features

* **vue-parser:** read the text as the compiler of Vue writes it ([bea576a](https://github.com/markuplint/markuplint/commit/bea576a5fb1872855b7ee7eefc709d1014f93c19))
* **vue-parser:** tell the slot that a component names itself, and the tree of a template ([2d2c2a3](https://github.com/markuplint/markuplint/commit/2d2c2a38e6512775699562567102003132b0946b))


# [5.11.0](https://github.com/markuplint/markuplint/compare/v5.10.0...v5.11.0) (2026-12-19)

**Note:** Version bump only for package @markuplint/vue-parser





# [5.10.0](https://github.com/markuplint/markuplint/compare/v5.9.0...v5.10.0) (2026-12-17)

**Note:** Version bump only for package @markuplint/vue-parser





# [5.9.0](https://github.com/markuplint/markuplint/compare/v5.8.0...v5.9.0) (2026-12-07)

**Note:** Version bump only for package @markuplint/vue-parser





# [5.8.0](https://github.com/markuplint/markuplint/compare/v5.7.0...v5.8.0) (2026-12-02)

**Note:** Version bump only for package @markuplint/vue-parser





# [5.7.0](https://github.com/markuplint/markuplint/compare/v5.6.1...v5.7.0) (2026-11-30)

### Bug Fixes

* follow foreignObject only in JSX, MDX and Svelte ([81531d7](https://github.com/markuplint/markuplint/commit/81531d72b56e5d3db8d14be8989ae6e02e77acc5))
* give the component scanners the encoding of an annotation-xml ([064d75e](https://github.com/markuplint/markuplint/commit/064d75e24c42119cc83d78a4acca7c89c31d1ec9))
* **vue-parser:** declare templateContent and the behavior of v-if and v-for ([da41d7e](https://github.com/markuplint/markuplint/commit/da41d7ed496541a18d09a9104b7a98d13a2d86cf))
* **vue-parser:** hand over the text as the compiler of Vue reads it ([3816ec3](https://github.com/markuplint/markuplint/commit/3816ec35b0fe581145e3ebd5f318bfd49783d1a4))

### Features

* **vue-parser:** keep the first of two attributes of one key ([bfde66c](https://github.com/markuplint/markuplint/commit/bfde66cea48b99c7cae112b1a6c21b1dd055b7d5))
* **vue-parser:** say that the built-in components render what they are given ([59e1209](https://github.com/markuplint/markuplint/commit/59e12093dac00e2412b7e7976e756baf8abee7e2))
* **vue-parser:** say whether a template is rendered away and which slot it passes to ([e2d2040](https://github.com/markuplint/markuplint/commit/e2d2040233c37304a659684faeaffa8214349d76))


## [5.6.1](https://github.com/markuplint/markuplint/compare/v5.6.0...v5.6.1) (2026-11-13)

**Note:** Version bump only for package @markuplint/vue-parser





# [5.6.0](https://github.com/markuplint/markuplint/compare/v5.5.0...v5.6.0) (2026-11-12)

### Bug Fixes

* **vue-parser:** treat slot as a fragment ([0f5e7b2](https://github.com/markuplint/markuplint/commit/0f5e7b2748ddac50bbb276febfcd20bdccf51c5d))

### Features

* **vue-parser:** declare that slot is the placeholder of the framework ([cb12dd5](https://github.com/markuplint/markuplint/commit/cb12dd5016d48525905ab3fca578cb1da2bad369))


# [5.5.0](https://github.com/markuplint/markuplint/compare/v5.4.0...v5.5.0) (2026-11-10)

### Bug Fixes

* **vue-parser:** treat a style and a script of the template as code that the compiler removes ([44315f6](https://github.com/markuplint/markuplint/commit/44315f692b852ec85f282d2632cf71e09f830594))


# [5.4.0](https://github.com/markuplint/markuplint/compare/v5.3.0...v5.4.0) (2026-10-29)

**Note:** Version bump only for package @markuplint/vue-parser





# [5.3.0](https://github.com/markuplint/markuplint/compare/v5.2.0...v5.3.0) (2026-10-21)

### Bug Fixes

* make published packages loadable from require() and put types first ([723106f](https://github.com/markuplint/markuplint/commit/723106f51aac4e60dc02db2c1a894617368b0253)), closes [#4198](https://github.com/markuplint/markuplint/issues/4198)
* **vue-parser:** do not report a root that is neither a component nor an element ([325825f](https://github.com/markuplint/markuplint/commit/325825ffa5a3e7d23f4b38fc1d5d80cf9fbeeacc))
* **vue-parser:** take every tag that Vue resolves to a component for one ([0e79724](https://github.com/markuplint/markuplint/commit/0e79724b292344c0cf2dc0ca82d173d0e0add462))

### Features

* **parser-utils:** let a parser say how an attribute name gets into the DOM ([abd81e5](https://github.com/markuplint/markuplint/commit/abd81e5d20f4ffeb0ba878e77fd4122c1a803a9f))
* **vue-parser:** report the lang of the script setup block from the component scanner ([45a8273](https://github.com/markuplint/markuplint/commit/45a827388329cc4beb8c245e23c500d267648412))


# [5.2.0](https://github.com/markuplint/markuplint/compare/v5.1.1...v5.2.0) (2026-10-13)

### Bug Fixes

- use caret ranges for third-party dependencies of published packages ([5fb5d2e](https://github.com/markuplint/markuplint/commit/5fb5d2ee81eaeea45fe7256a40dd41c95ff0d672))

### Features

- **vue-parser:** report the namespace of a slot wrapper ([9baec0b](https://github.com/markuplint/markuplint/commit/9baec0b3611bd8f378933d1d8e82de2384627252))

## [5.1.1](https://github.com/markuplint/markuplint/compare/v5.1.0...v5.1.1) (2026-10-09)

**Note:** Version bump only for package @markuplint/vue-parser

# [5.1.0](https://github.com/markuplint/markuplint/compare/v5.0.1...v5.1.0) (2026-10-08)

### Bug Fixes

- **vue-parser:** merge a static and a bound attribute of the same name ([4adc718](https://github.com/markuplint/markuplint/commit/4adc718e99768a06deee3dae2b1a92dd86d1f9fa)), closes [#4058](https://github.com/markuplint/markuplint/issues/4058)

### Features

- **vue-parser:** report a bound attribute as dynamic under its own name ([8246612](https://github.com/markuplint/markuplint/commit/824661259b3893971beb3acf0f2eb5581d56a5e6)), closes [#4058](https://github.com/markuplint/markuplint/issues/4058)
- **vue-parser:** report the expression, the spreads of the root, and whether it has siblings ([b811d81](https://github.com/markuplint/markuplint/commit/b811d81363bea86e57a2652086e13dbb5f5d90e0))
- **vue-parser:** report the slot wrappers and the direct children of the root ([7930ee7](https://github.com/markuplint/markuplint/commit/7930ee7b352292cbcc975e89c4976f101b19882b)), closes [#4054](https://github.com/markuplint/markuplint/issues/4054)

## [5.0.1](https://github.com/markuplint/markuplint/compare/v5.0.0...v5.0.1) (2026-09-22)

**Note:** Version bump only for package @markuplint/vue-parser

# [5.0.0](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.7...v5.0.0) (2026-09-11)

**Note:** Version bump only for package @markuplint/vue-parser

# [5.0.0-rc.7](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.6...v5.0.0-rc.7) (2026-08-31)

**Note:** Version bump only for package @markuplint/vue-parser

# [5.0.0-rc.6](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.5...v5.0.0-rc.6) (2026-08-30)

**Note:** Version bump only for package @markuplint/vue-parser

# [5.0.0-rc.5](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.4...v5.0.0-rc.5) (2026-08-28)

**Note:** Version bump only for package @markuplint/vue-parser

# [5.0.0-rc.4](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.3...v5.0.0-rc.4) (2026-04-19)

**Note:** Version bump only for package @markuplint/vue-parser

# [5.0.0-rc.3](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.2...v5.0.0-rc.3) (2026-04-19)

**Note:** Version bump only for package @markuplint/vue-parser

# [5.0.0-rc.2](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.1...v5.0.0-rc.2) (2026-04-15)

**Note:** Version bump only for package @markuplint/vue-parser

# [5.0.0-rc.1](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.0...v5.0.0-rc.1) (2026-03-27)

- feat!: adapt framework parsers to UUID-based node references ([6d543b8](https://github.com/markuplint/markuplint/commit/6d543b8c11506fe113d0ceeae3526f552f4ee26d))

### Features

- **vue-parser:** add component-scanner subpath export for pretenders auto scan ([ac8e0f5](https://github.com/markuplint/markuplint/commit/ac8e0f52be19cc0714593e26066f2f8cef9c96cd))

### BREAKING CHANGES

- Parser output no longer contains parentNode/pairNode
  object references. Use parentNodeUuid/pairNodeUuid string fields instead.

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>

# [5.0.0-rc.0](https://github.com/markuplint/markuplint/compare/v5.0.0-alpha.3...v5.0.0-rc.0) (2026-03-12)

**Note:** Version bump only for package @markuplint/vue-parser

# [5.0.0-alpha.3](https://github.com/markuplint/markuplint/compare/v5.0.0-alpha.2...v5.0.0-alpha.3) (2026-02-26)

**Note:** Version bump only for package @markuplint/vue-parser

# [5.0.0-alpha.2](https://github.com/markuplint/markuplint/compare/v5.0.0-alpha.1...v5.0.0-alpha.2) (2026-02-23)

**Note:** Version bump only for package @markuplint/vue-parser

# [5.0.0-alpha.1](https://github.com/markuplint/markuplint/compare/v5.0.0-alpha.0...v5.0.0-alpha.1) (2026-02-22)

**Note:** Version bump only for package @markuplint/vue-parser

# [5.0.0-alpha.0](https://github.com/markuplint/markuplint/compare/v4.14.1...v5.0.0-alpha.0) (2026-02-20)

### Bug Fixes

- **ml-core:** improve detection of namespace ([5b507ad](https://github.com/markuplint/markuplint/commit/5b507ad7c19c5015b8ce587845d901e31dfa6518))
- **vue-parser:** update vue-eslint-parser to 10.3.0 and fix TS4053 errors ([b4633ea](https://github.com/markuplint/markuplint/commit/b4633eaeeb55c3b969127071094fde8e51bfb451))

- refactor(vue-parser)!: update for simplified AST token properties ([b7e52df](https://github.com/markuplint/markuplint/commit/b7e52df21b6af0a4f2b61b327e60ed609f4359cc))

### BREAKING CHANGES

- Replace startOffset/endOffset with offset and
  offset + raw.length in flattenNodes comment handling.

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>

## [4.6.23](https://github.com/markuplint/markuplint/compare/@markuplint/vue-parser@4.6.22...@markuplint/vue-parser@4.6.23) (2026-02-10)

**Note:** Version bump only for package @markuplint/vue-parser

## [4.6.22](https://github.com/markuplint/markuplint/compare/@markuplint/vue-parser@4.6.21...@markuplint/vue-parser@4.6.22) (2025-11-05)

**Note:** Version bump only for package @markuplint/vue-parser

## [4.6.21](https://github.com/markuplint/markuplint/compare/@markuplint/vue-parser@4.6.20...@markuplint/vue-parser@4.6.21) (2025-08-24)

**Note:** Version bump only for package @markuplint/vue-parser

## [4.6.20](https://github.com/markuplint/markuplint/compare/@markuplint/vue-parser@4.6.19...@markuplint/vue-parser@4.6.20) (2025-08-13)

### Bug Fixes

- ensure that each `clean` command correctly removes build files ([110b78e](https://github.com/markuplint/markuplint/commit/110b78e85379d29a84ca68325127344a87a570b6))

## [4.6.19](https://github.com/markuplint/markuplint/compare/@markuplint/vue-parser@4.6.18...@markuplint/vue-parser@4.6.19) (2025-04-13)

**Note:** Version bump only for package @markuplint/vue-parser

## [4.6.18](https://github.com/markuplint/markuplint/compare/@markuplint/vue-parser@4.6.17...@markuplint/vue-parser@4.6.18) (2025-03-09)

**Note:** Version bump only for package @markuplint/vue-parser

## [4.6.17](https://github.com/markuplint/markuplint/compare/@markuplint/vue-parser@4.6.16...@markuplint/vue-parser@4.6.17) (2025-02-27)

**Note:** Version bump only for package @markuplint/vue-parser

## [4.6.16](https://github.com/markuplint/markuplint/compare/@markuplint/vue-parser@4.6.15...@markuplint/vue-parser@4.6.16) (2025-02-11)

**Note:** Version bump only for package @markuplint/vue-parser

## [4.6.15](https://github.com/markuplint/markuplint/compare/@markuplint/vue-parser@4.6.14...@markuplint/vue-parser@4.6.15) (2025-02-04)

**Note:** Version bump only for package @markuplint/vue-parser

## [4.6.14](https://github.com/markuplint/markuplint/compare/@markuplint/vue-parser@4.6.13...@markuplint/vue-parser@4.6.14) (2024-12-04)

**Note:** Version bump only for package @markuplint/vue-parser

## [4.6.13](https://github.com/markuplint/markuplint/compare/@markuplint/vue-parser@4.6.12...@markuplint/vue-parser@4.6.13) (2024-11-17)

**Note:** Version bump only for package @markuplint/vue-parser

## [4.6.12](https://github.com/markuplint/markuplint/compare/@markuplint/vue-parser@4.6.11...@markuplint/vue-parser@4.6.12) (2024-10-31)

**Note:** Version bump only for package @markuplint/vue-parser

## [4.6.11](https://github.com/markuplint/markuplint/compare/@markuplint/vue-parser@4.6.10...@markuplint/vue-parser@4.6.11) (2024-10-28)

**Note:** Version bump only for package @markuplint/vue-parser

## [4.6.10](https://github.com/markuplint/markuplint/compare/@markuplint/vue-parser@4.6.9...@markuplint/vue-parser@4.6.10) (2024-10-27)

**Note:** Version bump only for package @markuplint/vue-parser

## [4.6.9](https://github.com/markuplint/markuplint/compare/@markuplint/vue-parser@4.6.8...@markuplint/vue-parser@4.6.9) (2024-10-15)

**Note:** Version bump only for package @markuplint/vue-parser

## [4.6.8](https://github.com/markuplint/markuplint/compare/@markuplint/vue-parser@4.6.7...@markuplint/vue-parser@4.6.8) (2024-10-14)

**Note:** Version bump only for package @markuplint/vue-parser

## [4.6.7](https://github.com/markuplint/markuplint/compare/@markuplint/vue-parser@4.6.6...@markuplint/vue-parser@4.6.7) (2024-09-23)

**Note:** Version bump only for package @markuplint/vue-parser

## [4.6.6](https://github.com/markuplint/markuplint/compare/@markuplint/vue-parser@4.6.5...@markuplint/vue-parser@4.6.6) (2024-09-02)

**Note:** Version bump only for package @markuplint/vue-parser

## [4.6.5](https://github.com/markuplint/markuplint/compare/@markuplint/vue-parser@4.6.4...@markuplint/vue-parser@4.6.5) (2024-06-25)

**Note:** Version bump only for package @markuplint/vue-parser

## [4.6.4](https://github.com/markuplint/markuplint/compare/@markuplint/vue-parser@4.6.3...@markuplint/vue-parser@4.6.4) (2024-06-09)

### Bug Fixes

- fix to export type files ([eff4bbf](https://github.com/markuplint/markuplint/commit/eff4bbfd127574809dc5e15d7cafe87699758ee0))

## [4.6.3](https://github.com/markuplint/markuplint/compare/@markuplint/vue-parser@4.6.2...@markuplint/vue-parser@4.6.3) (2024-05-28)

**Note:** Version bump only for package @markuplint/vue-parser

## [4.6.2](https://github.com/markuplint/markuplint/compare/@markuplint/vue-parser@4.6.1...@markuplint/vue-parser@4.6.2) (2024-05-12)

**Note:** Version bump only for package @markuplint/vue-parser

## [4.6.1](https://github.com/markuplint/markuplint/compare/@markuplint/vue-parser@4.6.1-alpha.0...@markuplint/vue-parser@4.6.1) (2024-05-04)

**Note:** Version bump only for package @markuplint/vue-parser

## [4.6.1-alpha.0](https://github.com/markuplint/markuplint/compare/@markuplint/vue-parser@4.6.0...@markuplint/vue-parser@4.6.1-alpha.0) (2024-05-04)

**Note:** Version bump only for package @markuplint/vue-parser
