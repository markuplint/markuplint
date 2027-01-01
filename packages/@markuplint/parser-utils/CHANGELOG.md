# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

# [5.12.0](https://github.com/markuplint/markuplint/compare/v5.11.0...v5.12.0) (2027-01-01)

### Bug Fixes

* **parser-utils:** do not give the whole document as the text of a syntax error ([e9640f4](https://github.com/markuplint/markuplint/commit/e9640f46fd3f3c29e9f0007b21dabefe216b5227))
* **parser-utils:** do not report a position in JavaScript code as one in the document ([ab771fd](https://github.com/markuplint/markuplint/commit/ab771fdd373217da67bfb54afff8b315d3a0473a))
* **parser-utils:** do not take a private method named `map` for that of an array ([b9c5feb](https://github.com/markuplint/markuplint/commit/b9c5febec40ab4191c87a59e3c4cee7e27b8a55a))
* **parser-utils:** do not take the branches in an array for elements that are rendered together ([81246c3](https://github.com/markuplint/markuplint/commit/81246c3638baefc704d8d56dd7903bbf86288d37))
* **parser-utils:** find the elements that an expression only prepares ([071e579](https://github.com/markuplint/markuplint/commit/071e579a574e5da6c4fba5e01d51fdcbdd15f35a))
* **parser-utils:** find the end of a value in braces by its tokens ([6d2fd73](https://github.com/markuplint/markuplint/commit/6d2fd730b74aafc9e62a40ba99d3e86e0626b0a1))
* **parser-utils:** give an element in a block the namespace of the element around the block ([43d721f](https://github.com/markuplint/markuplint/commit/43d721fc6ce307a9210d7dac481a99a91f4011bf))
* **parser-utils:** give each node a whole UUID ([7e6fda0](https://github.com/markuplint/markuplint/commit/7e6fda0bc0873562f236d47bcf85e8094c083ab7))
* **parser-utils:** keep an `image` of svg in a component ([49242ea](https://github.com/markuplint/markuplint/commit/49242eace764981b76089e1b4a0f56f36739185d))
* **parser-utils:** keep what the tree lacks in the node list, at its place ([40e66c4](https://github.com/markuplint/markuplint/commit/40e66c41497f429217c13c2edd28cb84054a2c4d))
* **parser-utils:** look for front matter at the head of a source alone ([9f63ff7](https://github.com/markuplint/markuplint/commit/9f63ff710cc0dcfcfca92cc0eff386447538f52c))
* **parser-utils:** mask the blocks of a template language without a change of the source ([5ea6df8](https://github.com/markuplint/markuplint/commit/5ea6df8076b8bb4741542b4812a82f9b9a3b6ea4))
* **parser-utils:** put what is before an end tag in the element that the tag closes ([64128c2](https://github.com/markuplint/markuplint/commit/64128c292e9bd978e710e1dff75ad99c69897a38))
* **parser-utils:** read an attribute value to the end of its expressions ([083c24c](https://github.com/markuplint/markuplint/commit/083c24c8b504c8dacaabd0bfaa558c04da8c7041)), closes [#xA0](https://github.com/markuplint/markuplint/issues/xA0)
* **parser-utils:** read the code of an expression up to its end after a comment ([7c517f6](https://github.com/markuplint/markuplint/commit/7c517f6c151b56865a66235b4f104250890c5875))
* **parser-utils:** read the encoding of an annotation-xml written in Pug ([101245c](https://github.com/markuplint/markuplint/commit/101245c7d2ad068c6f6c2bc1b004f4ed22bf7803))
* **parser-utils:** read the names of tags that a template language gives ([8895b2f](https://github.com/markuplint/markuplint/commit/8895b2fce53c13b6564490a52c49740e7fa29ee6))
* **parser-utils:** report a parse error when what is thrown is `null` or `undefined` ([5d7fcdd](https://github.com/markuplint/markuplint/commit/5d7fcdd7dce39736730c34af826bea8cb46f4a93))
* **parser-utils:** report a tag that cannot be read where it is ([3f34808](https://github.com/markuplint/markuplint/commit/3f34808ca7ba55045709a2a70e21a650a764dad0))
* **parser-utils:** stop a hang on a value in braces that is not read as script ([101ba77](https://github.com/markuplint/markuplint/commit/101ba773bb7b200bff794490e7e8414eaacd968b))

### Features

* **parser-utils:** add `hasChildrenProp` and `decodeValueOf` ([72a2755](https://github.com/markuplint/markuplint/commit/72a275577d89a9a082c3721fc0394ef3d36bd85c))
* **parser-utils:** add parseEmbedded and PositionFinder ([c581f31](https://github.com/markuplint/markuplint/commit/c581f3138323c5e3437c20f27bfa8722d001e373))
* **parser-utils:** ask each element for the text that its children render as raw text ([17565bc](https://github.com/markuplint/markuplint/commit/17565bccac4db6cff1af2094c60376eeffb1a311))
* **parser-utils:** infer the namespace of elements that nothing is around ([475ad47](https://github.com/markuplint/markuplint/commit/475ad479f74d503a8ad7efd2c5f2b1efbe7325c7))
* **parser-utils:** let a tag of a template language give its blocks ([3189810](https://github.com/markuplint/markuplint/commit/318981016c02f63a4175bf0f1ee77fc5e141d5e9))
* **parser-utils:** name an element as the html parser does ([da2276f](https://github.com/markuplint/markuplint/commit/da2276f80bf38a960985bb7cfa3d38da35ff16dd))
* **parser-utils:** put what is given to code in an unknown element ([801a504](https://github.com/markuplint/markuplint/commit/801a50484bb8dad1dcdab5876a099fd9f13eb635))
* **parser-utils:** read a template as a tree of what it renders ([4ea4a31](https://github.com/markuplint/markuplint/commit/4ea4a3142932edd20324bfc36885cd3c87c7d7c3))
* **parser-utils:** read the statements of a template language from its blocks ([acc5673](https://github.com/markuplint/markuplint/commit/acc5673ba671e3a26b46203a0b5748722fc43bf8))
* **parser-utils:** read the strings that an expression renders ([d70c3e9](https://github.com/markuplint/markuplint/commit/d70c3e978d51861ba7d3ff4d04a5dc15c9c3f17f))
* **parser-utils:** tell the code that renders nothing ([e6cf90c](https://github.com/markuplint/markuplint/commit/e6cf90cbefe093ec02066647e980f5868ebb21a7))

### Performance Improvements

* **parser-utils:** parse in a time that grows with the source, not with its square ([3f6708a](https://github.com/markuplint/markuplint/commit/3f6708a8201e5061b5cf23cb20a1fd877534e13a))


# [5.11.0](https://github.com/markuplint/markuplint/compare/v5.10.0...v5.11.0) (2026-12-19)

**Note:** Version bump only for package @markuplint/parser-utils





# [5.10.0](https://github.com/markuplint/markuplint/compare/v5.9.0...v5.10.0) (2026-12-17)

### Bug Fixes

* **parser-utils:** parse each document from a clean state and read an unreadable tag as text ([63c0c81](https://github.com/markuplint/markuplint/commit/63c0c81096324e88e54cdea0c900c72c904c4f5a))
* **pug-parser:** read a quoted attribute name and an unescaped value as the attribute they are ([a2f9421](https://github.com/markuplint/markuplint/commit/a2f9421bc5cba51c1956bd871500b5705a16862a))

### Features

* **parser-utils:** let updateAttr set isValueOfPotentialName and isUnescapedValue ([423bfbd](https://github.com/markuplint/markuplint/commit/423bfbdbc3fd75d61dd75cb7ca0a538cd14efdbd))


# [5.9.0](https://github.com/markuplint/markuplint/compare/v5.8.0...v5.9.0) (2026-12-07)

### Bug Fixes

* **parser-utils:** read authoredElementName with regexParser and compile each pattern once ([f5d76d3](https://github.com/markuplint/markuplint/commit/f5d76d3a3bb64084f62f402a8cc4c4da5ba341ec))


# [5.8.0](https://github.com/markuplint/markuplint/compare/v5.7.0...v5.8.0) (2026-12-02)

**Note:** Version bump only for package @markuplint/parser-utils





# [5.7.0](https://github.com/markuplint/markuplint/compare/v5.6.1...v5.7.0) (2026-11-30)

### Bug Fixes

* **parser-utils:** build the tree of foreign content and of a text as the HTML parser does ([4aa969c](https://github.com/markuplint/markuplint/commit/4aa969c7c49289ea8215ff4486b664ba78caf177)), closes [#4934](https://github.com/markuplint/markuplint/issues/4934) [#4935](https://github.com/markuplint/markuplint/issues/4935) [#4921](https://github.com/markuplint/markuplint/issues/4921)
* **parser-utils:** drop the offset spaces of an embedded parse from MLASTText#data too ([2196d47](https://github.com/markuplint/markuplint/commit/2196d4721b094a0c44ce29bb8cf47551f5184232))
* **parser-utils:** follow the integration points of the language, and close a foreign element by /> ([e073e89](https://github.com/markuplint/markuplint/commit/e073e89ee10fc8819cd222844a624aa343da722a))
* **parser-utils:** keep MLASTText#data the data of raw when joining or trimming text ([73a1c2f](https://github.com/markuplint/markuplint/commit/73a1c2fa6871fe4641106adb6475bf9440706817))
* **parser-utils:** keep the node that has a pair when a parser reports a tag twice ([cb2864a](https://github.com/markuplint/markuplint/commit/cb2864aa4d08270e79587593666ea37b02f7c33a))
* **parser-utils:** pair a ghost element with the end tag that the parser finds ([5e28f58](https://github.com/markuplint/markuplint/commit/5e28f582cbef595eb4518e9491535766ca7cb4fa))
* **parser-utils:** read a block of a template language in a start tag as a spread attribute ([62849b8](https://github.com/markuplint/markuplint/commit/62849b8209f14d8f60db2d3d3bfcca7bf6d336cc)), closes [#4846](https://github.com/markuplint/markuplint/issues/4846)
* **parser-utils:** take no component for an integration point, and read encoding in braces ([8a7e9d2](https://github.com/markuplint/markuplint/commit/8a7e9d260c1be0cdf65032c62342b73f6557023e))
* **svelte-parser:** follow the integration points of the HTML parser ([f1a8215](https://github.com/markuplint/markuplint/commit/f1a8215370e9c893f105c28f6f638b0a4c4ba862))

### Features

* **parser-utils:** carry how a language decodes and keeps the attributes of a component ([b2c5a3a](https://github.com/markuplint/markuplint/commit/b2c5a3a38f84d1f31353f3e5822d38492a2e2e9e))
* **parser-utils:** let a parser declare templateContent ([cdc4eee](https://github.com/markuplint/markuplint/commit/cdc4eee70b611bbe41af4d99683912ab32b1826e))
* **parser-utils:** take the duplicateAttrPrecedence option of a parser ([9ebddd1](https://github.com/markuplint/markuplint/commit/9ebddd11dc31bdec03f65aff34a78e1e1ae1bf4c))


## [5.6.1](https://github.com/markuplint/markuplint/compare/v5.6.0...v5.6.1) (2026-11-13)

**Note:** Version bump only for package @markuplint/parser-utils





# [5.6.0](https://github.com/markuplint/markuplint/compare/v5.5.0...v5.6.0) (2026-11-12)

### Bug Fixes

* **parser-utils:** map the IDL attribute acceptCharset to accept-charset ([6f78de8](https://github.com/markuplint/markuplint/commit/6f78de8f503cb88f4e3e433989318fdff83e18f5)), closes [#4571](https://github.com/markuplint/markuplint/issues/4571)

### Features

* **parser-utils:** let a parser declare slotElement ([c6f97c5](https://github.com/markuplint/markuplint/commit/c6f97c5cd4f190843c00d1d8e89fbff4ca9097db))


# [5.5.0](https://github.com/markuplint/markuplint/compare/v5.4.0...v5.5.0) (2026-11-10)

### Bug Fixes

* **parser-utils:** skip a leading BOM before tokenization ([9fa8c85](https://github.com/markuplint/markuplint/commit/9fa8c8584b765667530e1d7224530ff7ce37474d)), closes [#4488](https://github.com/markuplint/markuplint/issues/4488)

### Features

* **parser-utils:** read a literal in the code of an attribute value ([d83b4a0](https://github.com/markuplint/markuplint/commit/d83b4a091b1e78975ab12b81be7096356a95e9c0))


# [5.4.0](https://github.com/markuplint/markuplint/compare/v5.3.0...v5.4.0) (2026-10-29)

**Note:** Version bump only for package @markuplint/parser-utils





# [5.3.0](https://github.com/markuplint/markuplint/compare/v5.2.0...v5.3.0) (2026-10-21)

### Bug Fixes

* make published packages loadable from require() and put types first ([723106f](https://github.com/markuplint/markuplint/commit/723106f51aac4e60dc02db2c1a894617368b0253)), closes [#4198](https://github.com/markuplint/markuplint/issues/4198)
* **parser-utils:** map an IDL name by its exact spelling ([3eac033](https://github.com/markuplint/markuplint/commit/3eac033da5d20884bf00f4defeccb3be9c7d44bf))
* **rules:** tell the namespace of a component's prop by the name as written ([157f434](https://github.com/markuplint/markuplint/commit/157f434b9dc4bb0f51c3fb77b219f38ef4035dd8))

### Features

* **ml-core:** ask whether a name is a prefix of an attribute, and keep suggesting the property ([bd195ef](https://github.com/markuplint/markuplint/commit/bd195ef6ededb80482c642a86360c5f932f8b91b))
* **parser-utils:** add isComponentName to tell a component name from an element name ([3385e5b](https://github.com/markuplint/markuplint/commit/3385e5b874290ec6c9d23c769d50e8741a0ce8af))
* **parser-utils:** add the attrNameCaseSensitive parser option ([d494501](https://github.com/markuplint/markuplint/commit/d49450161f5de6dfcd8e035db5b39eeb3815d396)), closes [#4229](https://github.com/markuplint/markuplint/issues/4229)
* **parser-utils:** let a parser decide which character starts a tag name ([720022f](https://github.com/markuplint/markuplint/commit/720022ff33bd103c20827e232acb16a0da8230bc))
* **parser-utils:** let a parser own the rule of its component names ([92d5048](https://github.com/markuplint/markuplint/commit/92d5048a174bfa39e0624ece4ec71e0b00a2bae0)), closes [Parser#isComponentName](https://github.com/Parser/issues/isComponentName)
* **parser-utils:** let a parser say how an attribute name gets into the DOM ([abd81e5](https://github.com/markuplint/markuplint/commit/abd81e5d20f4ffeb0ba878e77fd4122c1a803a9f))

### Performance Improvements

* **parser-utils:** skip debug maps when logging is disabled ([47466b0](https://github.com/markuplint/markuplint/commit/47466b00d5d4c4fc121ed55d22e11540cd1ed0cd))
* **selector:** read the debug flag once per match and pass it down ([1e99fc0](https://github.com/markuplint/markuplint/commit/1e99fc095aa57c9cadf08a55e109a1f75c0b31ca))


# [5.2.0](https://github.com/markuplint/markuplint/compare/v5.1.1...v5.2.0) (2026-10-13)

### Bug Fixes

- **parser-utils:** do not enter a namespace by the name of an authored element ([40e4d2d](https://github.com/markuplint/markuplint/commit/40e4d2d5065a7831721495d9ef2672fdddb51d93))
- use caret ranges for third-party dependencies of published packages ([5fb5d2e](https://github.com/markuplint/markuplint/commit/5fb5d2ee81eaeea45fe7256a40dd41c95ff0d672))

### Features

- **parser-utils:** add getChildNamespace and getNamespaceBelow ([88cbab7](https://github.com/markuplint/markuplint/commit/88cbab7755d4efcdc6ac8a0f6d61d209f80802e6))

## [5.1.1](https://github.com/markuplint/markuplint/compare/v5.1.0...v5.1.1) (2026-10-09)

**Note:** Version bump only for package @markuplint/parser-utils

# [5.1.0](https://github.com/markuplint/markuplint/compare/v5.0.1...v5.1.0) (2026-10-08)

**Note:** Version bump only for package @markuplint/parser-utils

## [5.0.1](https://github.com/markuplint/markuplint/compare/v5.0.0...v5.0.1) (2026-09-22)

**Note:** Version bump only for package @markuplint/parser-utils

# [5.0.0](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.7...v5.0.0) (2026-09-11)

**Note:** Version bump only for package @markuplint/parser-utils

# [5.0.0-rc.7](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.6...v5.0.0-rc.7) (2026-08-31)

**Note:** Version bump only for package @markuplint/parser-utils

# [5.0.0-rc.6](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.5...v5.0.0-rc.6) (2026-08-30)

**Note:** Version bump only for package @markuplint/parser-utils

# [5.0.0-rc.5](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.4...v5.0.0-rc.5) (2026-08-28)

### Bug Fixes

- **parser-utils:** handle raw-text element body in parseCodeFragment per HTML LS §13.2.5.1 ([4a1b0f7](https://github.com/markuplint/markuplint/commit/4a1b0f701c5c0eec91b325c4f3a9f9fb773766e8)), closes [#3825](https://github.com/markuplint/markuplint/issues/3825)

### Features

- **parser-utils:** introduce accumulateParseErrors() for embedded parser delegation ([49e15d6](https://github.com/markuplint/markuplint/commit/49e15d6f528282ca145e77baf03ae8f6561b2b09)), closes [#3844](https://github.com/markuplint/markuplint/issues/3844)
- **parser-utils:** propagate Tokenized.parseErrors onto MLASTDocument ([37c8430](https://github.com/markuplint/markuplint/commit/37c8430f454d24d691e093fda9e9fb71b658b4d2)), closes [#3844](https://github.com/markuplint/markuplint/issues/3844)

# [5.0.0-rc.4](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.3...v5.0.0-rc.4) (2026-04-19)

**Note:** Version bump only for package @markuplint/parser-utils

# [5.0.0-rc.3](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.2...v5.0.0-rc.3) (2026-04-19)

**Note:** Version bump only for package @markuplint/parser-utils

# [5.0.0-rc.2](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.1...v5.0.0-rc.2) (2026-04-15)

- fix(parser-utils)!: align unquoted attribute value tokenizer with HTML spec ([5168c04](https://github.com/markuplint/markuplint/commit/5168c041a1d37a7080f12e3c7569b5bbacd5a2f1))
- build!: remove ESLint and replace with oxlint ([1e0a337](https://github.com/markuplint/markuplint/commit/1e0a337707f76b903b16beeeb8c4d4fc0d8fc9e4))
- feat(parser-utils)!: remove deprecated getLine and getCol functions ([51cd7a2](https://github.com/markuplint/markuplint/commit/51cd7a28b7fcdd4a9d52d57f35c55b97b3b196fe))

### BREAKING CHANGES

- The default `endOfUnquotedValueChars` no longer includes `/`.
  Unquoted attribute values preserve `/` as part of the value, matching the
  WHATWG HTML "attribute value (unquoted) state". Consumers that relied on `/`
  as a terminator must pass `endOfUnquotedValueChars: ['\t', '\n', '\f', '\r',
' ', '/', '>']` explicitly to `visitAttr()` / `attrTokenizer()`.

Co-Authored-By: Claude Opus 4.6 (1M context) <noreply@anthropic.com>

- ESLint is no longer used. Use oxlint instead.
- getLine() and getCol() have been removed.
  Use getPosition() instead.

# [5.0.0-rc.1](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.0...v5.0.0-rc.1) (2026-03-27)

**Note:** Version bump only for package @markuplint/parser-utils

# [5.0.0-rc.0](https://github.com/markuplint/markuplint/compare/v5.0.0-alpha.3...v5.0.0-rc.0) (2026-03-12)

**Note:** Version bump only for package @markuplint/parser-utils

# [5.0.0-alpha.3](https://github.com/markuplint/markuplint/compare/v5.0.0-alpha.2...v5.0.0-alpha.3) (2026-02-26)

**Note:** Version bump only for package @markuplint/parser-utils

# [5.0.0-alpha.2](https://github.com/markuplint/markuplint/compare/v5.0.0-alpha.1...v5.0.0-alpha.2) (2026-02-23)

### Features

- **parser-utils:** add MathML namespace detection ([6c27e45](https://github.com/markuplint/markuplint/commit/6c27e45475104d744a8109e8e36698bd9dba4e8b))

# [5.0.0-alpha.1](https://github.com/markuplint/markuplint/compare/v5.0.0-alpha.0...v5.0.0-alpha.1) (2026-02-22)

### Bug Fixes

- **parser-utils:** skip text trimming when text node is a descendant of the next node ([1bfcede](https://github.com/markuplint/markuplint/commit/1bfcedebbd115ea817df76a979b4e10a26d0a2b2))

# [5.0.0-alpha.0](https://github.com/markuplint/markuplint/compare/v4.14.1...v5.0.0-alpha.0) (2026-02-20)

### Bug Fixes

- **ml-core:** improve detection of namespace ([5b507ad](https://github.com/markuplint/markuplint/commit/5b507ad7c19c5015b8ce587845d901e31dfa6518))
- resolve additional eslint-plugin-unicorn v63 errors ([e58a72c](https://github.com/markuplint/markuplint/commit/e58a72c17c97bbec522f9513b99777fac6904d64))
- use explicit `export type` for type-only re-exports ([7c77c05](https://github.com/markuplint/markuplint/commit/7c77c05619518c8d18a183132040f5b2cd0ab6ec))

- feat(parser-utils)!: adapt to simplified MLASTToken properties ([5cbbc9c](https://github.com/markuplint/markuplint/commit/5cbbc9ca8f77a71d99bffa14b193c79b26c1c415))

### BREAKING CHANGES

- Update Token type and parser internals for
  simplified AST token properties.

Token type property renames:

- startOffset -> offset
- startLine -> line
- startCol -> col

Parser changes:

- createToken() no longer produces endOffset/endLine/endCol
- visitPsBlock() parameter: conditionalType -> blockBehavior
- visitElement() accepts blockBehavior option
- Remove selfClosingSolidus token generation
- Add getEndPosition() helper to get-location.ts

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>

## [4.8.11](https://github.com/markuplint/markuplint/compare/@markuplint/parser-utils@4.8.10...@markuplint/parser-utils@4.8.11) (2026-02-10)

**Note:** Version bump only for package @markuplint/parser-utils

## [4.8.10](https://github.com/markuplint/markuplint/compare/@markuplint/parser-utils@4.8.9...@markuplint/parser-utils@4.8.10) (2025-11-05)

**Note:** Version bump only for package @markuplint/parser-utils

## [4.8.9](https://github.com/markuplint/markuplint/compare/@markuplint/parser-utils@4.8.8...@markuplint/parser-utils@4.8.9) (2025-08-24)

**Note:** Version bump only for package @markuplint/parser-utils

## [4.8.8](https://github.com/markuplint/markuplint/compare/@markuplint/parser-utils@4.8.7...@markuplint/parser-utils@4.8.8) (2025-08-13)

### Bug Fixes

- ensure that each `clean` command correctly removes build files ([110b78e](https://github.com/markuplint/markuplint/commit/110b78e85379d29a84ca68325127344a87a570b6))

## [4.8.7](https://github.com/markuplint/markuplint/compare/@markuplint/parser-utils@4.8.6...@markuplint/parser-utils@4.8.7) (2025-04-13)

**Note:** Version bump only for package @markuplint/parser-utils

## [4.8.6](https://github.com/markuplint/markuplint/compare/@markuplint/parser-utils@4.8.5...@markuplint/parser-utils@4.8.6) (2025-03-09)

**Note:** Version bump only for package @markuplint/parser-utils

## [4.8.5](https://github.com/markuplint/markuplint/compare/@markuplint/parser-utils@4.8.4...@markuplint/parser-utils@4.8.5) (2025-02-27)

**Note:** Version bump only for package @markuplint/parser-utils

## [4.8.4](https://github.com/markuplint/markuplint/compare/@markuplint/parser-utils@4.8.3...@markuplint/parser-utils@4.8.4) (2025-02-11)

**Note:** Version bump only for package @markuplint/parser-utils

## [4.8.3](https://github.com/markuplint/markuplint/compare/@markuplint/parser-utils@4.8.2...@markuplint/parser-utils@4.8.3) (2025-02-04)

### Bug Fixes

- y2 idl-attributes ([a8b325b](https://github.com/markuplint/markuplint/commit/a8b325bf9af1cdb4b6f982bf5833f90a0e9eb26c))

## [4.8.2](https://github.com/markuplint/markuplint/compare/@markuplint/parser-utils@4.8.1...@markuplint/parser-utils@4.8.2) (2024-12-04)

**Note:** Version bump only for package @markuplint/parser-utils

## [4.8.1](https://github.com/markuplint/markuplint/compare/@markuplint/parser-utils@4.8.0...@markuplint/parser-utils@4.8.1) (2024-11-17)

### Bug Fixes

- **parser-utils:** correct content attribute name for `httpEquiv` ([ddfbeb3](https://github.com/markuplint/markuplint/commit/ddfbeb32ff530b14c7ddceb56558d88624218b0b))

# [4.8.0](https://github.com/markuplint/markuplint/compare/@markuplint/parser-utils@4.7.2...@markuplint/parser-utils@4.8.0) (2024-10-31)

### Features

- **parser-utils:** add filter option to `nodeTreeDebugView` ([8c3d618](https://github.com/markuplint/markuplint/commit/8c3d618ef50902b379c50c7b43b13d242dfe3b2b))

## [4.7.2](https://github.com/markuplint/markuplint/compare/@markuplint/parser-utils@4.7.1...@markuplint/parser-utils@4.7.2) (2024-10-28)

**Note:** Version bump only for package @markuplint/parser-utils

## [4.7.1](https://github.com/markuplint/markuplint/compare/@markuplint/parser-utils@4.7.0...@markuplint/parser-utils@4.7.1) (2024-10-27)

### Performance Improvements

- **parser-utils:** adjusted siblings correction timing to reduce exponential complexity ([676357c](https://github.com/markuplint/markuplint/commit/676357c438df7545f472787c9032463f9fdba515))

# [4.7.0](https://github.com/markuplint/markuplint/compare/@markuplint/parser-utils@4.6.8...@markuplint/parser-utils@4.7.0) (2024-10-15)

### Features

- **parser-utils:** expose `getOffsetsFromCode` function ([8ef7aec](https://github.com/markuplint/markuplint/commit/8ef7aec26d3198328c86ebeffaa0bd9c879a1f0e))

## [4.6.8](https://github.com/markuplint/markuplint/compare/@markuplint/parser-utils@4.6.7...@markuplint/parser-utils@4.6.8) (2024-10-14)

**Note:** Version bump only for package @markuplint/parser-utils

## [4.6.7](https://github.com/markuplint/markuplint/compare/@markuplint/parser-utils@4.6.6...@markuplint/parser-utils@4.6.7) (2024-09-23)

**Note:** Version bump only for package @markuplint/parser-utils

## [4.6.6](https://github.com/markuplint/markuplint/compare/@markuplint/parser-utils@4.6.5...@markuplint/parser-utils@4.6.6) (2024-09-02)

**Note:** Version bump only for package @markuplint/parser-utils

## [4.6.5](https://github.com/markuplint/markuplint/compare/@markuplint/parser-utils@4.6.4...@markuplint/parser-utils@4.6.5) (2024-06-25)

### Bug Fixes

- **parser-utils:** modify to treat attrs start with `script` type quotation marks as spread attr ([617b6d0](https://github.com/markuplint/markuplint/commit/617b6d0fbba1d245ca21360908b643f123818037))

## [4.6.4](https://github.com/markuplint/markuplint/compare/@markuplint/parser-utils@4.6.3...@markuplint/parser-utils@4.6.4) (2024-06-09)

### Bug Fixes

- fix to export type files ([eff4bbf](https://github.com/markuplint/markuplint/commit/eff4bbfd127574809dc5e15d7cafe87699758ee0))

## [4.6.3](https://github.com/markuplint/markuplint/compare/@markuplint/parser-utils@4.6.2...@markuplint/parser-utils@4.6.3) (2024-05-28)

### Bug Fixes

- **parser-utils:** correct length calculation for surrogate pairs in validScript ([37a712c](https://github.com/markuplint/markuplint/commit/37a712c2836bd701c680c1263669e105c0a8dea5))

## [4.6.2](https://github.com/markuplint/markuplint/compare/@markuplint/parser-utils@4.6.1...@markuplint/parser-utils@4.6.2) (2024-05-12)

**Note:** Version bump only for package @markuplint/parser-utils

## [4.6.1](https://github.com/markuplint/markuplint/compare/@markuplint/parser-utils@4.6.1-alpha.0...@markuplint/parser-utils@4.6.1) (2024-05-04)

**Note:** Version bump only for package @markuplint/parser-utils

## [4.6.1-alpha.0](https://github.com/markuplint/markuplint/compare/@markuplint/parser-utils@4.6.0...@markuplint/parser-utils@4.6.1-alpha.0) (2024-05-04)

**Note:** Version bump only for package @markuplint/parser-utils
