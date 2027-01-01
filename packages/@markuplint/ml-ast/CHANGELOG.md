# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

# [5.12.0](https://github.com/markuplint/markuplint/compare/v5.11.0...v5.12.0) (2027-01-01)

### Features

* **ml-ast:** add `MLParser#hasChildrenProp` ([895a966](https://github.com/markuplint/markuplint/commit/895a96670cb5f9fb6c611963cf66dbba7ffd89d4))
* **ml-ast:** add the namespace of the content of an element ([867d16d](https://github.com/markuplint/markuplint/commit/867d16db32a2def6d6f45243e22bc9554d6fb012))
* **ml-ast:** add the nodes that an expression renders in another place ([32f4bb3](https://github.com/markuplint/markuplint/commit/32f4bb3b0f7998278072d7791d486af40f5b9c7d))
* **ml-ast:** add the properties of a node that the html parser moves or renames ([086a95d](https://github.com/markuplint/markuplint/commit/086a95d7d8be0dfc0689251adf3df8bcde73595a))
* **ml-ast:** add the text readings of Astro, Vue and Svelte ([12a8ca2](https://github.com/markuplint/markuplint/commit/12a8ca2272df52720ad2a8821410329851a6582b))
* **ml-ast:** add the text that a raw-text element renders ([ef49ddc](https://github.com/markuplint/markuplint/commit/ef49ddc7448241d69adf8a1c95cd2ecf6d08487f))
* **ml-ast:** let a parser tell that a text starts in a CDATA section ([e024690](https://github.com/markuplint/markuplint/commit/e0246908014e9e7b2462f196da6dadc477dc223e))
* **ml-ast:** name the element that has the start tag of one that is made again ([53d8a75](https://github.com/markuplint/markuplint/commit/53d8a75bcfe5e490047cfdac6fab53993468b5ba)), closes [#5382](https://github.com/markuplint/markuplint/issues/5382)
* **ml-ast:** say how an element has got its name and its namespace ([55f1371](https://github.com/markuplint/markuplint/commit/55f1371c5ef3663fa56e314713570fabf539d805))
* **ml-ast:** tell the statements whose tags are blocks beside their content ([bf69e51](https://github.com/markuplint/markuplint/commit/bf69e516abd6f431315d194f60b77c961c434f4f))
* **ml-ast:** tell what a block renders, and to which slot an element is given ([c0a3e40](https://github.com/markuplint/markuplint/commit/c0a3e40800d49984808cde9e4307efeffebf9b86))
* **ml-ast:** tell what an ignored tag is, and what a partial name starts with ([7d60456](https://github.com/markuplint/markuplint/commit/7d6045676168cd1cadfffacdc1aa5c77948fa34a))
* **ml-ast:** tell where the expressions are in the value of an attribute ([e26353e](https://github.com/markuplint/markuplint/commit/e26353e0d0bd9cde0027624f06aac43939b55731))


# [5.10.0](https://github.com/markuplint/markuplint/compare/v5.9.0...v5.10.0) (2026-12-17)

### Features

* **ml-ast:** add isValueOfPotentialName and isUnescapedValue to the attribute ([763afd3](https://github.com/markuplint/markuplint/commit/763afd3ae457e5f3f407f6990b06ec33cda5d925))


# [5.7.0](https://github.com/markuplint/markuplint/compare/v5.6.1...v5.7.0) (2026-11-30)

### Bug Fixes

* **svelte-parser:** follow the integration points of the HTML parser ([f1a8215](https://github.com/markuplint/markuplint/commit/f1a8215370e9c893f105c28f6f638b0a4c4ba862))

### Features

* **ml-ast:** add DuplicateAttrPrecedence, which of two attributes of one name a language keeps ([4343605](https://github.com/markuplint/markuplint/commit/43436057936035849141b68bdcb46bc9570030f9))
* **ml-ast:** add MLASTText#data, the characters of a text as its language reads it ([568cb13](https://github.com/markuplint/markuplint/commit/568cb130ed4c55cf931e3cf1dd55c09b08adc8d4))
* **ml-ast:** add renderedAway and slotTarget to MLASTElement ([d5d32a8](https://github.com/markuplint/markuplint/commit/d5d32a87c79eef1cc01a19c11759520fd181cb22))
* **ml-ast:** add templateContent to MLParser and say what an element's blockBehavior is ([931bdee](https://github.com/markuplint/markuplint/commit/931bdee140b04eb7968444b9973e59a0e9aa9d04))
* **ml-ast:** declare how a language decodes an attribute value and treats a component's ([9eaf6b9](https://github.com/markuplint/markuplint/commit/9eaf6b94c4ebe54742265ff4fd348b6b531860e5))
* **ml-ast:** declare which integration points a language follows ([35d866a](https://github.com/markuplint/markuplint/commit/35d866afb04090bf30ed6a442d42d0128a9213ec))
* **ml-ast:** let a parser declare an attribute that replaces the children with markup ([af3b9cb](https://github.com/markuplint/markuplint/commit/af3b9cbf2bc0c22ff11619a7de1f5ced4ea65e94))
* **ml-ast:** let a parser say which components render what they are given ([e28ec84](https://github.com/markuplint/markuplint/commit/e28ec84ee1174423d5cf229dafe1bbd7a050505b))


# [5.6.0](https://github.com/markuplint/markuplint/compare/v5.5.0...v5.6.0) (2026-11-12)

### Features

* **ml-ast:** add MLParser#slotElement ([e395c8d](https://github.com/markuplint/markuplint/commit/e395c8dd80472f8a1583d33e6459457673b5f208))


# [5.5.0](https://github.com/markuplint/markuplint/compare/v5.4.0...v5.5.0) (2026-11-10)

### Features

* **ml-ast:** declare the language of attribute code and how a framework renders a literal ([06961a5](https://github.com/markuplint/markuplint/commit/06961a541de7821d56dc12609bd2d28796707d48))
* **ml-ast:** split the parse error code into parse5's and a framework parser's ([0bef7e8](https://github.com/markuplint/markuplint/commit/0bef7e890bb76e8500d59b5bbc4f868d76d2ef55))


# [5.3.0](https://github.com/markuplint/markuplint/compare/v5.2.0...v5.3.0) (2026-10-21)

### Bug Fixes

* make published packages loadable from require() and put types first ([723106f](https://github.com/markuplint/markuplint/commit/723106f51aac4e60dc02db2c1a894617368b0253)), closes [#4198](https://github.com/markuplint/markuplint/issues/4198)

### Features

* **ml-ast:** add `MLParser#isNativeTag` so a parser can say which tags are native ([5a03c92](https://github.com/markuplint/markuplint/commit/5a03c9249ccd504e041503b928ec674eb8ac5e1c))
* **ml-ast:** add attrNameCaseSensitive to the MLParser contract ([e2f00c7](https://github.com/markuplint/markuplint/commit/e2f00c742194759e524ea750ac35f4d10f804845)), closes [#4229](https://github.com/markuplint/markuplint/issues/4229)
* **ml-ast:** add componentNameVariants and isComponentName to MLParser ([7b8f09b](https://github.com/markuplint/markuplint/commit/7b8f09b4d07bc1e4414ccb138f604107ede3ba19))
* **parser-utils:** let a parser say how an attribute name gets into the DOM ([abd81e5](https://github.com/markuplint/markuplint/commit/abd81e5d20f4ffeb0ba878e77fd4122c1a803a9f))


## [5.1.1](https://github.com/markuplint/markuplint/compare/v5.1.0...v5.1.1) (2026-10-09)

**Note:** Version bump only for package @markuplint/ml-ast

# [5.1.0](https://github.com/markuplint/markuplint/compare/v5.0.1...v5.1.0) (2026-10-08)

**Note:** Version bump only for package @markuplint/ml-ast

## [5.0.1](https://github.com/markuplint/markuplint/compare/v5.0.0...v5.0.1) (2026-09-22)

**Note:** Version bump only for package @markuplint/ml-ast

# [5.0.0](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.7...v5.0.0) (2026-09-11)

**Note:** Version bump only for package @markuplint/ml-ast

# [5.0.0-rc.7](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.6...v5.0.0-rc.7) (2026-08-31)

**Note:** Version bump only for package @markuplint/ml-ast

# [5.0.0-rc.6](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.5...v5.0.0-rc.6) (2026-08-30)

**Note:** Version bump only for package @markuplint/ml-ast

# [5.0.0-rc.5](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.4...v5.0.0-rc.5) (2026-08-28)

### Features

- **ml-ast:** add documentMode to ParserOptions ([530493e](https://github.com/markuplint/markuplint/commit/530493e7f99eb27dd2f420666474e233db450c26)), closes [#3844](https://github.com/markuplint/markuplint/issues/3844)
- **ml-ast:** add MLASTParseError + MLASTParseErrorCode types and parseErrors field ([be34fbd](https://github.com/markuplint/markuplint/commit/be34fbd36ba7fb36b0a07cd6e865c8d81d8752ae)), closes [#3844](https://github.com/markuplint/markuplint/issues/3844)

# [5.0.0-rc.4](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.3...v5.0.0-rc.4) (2026-04-19)

**Note:** Version bump only for package @markuplint/ml-ast

# [5.0.0-rc.3](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.2...v5.0.0-rc.3) (2026-04-19)

**Note:** Version bump only for package @markuplint/ml-ast

# [5.0.0-rc.2](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.1...v5.0.0-rc.2) (2026-04-15)

**Note:** Version bump only for package @markuplint/ml-ast

# [5.0.0-rc.1](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.0...v5.0.0-rc.1) (2026-03-27)

- feat(ml-ast)!: replace parentNode/pairNode with UUID string references ([9d56f45](https://github.com/markuplint/markuplint/commit/9d56f4545e7e6b2378043c3c578130bb4ddd72cd))

### BREAKING CHANGES

- `parentNode` and `pairNode` properties on AST nodes
  are replaced by `parentNodeUuid` and `pairNodeUuid` (UUID strings).
  The old object reference properties are removed from the parse output
  by post-processing.

# [5.0.0-rc.0](https://github.com/markuplint/markuplint/compare/v5.0.0-alpha.3...v5.0.0-rc.0) (2026-03-12)

**Note:** Version bump only for package @markuplint/ml-ast

# [5.0.0-alpha.3](https://github.com/markuplint/markuplint/compare/v5.0.0-alpha.2...v5.0.0-alpha.3) (2026-02-26)

**Note:** Version bump only for package @markuplint/ml-ast

# [5.0.0-alpha.2](https://github.com/markuplint/markuplint/compare/v5.0.0-alpha.1...v5.0.0-alpha.2) (2026-02-23)

**Note:** Version bump only for package @markuplint/ml-ast

# [5.0.0-alpha.1](https://github.com/markuplint/markuplint/compare/v5.0.0-alpha.0...v5.0.0-alpha.1) (2026-02-22)

**Note:** Version bump only for package @markuplint/ml-ast

# [5.0.0-alpha.0](https://github.com/markuplint/markuplint/compare/v4.14.1...v5.0.0-alpha.0) (2026-02-20)

### Bug Fixes

- **ml-core:** improve detection of namespace ([5b507ad](https://github.com/markuplint/markuplint/commit/5b507ad7c19c5015b8ce587845d901e31dfa6518))

- feat(ml-ast)!: simplify AST token properties and restructure block types ([78f8a77](https://github.com/markuplint/markuplint/commit/78f8a77c76728df8090fcf54c7c5541bedb56f9d))

### BREAKING CHANGES

- Multiple breaking changes to AST interfaces:

Token property renames (MLASTToken):

- startOffset -> offset
- startLine -> line
- startCol -> col
- Remove endOffset, endLine, endCol (derive via helpers)

Element changes (MLASTElement):

- Remove selfClosingSolidus property
- Add blockBehavior: MLASTBlockBehavior | null

Block changes (MLASTPreprocessorSpecificBlock):

- Remove conditionalType property
- Add blockBehavior: MLASTBlockBehavior | null

New types:

- MLASTBlockBehavior interface (type + expression)
- MLASTBlockBehaviorType (replaces MLASTPreprocessorSpecificBlockConditionalType)

Removed deprecated types:

- MLMarkupLanguageParser interface
- Parse type alias

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>

## [4.4.11](https://github.com/markuplint/markuplint/compare/@markuplint/ml-ast@4.4.10...@markuplint/ml-ast@4.4.11) (2026-02-10)

**Note:** Version bump only for package @markuplint/ml-ast

## [4.4.10](https://github.com/markuplint/markuplint/compare/@markuplint/ml-ast@4.4.9...@markuplint/ml-ast@4.4.10) (2025-08-13)

### Bug Fixes

- ensure that each `clean` command correctly removes build files ([110b78e](https://github.com/markuplint/markuplint/commit/110b78e85379d29a84ca68325127344a87a570b6))

## [4.4.9](https://github.com/markuplint/markuplint/compare/@markuplint/ml-ast@4.4.8...@markuplint/ml-ast@4.4.9) (2024-11-17)

**Note:** Version bump only for package @markuplint/ml-ast

## [4.4.8](https://github.com/markuplint/markuplint/compare/@markuplint/ml-ast@4.4.7...@markuplint/ml-ast@4.4.8) (2024-10-28)

**Note:** Version bump only for package @markuplint/ml-ast

## [4.4.7](https://github.com/markuplint/markuplint/compare/@markuplint/ml-ast@4.4.6...@markuplint/ml-ast@4.4.7) (2024-10-27)

**Note:** Version bump only for package @markuplint/ml-ast

## [4.4.6](https://github.com/markuplint/markuplint/compare/@markuplint/ml-ast@4.4.5...@markuplint/ml-ast@4.4.6) (2024-10-15)

**Note:** Version bump only for package @markuplint/ml-ast

## [4.4.5](https://github.com/markuplint/markuplint/compare/@markuplint/ml-ast@4.4.4...@markuplint/ml-ast@4.4.5) (2024-10-14)

**Note:** Version bump only for package @markuplint/ml-ast

## [4.4.4](https://github.com/markuplint/markuplint/compare/@markuplint/ml-ast@4.4.3...@markuplint/ml-ast@4.4.4) (2024-09-23)

**Note:** Version bump only for package @markuplint/ml-ast

## [4.4.3](https://github.com/markuplint/markuplint/compare/@markuplint/ml-ast@4.4.2...@markuplint/ml-ast@4.4.3) (2024-09-02)

**Note:** Version bump only for package @markuplint/ml-ast

## [4.4.2](https://github.com/markuplint/markuplint/compare/@markuplint/ml-ast@4.4.1...@markuplint/ml-ast@4.4.2) (2024-06-25)

**Note:** Version bump only for package @markuplint/ml-ast

## [4.4.1](https://github.com/markuplint/markuplint/compare/@markuplint/ml-ast@4.4.0...@markuplint/ml-ast@4.4.1) (2024-06-09)

### Bug Fixes

- fix to export type files ([eff4bbf](https://github.com/markuplint/markuplint/commit/eff4bbfd127574809dc5e15d7cafe87699758ee0))

# [4.4.0](https://github.com/markuplint/markuplint/compare/@markuplint/ml-ast@4.3.1...@markuplint/ml-ast@4.4.0) (2024-05-28)

### Features

- **ml-ast:** add `isFragment` to Element and PSBlock ([2d4dada](https://github.com/markuplint/markuplint/commit/2d4dada477be20a799e05fdebb6ad570234d4a00))

## [4.3.1](https://github.com/markuplint/markuplint/compare/@markuplint/ml-ast@4.3.1-alpha.0...@markuplint/ml-ast@4.3.1) (2024-05-04)

**Note:** Version bump only for package @markuplint/ml-ast

## [4.3.1-alpha.0](https://github.com/markuplint/markuplint/compare/@markuplint/ml-ast@4.3.0...@markuplint/ml-ast@4.3.1-alpha.0) (2024-05-04)

**Note:** Version bump only for package @markuplint/ml-ast
