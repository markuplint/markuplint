# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

# [5.12.0](https://github.com/markuplint/markuplint/compare/v5.11.0...v5.12.0) (2027-01-01)

### Bug Fixes

* decide an allowed-in-body link by what is written ([4d7d2ae](https://github.com/markuplint/markuplint/commit/4d7d2ae19a6ba31232ac3e8b3d1601465e5cd2c2))
* **selector:** find what an element holds for `:has()` in a loop ([9830003](https://github.com/markuplint/markuplint/commit/98300036d0b3f9749337d6ce9f96c4974c221f86))
* **selector:** let :aria(has name) be answered without the name ([946b74f](https://github.com/markuplint/markuplint/commit/946b74f3386582b386a2851116d6f5751504d686))
* **selector:** make both directions of a combinator about the same two elements ([8cdc397](https://github.com/markuplint/markuplint/commit/8cdc397b93442672f158c2a8c602c6cd2148d8cd))
* **selector:** match a component as it is written only when the selector names it ([46367fa](https://github.com/markuplint/markuplint/commit/46367faae04bebce9c220ca89e26afdb6adc5243))
* **selector:** match an attribute with a namespace by the rules of Selectors ([b9e4534](https://github.com/markuplint/markuplint/commit/b9e4534d97c82c229c9cc0e40394a8c44810739d))
* **selector:** match no sibling that is never rendered with the element ([94810d3](https://github.com/markuplint/markuplint/commit/94810d3b4db9e54a66e12c2f8fe48df2d24fd092))
* **selector:** match relative selectors, attributes and names as CSS does ([59190c2](https://github.com/markuplint/markuplint/commit/59190c278f72658da27c64c15c792cd3c4c9f0ae))
* **selector:** match the combinators against the elements that are rendered ([b7e0390](https://github.com/markuplint/markuplint/commit/b7e03909e61cf0f9574788994b68822a004d015b))
* **selector:** reject invalid selectors when they are created ([e01524a](https://github.com/markuplint/markuplint/commit/e01524a6adba48ea8ddfd1d452b821ff48c63e90)), closes [#5566](https://github.com/markuplint/markuplint/issues/5566)
* **selector:** say in the message whether a selector can be supported ([8173893](https://github.com/markuplint/markuplint/commit/81738931f9e19f4e4dc7f87088c3d9d7d4168269))
* **selector:** take the parent of what is rendered elsewhere for not known ([6b0c232](https://github.com/markuplint/markuplint/commit/6b0c2325280cc2ecaa8b3fe018f49972f083c9b1))

### Features

* **selector:** add the :allowed-in-body pseudo-class ([e8c2724](https://github.com/markuplint/markuplint/commit/e8c2724261c2e353f31aeb8bebb40878dbe29014))
* **selector:** decide a condition by the known part of a value ([c578685](https://github.com/markuplint/markuplint/commit/c57868526371cfb24aba2c0217dd7b32a383c6bf))
* **selector:** tell that what is above the top of a piece of a page is not known ([e7fd62e](https://github.com/markuplint/markuplint/commit/e7fd62e975f5d2993ade1a550f94a94d6df08dfa))
* **selector:** tell whether another part fails beside a `:not()` ([767d407](https://github.com/markuplint/markuplint/commit/767d4071f6f6c10010bcd4c8c15f770021ffffc4))

### Performance Improvements

* **selector:** keep what a combinator finds, for a host whose tree does not change ([dd43190](https://github.com/markuplint/markuplint/commit/dd431905929e712cc172d2e50b51ad9c246e2a24))


# [5.11.0](https://github.com/markuplint/markuplint/compare/v5.10.0...v5.11.0) (2026-12-19)

**Note:** Version bump only for package @markuplint/selector





# [5.10.0](https://github.com/markuplint/markuplint/compare/v5.9.0...v5.10.0) (2026-12-17)

### Bug Fixes

* **selector:** do not read the code of a dynamic attribute value as its value ([069d16f](https://github.com/markuplint/markuplint/commit/069d16f84a8fe7d00b05ce717c01fe3a903debca))


# [5.9.0](https://github.com/markuplint/markuplint/compare/v5.8.0...v5.9.0) (2026-12-07)

### Bug Fixes

* **selector:** read a regexSelector with regexParser and keep the flags that are written ([b8a85f1](https://github.com/markuplint/markuplint/commit/b8a85f15a448b3fb6379207640c210fdb464facb))
* **selector:** reject arguments that pseudo-classes do not accept, and read unknown heading levels ([93d5c3a](https://github.com/markuplint/markuplint/commit/93d5c3a5b6274745a0abde7a7def3a14f1f60add)), closes [#5071](https://github.com/markuplint/markuplint/issues/5071) [#5072](https://github.com/markuplint/markuplint/issues/5072) [#5074](https://github.com/markuplint/markuplint/issues/5074) [#5073](https://github.com/markuplint/markuplint/issues/5073) [#5071](https://github.com/markuplint/markuplint/issues/5071) [#5072](https://github.com/markuplint/markuplint/issues/5072) [#5073](https://github.com/markuplint/markuplint/issues/5073) [#5074](https://github.com/markuplint/markuplint/issues/5074)

### Features

* **selector:** read each pseudo-class once and support :heading and :heading() ([041bfec](https://github.com/markuplint/markuplint/commit/041bfec1e76dcf9aff44575dec39309a5f07fbf9)), closes [#4573](https://github.com/markuplint/markuplint/issues/4573) [#5012](https://github.com/markuplint/markuplint/issues/5012)


# [5.8.0](https://github.com/markuplint/markuplint/compare/v5.7.0...v5.8.0) (2026-12-02)

**Note:** Version bump only for package @markuplint/selector





# [5.7.0](https://github.com/markuplint/markuplint/compare/v5.6.1...v5.7.0) (2026-11-30)

### Bug Fixes

* compare keywords ASCII case-insensitively in the types and the selector ([c8fd929](https://github.com/markuplint/markuplint/commit/c8fd929cd03b5f72dc6aa817e774621802444969))
* satisfy oxlint 1.93 no-useless-undefined rule ([c1dfacf](https://github.com/markuplint/markuplint/commit/c1dfacf3628f99febb0ba09d87d0dc907aada6ef))
* **selector:** match has name for an element whose name may be in a branch ([d56f12d](https://github.com/markuplint/markuplint/commit/d56f12d8f41589bfeda076234547faf8f00000cc))
* **selector:** match no attribute that another of its name overrides ([769e0af](https://github.com/markuplint/markuplint/commit/769e0af082c5783a7598dc3ac701fb0356d930d2)), closes [#4933](https://github.com/markuplint/markuplint/issues/4933)
* **selector:** split the value of [att~=val] on ASCII white space only ([0ba00dc](https://github.com/markuplint/markuplint/commit/0ba00dc920865cf964fc79f1cd87bdfaa6065510))
* **selector:** take the data of a text as given in isInterElementWhitespace ([8d6ccbb](https://github.com/markuplint/markuplint/commit/8d6ccbb5181e46c5b6e5573ab4852707bfbe0fe2)), closes [#32](https://github.com/markuplint/markuplint/issues/32) [#32](https://github.com/markuplint/markuplint/issues/32) [#x20](https://github.com/markuplint/markuplint/issues/x20)
* **selector:** treat an aria-labelledby that may refer to an unknown id as a name in :aria() ([3796d4a](https://github.com/markuplint/markuplint/commit/3796d4af22920c434517a3e990b41c58e8719f98)), closes [#4893](https://github.com/markuplint/markuplint/issues/4893)

### Features

* **shared:** decode an attribute value with where each character is written ([bb62c9e](https://github.com/markuplint/markuplint/commit/bb62c9e43de9700732767e549409da274860d29d))


## [5.6.1](https://github.com/markuplint/markuplint/compare/v5.6.0...v5.6.1) (2026-11-13)

**Note:** Version bump only for package @markuplint/selector





# [5.6.0](https://github.com/markuplint/markuplint/compare/v5.5.0...v5.6.0) (2026-11-12)

### Bug Fixes

* **selector:** reject unsupported syntax and invalid arguments when a selector is created ([becf262](https://github.com/markuplint/markuplint/commit/becf262f84aecc9b4978962168666aefcdd3d556))


# [5.5.0](https://github.com/markuplint/markuplint/compare/v5.4.0...v5.5.0) (2026-11-10)

### Bug Fixes

* **selector:** do not treat descendant specificity fallback as a match ([0d28a0d](https://github.com/markuplint/markuplint/commit/0d28a0de58c3c524201071249547e5987e2778ea))
* **selector:** key the createSelector cache by specs ([c3c75ca](https://github.com/markuplint/markuplint/commit/c3c75caf0dd8cd827751672a7ee14a2c507d4181)), closes [#4513](https://github.com/markuplint/markuplint/issues/4513)
* **selector:** match :scope to the scoping root only ([fc54167](https://github.com/markuplint/markuplint/commit/fc54167f41d6558c575e8b4a47b2e7bd48ee4ba0)), closes [#4504](https://github.com/markuplint/markuplint/issues/4504)
* **selector:** match pseudo-class names ASCII case-insensitively ([a50d084](https://github.com/markuplint/markuplint/commit/a50d084171bd74c61762ea0759a8fc5165081ac5)), closes [#4514](https://github.com/markuplint/markuplint/issues/4514)

### Features

* **selector:** add the :display-size() pseudo-class ([896349c](https://github.com/markuplint/markuplint/commit/896349c70c7e4c5dc287ff1515b524bcc6921fba))
* **selector:** do not match an attribute that the host does not output ([6f75265](https://github.com/markuplint/markuplint/commit/6f75265fa320ff755015fdc9361c64c89586d076))
* **selector:** stop the combinators, :has() and :closest at the boundary of a tree ([bf459b3](https://github.com/markuplint/markuplint/commit/bf459b3cac8c3681ef5d5ecbcf1e43ad8e53319e))
* **selector:** support :first-child and the first child of a content model category ([2cd992a](https://github.com/markuplint/markuplint/commit/2cd992abe4c0e8895173abb2b62090d766343193))


# [5.4.0](https://github.com/markuplint/markuplint/compare/v5.3.0...v5.4.0) (2026-10-29)

**Note:** Version bump only for package @markuplint/selector





# [5.3.0](https://github.com/markuplint/markuplint/compare/v5.2.0...v5.3.0) (2026-10-21)

### Bug Fixes

* make published packages loadable from require() and put types first ([723106f](https://github.com/markuplint/markuplint/commit/723106f51aac4e60dc02db2c1a894617368b0253)), closes [#4198](https://github.com/markuplint/markuplint/issues/4198)
* **ml-core:** read a prefixed name as the HTML parser does and match Vue props by either spelling ([fe6cd8f](https://github.com/markuplint/markuplint/commit/fe6cd8f949fd28212e2123e4129c8dc3d7b0404f))
* **selector:** compare a type name with a Vue component by the spelling-free rule ([60ab690](https://github.com/markuplint/markuplint/commit/60ab69090c53daf42be95320705ce137bd84656e)), closes [SelectorElement#tagNameKind](https://github.com/SelectorElement/issues/tagNameKind)
* **selector:** compare tag names as written in documents that tell their case apart ([5c86cad](https://github.com/markuplint/markuplint/commit/5c86cada9b5a446500cfe446eff1ed7c64f367bc))
* **selector:** match a prefixed attribute by its local name as well ([a9beb11](https://github.com/markuplint/markuplint/commit/a9beb112b87bf9ade372ede0fe0d7958d05027fc))
* **selector:** match a Vue prop by either spelling in a regular expression selector ([5a5cf2d](https://github.com/markuplint/markuplint/commit/5a5cf2dad45d609d58cc689129544228dfdf7e38))
* **selector:** read #custom of :model() from SelectorElement.isCustomElement ([45b1e38](https://github.com/markuplint/markuplint/commit/45b1e38893d08206a7dcd52039781b1f0ba0cea5)), closes [#custom](https://github.com/markuplint/markuplint/issues/custom) [#custom](https://github.com/markuplint/markuplint/issues/custom)

### Features

* **selector:** match an attribute name as the host says the DOM does ([23cc921](https://github.com/markuplint/markuplint/commit/23cc921c364705b059f96b10ac836fac234dfbd3))

### Performance Improvements

* **selector:** read the debug flag once per match and pass it down ([1e99fc0](https://github.com/markuplint/markuplint/commit/1e99fc095aa57c9cadf08a55e109a1f75c0b31ca))
* **selector:** reuse the logger flags until debug is enabled or disabled ([2812ec0](https://github.com/markuplint/markuplint/commit/2812ec09b39006a66eca9702a242266cb951ae6d))


# [5.2.0](https://github.com/markuplint/markuplint/compare/v5.1.1...v5.2.0) (2026-10-13)

### Bug Fixes

- **selector:** do not match a namespaced attribute selector against an attribute without a namespace ([8843348](https://github.com/markuplint/markuplint/commit/8843348c2f475b408718cbcc624de5a6b37a26e7))
- use caret ranges for third-party dependencies of published packages ([5fb5d2e](https://github.com/markuplint/markuplint/commit/5fb5d2ee81eaeea45fe7256a40dd41c95ff0d672))

## [5.1.1](https://github.com/markuplint/markuplint/compare/v5.1.0...v5.1.1) (2026-10-09)

**Note:** Version bump only for package @markuplint/selector

# [5.1.0](https://github.com/markuplint/markuplint/compare/v5.0.1...v5.1.0) (2026-10-08)

**Note:** Version bump only for package @markuplint/selector

## [5.0.1](https://github.com/markuplint/markuplint/compare/v5.0.0...v5.0.1) (2026-09-22)

**Note:** Version bump only for package @markuplint/selector

# [5.0.0](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.7...v5.0.0) (2026-09-11)

**Note:** Version bump only for package @markuplint/selector

# [5.0.0-rc.7](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.6...v5.0.0-rc.7) (2026-08-31)

**Note:** Version bump only for package @markuplint/selector

# [5.0.0-rc.6](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.5...v5.0.0-rc.6) (2026-08-30)

**Note:** Version bump only for package @markuplint/selector

# [5.0.0-rc.5](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.4...v5.0.0-rc.5) (2026-08-28)

### Bug Fixes

- **selector:** match HTML attribute names ASCII case-insensitively ([b7fa271](https://github.com/markuplint/markuplint/commit/b7fa271b9a195f438afbd1d7e9fe3eeecc35665e))

# [5.0.0-rc.4](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.3...v5.0.0-rc.4) (2026-04-19)

**Note:** Version bump only for package @markuplint/selector

# [5.0.0-rc.3](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.2...v5.0.0-rc.3) (2026-04-19)

**Note:** Version bump only for package @markuplint/selector

# [5.0.0-rc.2](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.1...v5.0.0-rc.2) (2026-04-15)

**Note:** Version bump only for package @markuplint/selector

# [5.0.0-rc.1](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.0...v5.0.0-rc.1) (2026-03-27)

**Note:** Version bump only for package @markuplint/selector

# [5.0.0-rc.0](https://github.com/markuplint/markuplint/compare/v5.0.0-alpha.3...v5.0.0-rc.0) (2026-03-12)

**Note:** Version bump only for package @markuplint/selector

# [5.0.0-alpha.3](https://github.com/markuplint/markuplint/compare/v5.0.0-alpha.2...v5.0.0-alpha.3) (2026-02-26)

**Note:** Version bump only for package @markuplint/selector

# [5.0.0-alpha.2](https://github.com/markuplint/markuplint/compare/v5.0.0-alpha.1...v5.0.0-alpha.2) (2026-02-23)

### Features

- **selector:** add MathML namespace selector support ([59c385d](https://github.com/markuplint/markuplint/commit/59c385dedb28c0be2fa9fbbb351e8debd0401412))

# [5.0.0-alpha.1](https://github.com/markuplint/markuplint/compare/v5.0.0-alpha.0...v5.0.0-alpha.1) (2026-02-22)

**Note:** Version bump only for package @markuplint/selector

# [5.0.0-alpha.0](https://github.com/markuplint/markuplint/compare/v4.14.1...v5.0.0-alpha.0) (2026-02-20)

### Bug Fixes

- resolve additional eslint-plugin-unicorn v63 errors ([e58a72c](https://github.com/markuplint/markuplint/commit/e58a72c17c97bbec522f9513b99777fac6904d64))
- use explicit `export type` for type-only re-exports ([7c77c05](https://github.com/markuplint/markuplint/commit/7c77c05619518c8d18a183132040f5b2cd0ab6ec))

### Performance Improvements

- **selector:** use cached getAccessibleName in :aria() pseudo-class ([42ea466](https://github.com/markuplint/markuplint/commit/42ea4665308e2b90e90856b29be939a6e8022347)), closes [#2179](https://github.com/markuplint/markuplint/issues/2179)

## [4.7.8](https://github.com/markuplint/markuplint/compare/@markuplint/selector@4.7.7...@markuplint/selector@4.7.8) (2026-02-10)

**Note:** Version bump only for package @markuplint/selector

## [4.7.7](https://github.com/markuplint/markuplint/compare/@markuplint/selector@4.7.6...@markuplint/selector@4.7.7) (2025-11-05)

**Note:** Version bump only for package @markuplint/selector

## [4.7.6](https://github.com/markuplint/markuplint/compare/@markuplint/selector@4.7.5...@markuplint/selector@4.7.6) (2025-08-24)

**Note:** Version bump only for package @markuplint/selector

## [4.7.5](https://github.com/markuplint/markuplint/compare/@markuplint/selector@4.7.4...@markuplint/selector@4.7.5) (2025-08-13)

### Bug Fixes

- ensure that each `clean` command correctly removes build files ([110b78e](https://github.com/markuplint/markuplint/commit/110b78e85379d29a84ca68325127344a87a570b6))

## [4.7.4](https://github.com/markuplint/markuplint/compare/@markuplint/selector@4.7.3...@markuplint/selector@4.7.4) (2025-04-13)

**Note:** Version bump only for package @markuplint/selector

## [4.7.3](https://github.com/markuplint/markuplint/compare/@markuplint/selector@4.7.2...@markuplint/selector@4.7.3) (2025-03-09)

**Note:** Version bump only for package @markuplint/selector

## [4.7.2](https://github.com/markuplint/markuplint/compare/@markuplint/selector@4.7.1...@markuplint/selector@4.7.2) (2025-02-27)

**Note:** Version bump only for package @markuplint/selector

## [4.7.1](https://github.com/markuplint/markuplint/compare/@markuplint/selector@4.7.0...@markuplint/selector@4.7.1) (2025-02-11)

**Note:** Version bump only for package @markuplint/selector

# [4.7.0](https://github.com/markuplint/markuplint/compare/@markuplint/selector@4.6.14...@markuplint/selector@4.7.0) (2025-02-04)

### Features

- **selector:** `matchSelector` use `createSelector` ([ba8795a](https://github.com/markuplint/markuplint/commit/ba8795a7fb03e46546415e29c73d3b460780d7c9))
- **selector:** expose the `SelectorMatches` type ([64b3731](https://github.com/markuplint/markuplint/commit/64b373118da33f81cc4e043eeec3f2eea889677c))

## [4.6.14](https://github.com/markuplint/markuplint/compare/@markuplint/selector@4.6.13...@markuplint/selector@4.6.14) (2024-12-04)

**Note:** Version bump only for package @markuplint/selector

## [4.6.13](https://github.com/markuplint/markuplint/compare/@markuplint/selector@4.6.12...@markuplint/selector@4.6.13) (2024-11-17)

**Note:** Version bump only for package @markuplint/selector

## [4.6.12](https://github.com/markuplint/markuplint/compare/@markuplint/selector@4.6.11...@markuplint/selector@4.6.12) (2024-10-31)

**Note:** Version bump only for package @markuplint/selector

## [4.6.11](https://github.com/markuplint/markuplint/compare/@markuplint/selector@4.6.10...@markuplint/selector@4.6.11) (2024-10-28)

**Note:** Version bump only for package @markuplint/selector

## [4.6.10](https://github.com/markuplint/markuplint/compare/@markuplint/selector@4.6.9...@markuplint/selector@4.6.10) (2024-10-27)

**Note:** Version bump only for package @markuplint/selector

## [4.6.9](https://github.com/markuplint/markuplint/compare/@markuplint/selector@4.6.8...@markuplint/selector@4.6.9) (2024-10-15)

**Note:** Version bump only for package @markuplint/selector

## [4.6.8](https://github.com/markuplint/markuplint/compare/@markuplint/selector@4.6.7...@markuplint/selector@4.6.8) (2024-10-14)

**Note:** Version bump only for package @markuplint/selector

## [4.6.7](https://github.com/markuplint/markuplint/compare/@markuplint/selector@4.6.6...@markuplint/selector@4.6.7) (2024-09-23)

**Note:** Version bump only for package @markuplint/selector

## [4.6.6](https://github.com/markuplint/markuplint/compare/@markuplint/selector@4.6.5...@markuplint/selector@4.6.6) (2024-09-02)

**Note:** Version bump only for package @markuplint/selector

## [4.6.5](https://github.com/markuplint/markuplint/compare/@markuplint/selector@4.6.4...@markuplint/selector@4.6.5) (2024-06-25)

**Note:** Version bump only for package @markuplint/selector

## [4.6.4](https://github.com/markuplint/markuplint/compare/@markuplint/selector@4.6.3...@markuplint/selector@4.6.4) (2024-06-09)

### Bug Fixes

- fix to export type files ([eff4bbf](https://github.com/markuplint/markuplint/commit/eff4bbfd127574809dc5e15d7cafe87699758ee0))

## [4.6.3](https://github.com/markuplint/markuplint/compare/@markuplint/selector@4.6.2...@markuplint/selector@4.6.3) (2024-05-28)

**Note:** Version bump only for package @markuplint/selector

## [4.6.2](https://github.com/markuplint/markuplint/compare/@markuplint/selector@4.6.1...@markuplint/selector@4.6.2) (2024-05-12)

**Note:** Version bump only for package @markuplint/selector

## [4.6.1](https://github.com/markuplint/markuplint/compare/@markuplint/selector@4.6.1-alpha.0...@markuplint/selector@4.6.1) (2024-05-04)

**Note:** Version bump only for package @markuplint/selector

## [4.6.1-alpha.0](https://github.com/markuplint/markuplint/compare/@markuplint/selector@4.6.0...@markuplint/selector@4.6.1-alpha.0) (2024-05-04)

**Note:** Version bump only for package @markuplint/selector
