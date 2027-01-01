# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

# [5.12.0](https://github.com/markuplint/markuplint/compare/v5.11.0...v5.12.0) (2027-01-01)

### Bug Fixes

* **astro-parser:** decode the attribute values of a scanned component ([97f4670](https://github.com/markuplint/markuplint/commit/97f467045c675fc66d2902f60d255546ba9c831f))
* **astro-parser:** do not judge what is given to a function by its parent ([60f862b](https://github.com/markuplint/markuplint/commit/60f862ba4fa6b392ae17f53e9a619ea52cc9cc81))
* **astro-parser:** do not take an element for one where it is only prepared ([b12e484](https://github.com/markuplint/markuplint/commit/b12e484e7e367d82e09849cd04f662df2ce4d134)), closes [#5610](https://github.com/markuplint/markuplint/issues/5610)
* **astro-parser:** give a syntax error the position of the character that is wrong ([dc3debe](https://github.com/markuplint/markuplint/commit/dc3debe8875e7a2b0ee71e6f3ae6d15edd43eec2))
* **astro-parser:** keep the markup of an element out of the code around it ([512640f](https://github.com/markuplint/markuplint/commit/512640f2c8f9e7ca2a86da52e72c5054a1fc607c))
* **astro-parser:** read `<image src>` as an `img` ([d82a63a](https://github.com/markuplint/markuplint/commit/d82a63a9cda5b546f602edcbb99637b99551069a))
* **astro-parser:** read a spread as every other value in braces ([4bcbda5](https://github.com/markuplint/markuplint/commit/4bcbda55cf35dbc874a4238fd94fe3d247e8e456))
* **astro-parser:** read a template literal and a comment in a tag as Astro does ([259901e](https://github.com/markuplint/markuplint/commit/259901e1a1923c24321c8057e0c81c6ec14bae31))
* **astro-parser:** read the elements beside each other in an expression as siblings ([8640651](https://github.com/markuplint/markuplint/commit/8640651a9fc1fe3ef9d4702cec10612d891ee5d5))
* **astro-parser:** read the SVG at the root of a component as SVG ([1b92027](https://github.com/markuplint/markuplint/commit/1b9202793c15057235feb0928308d4accc608b80))
* **astro-parser:** tell an expression that renders no element but those written in it ([fb2192e](https://github.com/markuplint/markuplint/commit/fb2192e205079224e8eb8431c2372ead91b67909))
* **astro-parser:** tell that nothing but elements comes after the first one of an expression ([252742d](https://github.com/markuplint/markuplint/commit/252742d7035c26293c8fb5a3cc70927252122d30))
* **astro-parser:** treat containertimingignore and credentialless as Boolean attributes ([0c3dc6d](https://github.com/markuplint/markuplint/commit/0c3dc6ddde1a3269e0034481284c7ada981be388))
* **parser-utils:** read the code of an expression up to its end after a comment ([7c517f6](https://github.com/markuplint/markuplint/commit/7c517f6c151b56865a66235b4f104250890c5875))

### Features

* **astro-parser:** read the markup as the compiler of Astro 7 writes it ([8b0b4c4](https://github.com/markuplint/markuplint/commit/8b0b4c4bce486313d204bd5a2d16e9804b6f6e2e))
* **astro-parser:** tell the names that a template declares ([1ca4814](https://github.com/markuplint/markuplint/commit/1ca481482f9f37a3fff8a9991e2d192871aacb4a))


# [5.11.0](https://github.com/markuplint/markuplint/compare/v5.10.0...v5.11.0) (2026-12-19)

### Bug Fixes

* **astro-parser:** render autolocate and watch literals as Astro does ([8d45241](https://github.com/markuplint/markuplint/commit/8d45241604e7fc5c0aebd7633f7d2cd5b17b839a))

### Features

* render a defaultchecked literal as each framework does ([4fd12e2](https://github.com/markuplint/markuplint/commit/4fd12e2d4f5845caa75fab67a92e887cf7a32ce9)), closes [#5171](https://github.com/markuplint/markuplint/issues/5171)
* render a defaultindeterminate literal as each framework does ([b8fce9c](https://github.com/markuplint/markuplint/commit/b8fce9c879352ca2241a7717a4b0a9681fcff489))
* render a drawable literal as each framework does ([4dff3d7](https://github.com/markuplint/markuplint/commit/4dff3d7f5d8e55cecfa94602a9714f3b3f8c81d5))


# [5.10.0](https://github.com/markuplint/markuplint/compare/v5.9.0...v5.10.0) (2026-12-17)

**Note:** Version bump only for package @markuplint/astro-parser





# [5.9.0](https://github.com/markuplint/markuplint/compare/v5.8.0...v5.9.0) (2026-12-07)

**Note:** Version bump only for package @markuplint/astro-parser





# [5.8.0](https://github.com/markuplint/markuplint/compare/v5.7.0...v5.8.0) (2026-12-02)

**Note:** Version bump only for package @markuplint/astro-parser





# [5.7.0](https://github.com/markuplint/markuplint/compare/v5.6.1...v5.7.0) (2026-11-30)

### Bug Fixes

* **astro-parser:** declare set:html as an attribute that replaces the children with markup ([c95f8f5](https://github.com/markuplint/markuplint/commit/c95f8f587a7553e719373a0a13107038d8f138dc)), closes [#4847](https://github.com/markuplint/markuplint/issues/4847)
* **astro-parser:** give a component the last of two attributes as written, and merge class:list ([8b95b9f](https://github.com/markuplint/markuplint/commit/8b95b9f0aca3674189f0433147482799a7b259b0)), closes [#4929](https://github.com/markuplint/markuplint/issues/4929)
* **astro-parser:** render webkitdirectory as a string ([b08db41](https://github.com/markuplint/markuplint/commit/b08db41c2874dd31df89f64cdbc7c2b59bfbd94d)), closes [#4678](https://github.com/markuplint/markuplint/issues/4678) [#4678](https://github.com/markuplint/markuplint/issues/4678)
* follow foreignObject only in JSX, MDX and Svelte ([81531d7](https://github.com/markuplint/markuplint/commit/81531d72b56e5d3db8d14be8989ae6e02e77acc5))
* give the component scanners the encoding of an annotation-xml ([064d75e](https://github.com/markuplint/markuplint/commit/064d75e24c42119cc83d78a4acca7c89c31d1ec9))

### Features

* **astro-parser:** render customelementregistry as a string as Astro does ([fe9eb85](https://github.com/markuplint/markuplint/commit/fe9eb853a34c21a28b3f13deb68561158a039dac))


## [5.6.1](https://github.com/markuplint/markuplint/compare/v5.6.0...v5.6.1) (2026-11-13)

**Note:** Version bump only for package @markuplint/astro-parser





# [5.6.0](https://github.com/markuplint/markuplint/compare/v5.5.0...v5.6.0) (2026-11-12)

### Bug Fixes

* **astro-parser:** treat Fragment and slot as fragments ([7084830](https://github.com/markuplint/markuplint/commit/7084830c0f96cfb79be9cd9d7e177c5bc6b0a010))

### Features

* **astro-parser:** declare that slot is the placeholder of the framework ([700448b](https://github.com/markuplint/markuplint/commit/700448b32d6704af5e14f24d3da613ad98ee7a12))


# [5.5.0](https://github.com/markuplint/markuplint/compare/v5.4.0...v5.5.0) (2026-11-10)

### Bug Fixes

* **astro-parser:** render popover on a custom element as a boolean attribute ([7c0ba29](https://github.com/markuplint/markuplint/commit/7c0ba29da70a7e90fff84164867317d28e9ff3ea))

### Features

* **astro-parser:** declare how Astro renders a literal written as code ([8989d17](https://github.com/markuplint/markuplint/commit/8989d179527a8d94e29ff4ed8bece36aafaa6315))


# [5.4.0](https://github.com/markuplint/markuplint/compare/v5.3.0...v5.4.0) (2026-10-29)

**Note:** Version bump only for package @markuplint/astro-parser





# [5.3.0](https://github.com/markuplint/markuplint/compare/v5.2.0...v5.3.0) (2026-10-21)

### Bug Fixes

* **astro-parser:** detect a frontmatter fence with trailing spaces and pin the guard boundaries ([23e6e0c](https://github.com/markuplint/markuplint/commit/23e6e0c3628ed3c9b3bad20d9381a505919146b1))
* **astro-parser:** do not report a root that is neither a component nor an element ([fdf141b](https://github.com/markuplint/markuplint/commit/fdf141b02eb0c9bb26812c4be748feac1c1584d6))
* **astro-parser:** migrate to astro-eslint-parser v3 ([f76792a](https://github.com/markuplint/markuplint/commit/f76792a01f823bb4e29103d1b4ce7ef6e33c8bda))
* make published packages loadable from require() and put types first ([723106f](https://github.com/markuplint/markuplint/commit/723106f51aac4e60dc02db2c1a894617368b0253)), closes [#4198](https://github.com/markuplint/markuplint/issues/4198)

### Features

* **astro-parser:** answer what a component name is by the rule of Astro ([5399070](https://github.com/markuplint/markuplint/commit/5399070fa1797cbd502379e9c469aba51693b92b))


# [5.2.0](https://github.com/markuplint/markuplint/compare/v5.1.1...v5.2.0) (2026-10-13)

### Bug Fixes

- use caret ranges for third-party dependencies of published packages ([5fb5d2e](https://github.com/markuplint/markuplint/commit/5fb5d2ee81eaeea45fe7256a40dd41c95ff0d672))

### Features

- **astro-parser:** report the namespace of a slot wrapper ([798c429](https://github.com/markuplint/markuplint/commit/798c429eceecf7bc2b2498c568116d91bcc79178))

## [5.1.1](https://github.com/markuplint/markuplint/compare/v5.1.0...v5.1.1) (2026-10-09)

**Note:** Version bump only for package @markuplint/astro-parser

# [5.1.0](https://github.com/markuplint/markuplint/compare/v5.0.1...v5.1.0) (2026-10-08)

### Bug Fixes

- **astro-parser:** keep XML-namespaced attributes as static attributes ([4cc4253](https://github.com/markuplint/markuplint/commit/4cc4253c18f0b190177a79290a170996d1db8d02)), closes [#4058](https://github.com/markuplint/markuplint/issues/4058)

### Features

- **astro-parser:** report an attribute with an expression value as dynamic ([18f0985](https://github.com/markuplint/markuplint/commit/18f0985d1877be0f9b2821ba555f1896a2379307)), closes [#4058](https://github.com/markuplint/markuplint/issues/4058)
- **astro-parser:** report the expression of a dynamic attribute and the spreads of the root ([994b3bb](https://github.com/markuplint/markuplint/commit/994b3bb8f8a83f8cf1596d63174d1b21257625d7))
- **astro-parser:** report the slot wrappers and the direct children of the root ([2572e32](https://github.com/markuplint/markuplint/commit/2572e328789631df2903b3d730210aff65502d42)), closes [#4054](https://github.com/markuplint/markuplint/issues/4054)

## [5.0.1](https://github.com/markuplint/markuplint/compare/v5.0.0...v5.0.1) (2026-09-22)

**Note:** Version bump only for package @markuplint/astro-parser

# [5.0.0](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.7...v5.0.0) (2026-09-11)

**Note:** Version bump only for package @markuplint/astro-parser

# [5.0.0-rc.7](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.6...v5.0.0-rc.7) (2026-08-31)

**Note:** Version bump only for package @markuplint/astro-parser

# [5.0.0-rc.6](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.5...v5.0.0-rc.6) (2026-08-30)

**Note:** Version bump only for package @markuplint/astro-parser

# [5.0.0-rc.5](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.4...v5.0.0-rc.5) (2026-08-28)

### Bug Fixes

- **astro-parser:** discriminate astro-eslint-parser ParseError from Tier 1 SyntaxError ([f961bf8](https://github.com/markuplint/markuplint/commit/f961bf8a89e3713565b06ff51bd214e6d69dea3e))
- **astro-parser:** preserve spread attributes containing TypeScript and expression-child siblings ([0e4c64d](https://github.com/markuplint/markuplint/commit/0e4c64d90f77f9350a4895f24ba07ec90eda6546)), closes [#3856](https://github.com/markuplint/markuplint/issues/3856)
- **astro-parser:** stop surfacing non-fatal Astro diagnostics as parse errors ([3a2c262](https://github.com/markuplint/markuplint/commit/3a2c262316e58196838ab075d5a554751cd976ac)), closes [#3834](https://github.com/markuplint/markuplint/issues/3834) [#3823](https://github.com/markuplint/markuplint/issues/3823)

# [5.0.0-rc.4](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.3...v5.0.0-rc.4) (2026-04-19)

**Note:** Version bump only for package @markuplint/astro-parser

# [5.0.0-rc.3](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.2...v5.0.0-rc.3) (2026-04-19)

**Note:** Version bump only for package @markuplint/astro-parser

# [5.0.0-rc.2](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.1...v5.0.0-rc.2) (2026-04-15)

**Note:** Version bump only for package @markuplint/astro-parser

# [5.0.0-rc.1](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.0...v5.0.0-rc.1) (2026-03-27)

- feat!: adapt framework parsers to UUID-based node references ([6d543b8](https://github.com/markuplint/markuplint/commit/6d543b8c11506fe113d0ceeae3526f552f4ee26d))

### Features

- **astro-parser:** add component-scanner subpath export for pretenders auto scan ([3d85bc5](https://github.com/markuplint/markuplint/commit/3d85bc5f5904c0157415de175227eedf89539cda))

### BREAKING CHANGES

- Parser output no longer contains parentNode/pairNode
  object references. Use parentNodeUuid/pairNodeUuid string fields instead.

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>

# [5.0.0-rc.0](https://github.com/markuplint/markuplint/compare/v5.0.0-alpha.3...v5.0.0-rc.0) (2026-03-12)

**Note:** Version bump only for package @markuplint/astro-parser

# [5.0.0-alpha.3](https://github.com/markuplint/markuplint/compare/v5.0.0-alpha.2...v5.0.0-alpha.3) (2026-02-26)

**Note:** Version bump only for package @markuplint/astro-parser

# [5.0.0-alpha.2](https://github.com/markuplint/markuplint/compare/v5.0.0-alpha.1...v5.0.0-alpha.2) (2026-02-23)

**Note:** Version bump only for package @markuplint/astro-parser

# [5.0.0-alpha.1](https://github.com/markuplint/markuplint/compare/v5.0.0-alpha.0...v5.0.0-alpha.1) (2026-02-22)

**Note:** Version bump only for package @markuplint/astro-parser

# [5.0.0-alpha.0](https://github.com/markuplint/markuplint/compare/v4.14.1...v5.0.0-alpha.0) (2026-02-20)

### Bug Fixes

- **ml-core:** improve detection of namespace ([5b507ad](https://github.com/markuplint/markuplint/commit/5b507ad7c19c5015b8ce587845d901e31dfa6518))

- refactor(astro-parser)!: update for simplified AST token properties ([4c05de1](https://github.com/markuplint/markuplint/commit/4c05de151d30233a8d4a184c4cb70c26de19b36b))

### Features

- **astro-parser:** support loop blocks ([ebe2eb6](https://github.com/markuplint/markuplint/commit/ebe2eb6b85aa32ff3f29964e333d058afe99d18b))

### BREAKING CHANGES

- Adapt to renamed token properties and remove
  selfClosingSolidus test.

* Token property access: startOffset -> offset, startLine -> line,
  startCol -> col
* Replace selfClosingSolidus check with tagCloseChar
* Remove selfClosingSolidus test case

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>

## [4.6.23](https://github.com/markuplint/markuplint/compare/@markuplint/astro-parser@4.6.22...@markuplint/astro-parser@4.6.23) (2026-02-10)

**Note:** Version bump only for package @markuplint/astro-parser

## [4.6.22](https://github.com/markuplint/markuplint/compare/@markuplint/astro-parser@4.6.21...@markuplint/astro-parser@4.6.22) (2025-11-05)

**Note:** Version bump only for package @markuplint/astro-parser

## [4.6.21](https://github.com/markuplint/markuplint/compare/@markuplint/astro-parser@4.6.20...@markuplint/astro-parser@4.6.21) (2025-08-24)

**Note:** Version bump only for package @markuplint/astro-parser

## [4.6.20](https://github.com/markuplint/markuplint/compare/@markuplint/astro-parser@4.6.19...@markuplint/astro-parser@4.6.20) (2025-08-13)

### Bug Fixes

- ensure that each `clean` command correctly removes build files ([110b78e](https://github.com/markuplint/markuplint/commit/110b78e85379d29a84ca68325127344a87a570b6))

## [4.6.19](https://github.com/markuplint/markuplint/compare/@markuplint/astro-parser@4.6.18...@markuplint/astro-parser@4.6.19) (2025-04-13)

**Note:** Version bump only for package @markuplint/astro-parser

## [4.6.18](https://github.com/markuplint/markuplint/compare/@markuplint/astro-parser@4.6.17...@markuplint/astro-parser@4.6.18) (2025-03-09)

**Note:** Version bump only for package @markuplint/astro-parser

## [4.6.17](https://github.com/markuplint/markuplint/compare/@markuplint/astro-parser@4.6.16...@markuplint/astro-parser@4.6.17) (2025-02-27)

**Note:** Version bump only for package @markuplint/astro-parser

## [4.6.16](https://github.com/markuplint/markuplint/compare/@markuplint/astro-parser@4.6.15...@markuplint/astro-parser@4.6.16) (2025-02-11)

**Note:** Version bump only for package @markuplint/astro-parser

## [4.6.15](https://github.com/markuplint/markuplint/compare/@markuplint/astro-parser@4.6.14...@markuplint/astro-parser@4.6.15) (2025-02-04)

**Note:** Version bump only for package @markuplint/astro-parser

## [4.6.14](https://github.com/markuplint/markuplint/compare/@markuplint/astro-parser@4.6.13...@markuplint/astro-parser@4.6.14) (2024-12-04)

**Note:** Version bump only for package @markuplint/astro-parser

## [4.6.13](https://github.com/markuplint/markuplint/compare/@markuplint/astro-parser@4.6.12...@markuplint/astro-parser@4.6.13) (2024-11-17)

**Note:** Version bump only for package @markuplint/astro-parser

## [4.6.12](https://github.com/markuplint/markuplint/compare/@markuplint/astro-parser@4.6.11...@markuplint/astro-parser@4.6.12) (2024-10-31)

**Note:** Version bump only for package @markuplint/astro-parser

## [4.6.11](https://github.com/markuplint/markuplint/compare/@markuplint/astro-parser@4.6.10...@markuplint/astro-parser@4.6.11) (2024-10-28)

**Note:** Version bump only for package @markuplint/astro-parser

## [4.6.10](https://github.com/markuplint/markuplint/compare/@markuplint/astro-parser@4.6.9...@markuplint/astro-parser@4.6.10) (2024-10-27)

**Note:** Version bump only for package @markuplint/astro-parser

## [4.6.9](https://github.com/markuplint/markuplint/compare/@markuplint/astro-parser@4.6.8...@markuplint/astro-parser@4.6.9) (2024-10-15)

**Note:** Version bump only for package @markuplint/astro-parser

## [4.6.8](https://github.com/markuplint/markuplint/compare/@markuplint/astro-parser@4.6.7...@markuplint/astro-parser@4.6.8) (2024-10-14)

**Note:** Version bump only for package @markuplint/astro-parser

## [4.6.7](https://github.com/markuplint/markuplint/compare/@markuplint/astro-parser@4.6.6...@markuplint/astro-parser@4.6.7) (2024-09-23)

**Note:** Version bump only for package @markuplint/astro-parser

## [4.6.6](https://github.com/markuplint/markuplint/compare/@markuplint/astro-parser@4.6.5...@markuplint/astro-parser@4.6.6) (2024-09-02)

**Note:** Version bump only for package @markuplint/astro-parser

## [4.6.5](https://github.com/markuplint/markuplint/compare/@markuplint/astro-parser@4.6.4...@markuplint/astro-parser@4.6.5) (2024-06-25)

**Note:** Version bump only for package @markuplint/astro-parser

## [4.6.4](https://github.com/markuplint/markuplint/compare/@markuplint/astro-parser@4.6.3...@markuplint/astro-parser@4.6.4) (2024-06-09)

### Bug Fixes

- fix to export type files ([eff4bbf](https://github.com/markuplint/markuplint/commit/eff4bbfd127574809dc5e15d7cafe87699758ee0))

## [4.6.3](https://github.com/markuplint/markuplint/compare/@markuplint/astro-parser@4.6.2...@markuplint/astro-parser@4.6.3) (2024-05-28)

**Note:** Version bump only for package @markuplint/astro-parser

## [4.6.2](https://github.com/markuplint/markuplint/compare/@markuplint/astro-parser@4.6.1...@markuplint/astro-parser@4.6.2) (2024-05-12)

**Note:** Version bump only for package @markuplint/astro-parser

## [4.6.1](https://github.com/markuplint/markuplint/compare/@markuplint/astro-parser@4.6.1-alpha.0...@markuplint/astro-parser@4.6.1) (2024-05-04)

**Note:** Version bump only for package @markuplint/astro-parser

## [4.6.1-alpha.0](https://github.com/markuplint/markuplint/compare/@markuplint/astro-parser@4.6.0...@markuplint/astro-parser@4.6.1-alpha.0) (2024-05-04)

**Note:** Version bump only for package @markuplint/astro-parser
