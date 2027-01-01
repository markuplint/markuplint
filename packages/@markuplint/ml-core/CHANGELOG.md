# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

# [5.12.0](https://github.com/markuplint/markuplint/compare/v5.11.0...v5.12.0) (2027-01-01)

### Bug Fixes

* **ml-core:** ask for the roles of a name without the names that do not change them ([8183d82](https://github.com/markuplint/markuplint/commit/8183d829299f43c73efdaaca34dce4133c4807d4))
* **ml-core:** assign a custom element by the slot that is written on it ([7ce1bd5](https://github.com/markuplint/markuplint/commit/7ce1bd544b89ad30e421a8de66219e64c6b63d16))
* **ml-core:** compare the names of an element that depend on its role ([be94ab7](https://github.com/markuplint/markuplint/commit/be94ab7c2ba2fd234fcc15d8ac4eba4831d5f5c2))
* **ml-core:** count the strings of expressions in textContent and slot assignment ([67983f0](https://github.com/markuplint/markuplint/commit/67983f05d61d65a7024e1155419fa5633b853ba5))
* **ml-core:** declare setHTML, which the DOM library of TypeScript 7 requires ([e217f77](https://github.com/markuplint/markuplint/commit/e217f7786a9ba0ca97ead0337497da49104042c3))
* **ml-core:** do not count what another part of an expression renders ([26c609e](https://github.com/markuplint/markuplint/commit/26c609e119deb95757fc36e398c30208f07db678))
* **ml-core:** find the elements before one in a time in proportion to them ([9f91bcb](https://github.com/markuplint/markuplint/commit/9f91bcbdca0a9ebe2233db0d1b87a9e1e8b1cf24))
* **ml-core:** find unknown content in an invisible element that a name refers to ([45a80a4](https://github.com/markuplint/markuplint/commit/45a80a45ef759bd9463671bd14df93e6ea4d4f51))
* **ml-core:** find what comes before an element in every branch of a `case` of Pug ([ac31904](https://github.com/markuplint/markuplint/commit/ac31904722684501a4539663fc4a7b8d84bfe15a))
* **ml-core:** give an attribute the namespace that the HTML parser gives it ([68cf17b](https://github.com/markuplint/markuplint/commit/68cf17b626d2d78fe4dcb46abeadc0484016aa5a)), closes [#5567](https://github.com/markuplint/markuplint/issues/5567) [#5576](https://github.com/markuplint/markuplint/issues/5576)
* **ml-core:** give each node the setting that is meant for it ([5e2aa16](https://github.com/markuplint/markuplint/commit/5e2aa16222cbef318dd2f6e8f6410a862ca17329)), closes [#x2F](https://github.com/markuplint/markuplint/issues/x2F)
* **ml-core:** include the strings of expressions in accessible names ([a861813](https://github.com/markuplint/markuplint/commit/a86181357259e30bf986eff43fdf11010bc68180))
* **ml-core:** keep an empty loop empty and give an assigned expression its slot ([298fe14](https://github.com/markuplint/markuplint/commit/298fe140b864404932ddcae67cf07ac2214aa383))
* **ml-core:** keep the content of a `<template>` out unless a directive renders it ([296f8b1](https://github.com/markuplint/markuplint/commit/296f8b1d6ec8b88147e99404842028fcfa175758)), closes [#5557](https://github.com/markuplint/markuplint/issues/5557) [#5560](https://github.com/markuplint/markuplint/issues/5560)
* **ml-core:** keep the two ways to read a component apart ([d12ef98](https://github.com/markuplint/markuplint/commit/d12ef9881bc55a7168c0f8c974818b97023c8601))
* **ml-core:** leave a datalist out of the name from content ([fd15a6a](https://github.com/markuplint/markuplint/commit/fd15a6a2f4b45029341038b9c076d83daa5fb14a))
* **ml-core:** leave what is not shown out of an accessible name ([bdc33ad](https://github.com/markuplint/markuplint/commit/bdc33ad3681694072640a12736d181a5f17ece1d))
* **ml-core:** put the children of a node in the order of the dom ([5843680](https://github.com/markuplint/markuplint/commit/5843680a7c85fc20618ef99464c5d76d4663936f))
* **ml-core:** read `attr:` and `bool:` of Solid as code that sets the checkedness ([32f6448](https://github.com/markuplint/markuplint/commit/32f6448791a3aaba9ddb983a13745bedb020a632))
* **ml-core:** read `prop:` of Solid as code that sets the property ([dd35033](https://github.com/markuplint/markuplint/commit/dd35033985eeec7c035b682dc352e23b5ae2ca85))
* **ml-core:** read a CDATA section that code divides up to its end ([08110f2](https://github.com/markuplint/markuplint/commit/08110f202e0a6077284fa5dc953274bd6d566a4a))
* **ml-core:** read a pretender and a name in a string as what is rendered ([40f7961](https://github.com/markuplint/markuplint/commit/40f79613015e3236c892a3c34f608c2c30a4326a))
* **ml-core:** read a reference to the element as code that may set its checkedness ([4db053f](https://github.com/markuplint/markuplint/commit/4db053f61dfb18f26e7c8b902e42b83f26436da7))
* **ml-core:** read the strings of expressions in names where they are one text ([1b34b1e](https://github.com/markuplint/markuplint/commit/1b34b1e1d7192fb99d9231441731b5fb3cad9de2))
* **ml-core:** read the text and the tags of a component as they are written ([e6c0739](https://github.com/markuplint/markuplint/commit/e6c073995cabe88223ec9cad30f547ef1d101533))
* **ml-core:** read the tree that a component, a condition and a slot render ([902f5d3](https://github.com/markuplint/markuplint/commit/902f5d31a11d9fe84538e4a13b4d74f2c5b38f9a))
* **ml-core:** read what an element renders as far as its code tells it ([5091853](https://github.com/markuplint/markuplint/commit/50918535509f38af170e133aa7924a5966c3f0b6))
* **ml-core:** read what is closed and hidden in one way for a name ([aafcdfa](https://github.com/markuplint/markuplint/commit/aafcdfa51ee3bb9e4fd9a4f60c6757b2be363b21))
* **ml-core:** read what is visible inside an invisible element in a name ([5f7e460](https://github.com/markuplint/markuplint/commit/5f7e460f3c5c73d2aba3e6cfa4114506c14748ad))
* **ml-core:** report a configuration error for a file that cannot be parsed ([db25fa7](https://github.com/markuplint/markuplint/commit/db25fa7b72246e1eb5ed6fafc3fb7b4410cf3560))
* **ml-core:** report a selector that stops the document when parse errors are off ([a69b759](https://github.com/markuplint/markuplint/commit/a69b7595051f04b04efea194d088e40591a7c2ac))
* **ml-core:** report an invalid selector in the options of a rule as a config-error ([e1f7aea](https://github.com/markuplint/markuplint/commit/e1f7aeafb833e6e2e986990ff167d6f6ce28004d))
* **ml-core:** resolve a name that the language only writes in another way ([9d38f6b](https://github.com/markuplint/markuplint/commit/9d38f6b2319d17e0d629d9df68485e1c9620ba67))
* **ml-core:** take a text with expressions in it for a value known only when rendered ([552f4eb](https://github.com/markuplint/markuplint/commit/552f4eb3cdeba7495e9bd86b55104c2c8c718b0f))
* **ml-core:** take nothing in an element that does not render it for an unknown name ([febadd3](https://github.com/markuplint/markuplint/commit/febadd3fb6529a1587b7edea12bcf2fa760ee336)), closes [#5537](https://github.com/markuplint/markuplint/issues/5537)
* **ml-core:** take what a spread on a component may give for not known ([8917ea7](https://github.com/markuplint/markuplint/commit/8917ea79d3c866e8f26df2e4d66f6c0f33b5f52c))
* **ml-core:** tell rules how a pretender resolved the element it stands for ([6a5f4d5](https://github.com/markuplint/markuplint/commit/6a5f4d55978c7ecf36a4c92ab67f886b738ffa9d))
* **ml-core:** tell the branches of a statement whose tags are beside its content ([0076799](https://github.com/markuplint/markuplint/commit/0076799bebfd14edcb81846fd419f21e6fabfa62))
* **ml-core:** tell what is ignored, what is a branch and what is not known ([bc75969](https://github.com/markuplint/markuplint/commit/bc75969d97a9caee2c4553b2913ee22d832f9467))
* **ml-core:** tell whether code may set a state that the markup leaves out ([b8b8759](https://github.com/markuplint/markuplint/commit/b8b8759e3f5c0608f00fbf89ccd13bd66c4f9def))
* **ml-core:** walk up from where an element is rendered ([09eb009](https://github.com/markuplint/markuplint/commit/09eb00987af2662ed613fd651d1b5906348ed929))
* **ml-spec:** do not compute a state from an attribute whose value is not told ([0975a30](https://github.com/markuplint/markuplint/commit/0975a30d132e4f5a993510fa0cddf34b6798bcce))
* **vue-spec:** accept indeterminate on a checkbox ([e68cef3](https://github.com/markuplint/markuplint/commit/e68cef33877d43765b5d48a2fb5d158197fabbf2)), closes [#5714](https://github.com/markuplint/markuplint/issues/5714)

### Features

* **ml-core:** leave out attributes that tell nothing from hasMutableAttributes ([4909016](https://github.com/markuplint/markuplint/commit/49090168bfc7a28d8a96e4248b00e985912d2970))
* **ml-core:** let a reader find the attributes of an element that is made again ([90c8987](https://github.com/markuplint/markuplint/commit/90c8987a3b4c7130f856d117f9481c7931a13ea4)), closes [#5382](https://github.com/markuplint/markuplint/issues/5382)
* **ml-core:** let a rule ask what an end tag closes ([8d29602](https://github.com/markuplint/markuplint/commit/8d29602bb2f72c79385e1ab619afdd0e62efe744))
* **ml-core:** read the white space of Astro, Vue and Svelte as they write it ([21b4339](https://github.com/markuplint/markuplint/commit/21b4339273663dd4ab6791a561ab8e6c82bf8850))
* **ml-core:** tell the source of a name and the pieces of an attribute value ([d5d21a3](https://github.com/markuplint/markuplint/commit/d5d21a3ebc93c43d71200aa3c03e7eb3b060aaf4))


# [5.11.0](https://github.com/markuplint/markuplint/compare/v5.10.0...v5.11.0) (2026-12-19)

### Bug Fixes

* **ml-core:** forward a reference only to the element the shadow root finds ([07b2c11](https://github.com/markuplint/markuplint/commit/07b2c11b3d16e7cf12b99963bdc15dcd1f61ddb0)), closes [#5172](https://github.com/markuplint/markuplint/issues/5172)

### Features

* **ml-core:** add the reference target of a declarative shadow root ([bfb39c2](https://github.com/markuplint/markuplint/commit/bfb39c2a732cdc0bc3c14a9452f2120118ebb80f)), closes [whatwg/html#10995](https://github.com/whatwg/html/issues/10995) [#5172](https://github.com/markuplint/markuplint/issues/5172)
* **ml-core:** export mayBeAbsentWith ([5a26ccd](https://github.com/markuplint/markuplint/commit/5a26ccd5031e4b36c84ed5ad29ef41cd28c4915b)), closes [#5168](https://github.com/markuplint/markuplint/issues/5168)
* render a defaultchecked literal as each framework does ([4fd12e2](https://github.com/markuplint/markuplint/commit/4fd12e2d4f5845caa75fab67a92e887cf7a32ce9)), closes [#5171](https://github.com/markuplint/markuplint/issues/5171)


# [5.10.0](https://github.com/markuplint/markuplint/compare/v5.9.0...v5.10.0) (2026-12-17)

### Bug Fixes

* **ml-core:** do not take the props of a component with `as` for attributes of its element ([a4ce691](https://github.com/markuplint/markuplint/commit/a4ce69199bf5613f498fe687b8c8bbddbb67013f)), closes [#5238](https://github.com/markuplint/markuplint/issues/5238)
* **ml-core:** keep `as` out of the attributes and answer a selector that the markup does not decide ([a1cf2f0](https://github.com/markuplint/markuplint/commit/a1cf2f06a251802e100e9ee5682c5e78e5c45a87)), closes [#5248](https://github.com/markuplint/markuplint/issues/5248)
* **ml-core:** read the literal of an attribute that is the value of its potential name ([5421a47](https://github.com/markuplint/markuplint/commit/5421a47a2e2161193b506825c5cb27d595262527))


# [5.9.0](https://github.com/markuplint/markuplint/compare/v5.8.0...v5.9.0) (2026-12-07)

### Features

* **ml-core:** add MLElement#mayHaveUnknownAttribute and mark the content of a template element ([1cac9ae](https://github.com/markuplint/markuplint/commit/1cac9ae7e4085e9f8d4ff44bb43c6fcfefa4e6e2))


# [5.8.0](https://github.com/markuplint/markuplint/compare/v5.7.0...v5.8.0) (2026-12-02)

**Note:** Version bump only for package @markuplint/ml-core





# [5.7.0](https://github.com/markuplint/markuplint/compare/v5.6.1...v5.7.0) (2026-11-30)

### Bug Fixes

* **ml-core:** count a Vue kebab-case tag and a declared innerHTML among what may hold an unknown id ([c09e323](https://github.com/markuplint/markuplint/commit/c09e323c8f592e1de907698c1fb3cedc38e5afd9)), closes [#4845](https://github.com/markuplint/markuplint/issues/4845)
* **ml-core:** decode the character references of a text node ([f0f8076](https://github.com/markuplint/markuplint/commit/f0f8076b0aa249d13d9eda15c3b49b060e9a055e)), closes [#32](https://github.com/markuplint/markuplint/issues/32) [#32](https://github.com/markuplint/markuplint/issues/32) [#32](https://github.com/markuplint/markuplint/issues/32) [#4897](https://github.com/markuplint/markuplint/issues/4897)
* **ml-core:** do not decode again the value of an attribute that a pretender makes ([87942cb](https://github.com/markuplint/markuplint/commit/87942cb6c77a981e2183482589249a639488fe67))
* **ml-core:** follow the integration points of the language ([a659391](https://github.com/markuplint/markuplint/commit/a659391453b6d2e35ed17609f98b5abcf036e27e))
* **ml-core:** give no isContentEditable to an element outside the HTML namespace ([7a31a00](https://github.com/markuplint/markuplint/commit/7a31a002f9be9249454202a545bf1e8b468ca263))
* **ml-core:** let an attribute that the framework merges decide where it is written first ([1d6ec80](https://github.com/markuplint/markuplint/commit/1d6ec8056ae0bcb706d38888d6846ca71e124335))
* **ml-core:** name an SVG or MathML element in HTML as the HTML parser does ([c55bcc8](https://github.com/markuplint/markuplint/commit/c55bcc8509c3616d0cbada3b3bf71cf47a544c38))
* **ml-core:** put the elements a pretender declares into the id lookup of its tree ([62311ae](https://github.com/markuplint/markuplint/commit/62311ae0340553bede04aa3dcfbbdaab9ff5d58c))
* **ml-core:** read a CDATA section of foreign content as written ([14125bd](https://github.com/markuplint/markuplint/commit/14125bdc944c4da437d56661374a78299c08639e)), closes [#65](https://github.com/markuplint/markuplint/issues/65) [#65](https://github.com/markuplint/markuplint/issues/65)
* **ml-core:** read aria-hidden as browsers do, and locate repeated tokens of a joined list ([bcb83ae](https://github.com/markuplint/markuplint/commit/bcb83aea25f60ae47bb076d8875b5e12024e89c9))
* **ml-core:** read foreign content and integration points as the HTML parser does ([da31081](https://github.com/markuplint/markuplint/commit/da31081a8a581aecc0b311bc64538f6709a34f2a))
* **ml-core:** read one attribute of two of one name in every lookup ([7ff31c0](https://github.com/markuplint/markuplint/commit/7ff31c0ca13b8f99ccd6a10fc532435e726aa11b)), closes [#4824](https://github.com/markuplint/markuplint/issues/4824)
* **ml-core:** read the integration point of an element by its own name and encoding ([9bb4bb7](https://github.com/markuplint/markuplint/commit/9bb4bb7d2c1d95dc3583946a9ef7bc90b07cca26))
* **ml-core:** read the value and the attribute of a name that the DOM has ([99221be](https://github.com/markuplint/markuplint/commit/99221be5fbea6fc8701d5c8fbb1b2f19b7cce9e5)), closes [#4939](https://github.com/markuplint/markuplint/issues/4939) [#4928](https://github.com/markuplint/markuplint/issues/4928)
* **ml-core:** read what the framework renders away, and the chains of v-if, as they render ([130a988](https://github.com/markuplint/markuplint/commit/130a988f5d4e12b13b3c893827f465ede507b68b))
* **ml-core:** split class names and token lists on ASCII white space only ([0000f95](https://github.com/markuplint/markuplint/commit/0000f95a2fcc94c6b35905c9c6fa936a5461c408))
* **ml-core:** take a computed name of non-ASCII white space only for a name ([edd03d7](https://github.com/markuplint/markuplint/commit/edd03d71995f5d034c2f7955e7d82e7860286e46))
* **ml-core:** take a spread after contenteditable as one that may override it ([f9f2a96](https://github.com/markuplint/markuplint/commit/f9f2a96f1b05b39cbc4b70fbc429fba16bcdd449))
* **ml-core:** take only ASCII white space for white space in isWhitespace and isEmpty ([db227f9](https://github.com/markuplint/markuplint/commit/db227f9bafe57606c4c82a278ec0ec1e0b291044))
* **ml-core:** take what a component holds as not known to be editable ([055870a](https://github.com/markuplint/markuplint/commit/055870a845cea50fb27b500e41a6e9a4d4709e6e))
* **ml-core:** tell an element that may have a name from one that has none ([d2af8ff](https://github.com/markuplint/markuplint/commit/d2af8fff1146b5126655bafa369237f42780ea18))
* **ml-core:** treat an element whose aria-labelledby may refer to an unknown id as possibly named ([688ea2b](https://github.com/markuplint/markuplint/commit/688ea2b4174b2a3ebd8d429ad60e7c9383cc3b88)), closes [#4893](https://github.com/markuplint/markuplint/issues/4893)

### Features

* **ml-core:** add `MLAttr#isSpread` and read it in `MLElement#hasSpreadAttr` ([9f96703](https://github.com/markuplint/markuplint/commit/9f96703088cd600f35654450f812482b1eff4085))
* **ml-core:** add `MLElement#treeMayHoldUnknownId` for the tree that may hold an unknown id ([cbaa409](https://github.com/markuplint/markuplint/commit/cbaa409d8353e8dbd52af8339a8313e0ea8dcffa))
* **ml-core:** implement MLElement#isContentEditable ([d842983](https://github.com/markuplint/markuplint/commit/d842983cd29f7aa386d2796c28c26191e3fa608f))
* **ml-core:** tell the elements a component renders, and whether a referenced text is known ([e24cd47](https://github.com/markuplint/markuplint/commit/e24cd47d13fdcb3bea79488fb4882441a94a7fd0))
* **ml-core:** tell whether the element satisfies a required ARIA property ([d5e1226](https://github.com/markuplint/markuplint/commit/d5e12262e9a3ababcebe6290b02e0a97579bcf96))
* **shared:** decode an attribute value with where each character is written ([bb62c9e](https://github.com/markuplint/markuplint/commit/bb62c9e43de9700732767e549409da274860d29d))


## [5.6.1](https://github.com/markuplint/markuplint/compare/v5.6.0...v5.6.1) (2026-11-13)

### Bug Fixes

* **ml-core:** add MLAttr#duplicateKey for the repeat of a directive ([0ea2d1e](https://github.com/markuplint/markuplint/commit/0ea2d1ea122437e35823c41e917dd26d0c7f3567))


# [5.6.0](https://github.com/markuplint/markuplint/compare/v5.5.0...v5.6.0) (2026-11-12)

### Bug Fixes

* **ml-core:** compute the slot assignment of a declarative shadow root ([381ce83](https://github.com/markuplint/markuplint/commit/381ce8308c9f3e5602654bbbdec6a5a3f8597941))
* **ml-core:** do not take a spread attribute for a directive of a template element ([9af419e](https://github.com/markuplint/markuplint/commit/9af419ec690df40448f4afa3a5c37933f35e4830))
* **ml-core:** find the innermost node whose range holds a location ([d45b662](https://github.com/markuplint/markuplint/commit/d45b6623a7fe85b675263a74ad85e3d86fa7a422))
* **ml-core:** read the declarative shadow root of a pretended host first ([905cbf6](https://github.com/markuplint/markuplint/commit/905cbf6f541c2dd8475ec4c4a3d2383b2a95341c)), closes [#4527](https://github.com/markuplint/markuplint/issues/4527)
* **ml-core:** report an invalid selector of a pretender as an error of the configuration ([3af8221](https://github.com/markuplint/markuplint/commit/3af8221583b0d16805c250cfa0a84baa8733fdc4))

### Features

* **ml-core:** add MLElement#isUnresolvedComponent ([9da55f2](https://github.com/markuplint/markuplint/commit/9da55f206aeeed4285cf094f9f033b3e92650365))


# [5.5.0](https://github.com/markuplint/markuplint/compare/v5.4.0...v5.5.0) (2026-11-10)

### Bug Fixes

* **ml-core:** cite the DOM, CSSOM View and DOM Parsing members at their current anchors ([809f9f0](https://github.com/markuplint/markuplint/commit/809f9f0ae61adca02c9b51beaf7660706f1eaf02))
* **ml-core:** omit unrendered template content from accessible names ([55688bc](https://github.com/markuplint/markuplint/commit/55688bc6a7b5860de775760fae1fdf9ba6bd94e6))
* **ml-core:** return the last element child from lastElementChild ([f58cc9f](https://github.com/markuplint/markuplint/commit/f58cc9f2ae9d438ae2235ff6745c00d8a4be517f)), closes [#4503](https://github.com/markuplint/markuplint/issues/4503)

### Features

* **ml-core:** make the DOM tree-aware: template content and declarative shadow roots are trees ([651852d](https://github.com/markuplint/markuplint/commit/651852da83052f7a51aab5f2dd06a4f18d19d36a))
* **ml-core:** render a literal in an attribute value as the framework renders it ([f6ff61d](https://github.com/markuplint/markuplint/commit/f6ff61d91d180937db972f908e81d796ca9a4774))


# [5.4.0](https://github.com/markuplint/markuplint/compare/v5.3.0...v5.4.0) (2026-10-29)

### Features

* **ml-core:** expose what the accessible name computation reaches ([2a29d84](https://github.com/markuplint/markuplint/commit/2a29d84ca196ad1808ede49e75796df7c599d2e8)), closes [#4408](https://github.com/markuplint/markuplint/issues/4408)


# [5.3.0](https://github.com/markuplint/markuplint/compare/v5.2.0...v5.3.0) (2026-10-21)

### Bug Fixes

* make published packages loadable from require() and put types first ([723106f](https://github.com/markuplint/markuplint/commit/723106f51aac4e60dc02db2c1a894617368b0253)), closes [#4198](https://github.com/markuplint/markuplint/issues/4198)
* **ml-core:** add MLElement.isCustomElement so :model() matches #custom ([befdf3b](https://github.com/markuplint/markuplint/commit/befdf3be6623331b4fc5dca773df6ba745ea10ee)), closes [#custom](https://github.com/markuplint/markuplint/issues/custom)
* **ml-core:** decide by the name that the DOM gives an attribute ([68f732c](https://github.com/markuplint/markuplint/commit/68f732ce3eec1203fbed479af1f1488e5f272a47))
* **ml-core:** make the type selector and the pretender guard read `isNativeTag` of the parser ([9f7877f](https://github.com/markuplint/markuplint/commit/9f7877f10a02d86e5efe5254b414ef232f08c2a6))
* **ml-core:** match attribute names case-insensitively in getAttributeToken ([418e627](https://github.com/markuplint/markuplint/commit/418e627d6f7402136654ed6f1007b06ad6da3d86)), closes [#4180](https://github.com/markuplint/markuplint/issues/4180)
* **ml-core:** read a prefixed name as the HTML parser does and match Vue props by either spelling ([fe6cd8f](https://github.com/markuplint/markuplint/commit/fe6cd8f949fd28212e2123e4129c8dc3d7b0404f))
* **ml-core:** tell the selector whether the document tells the case of a tag name apart ([f0a9c17](https://github.com/markuplint/markuplint/commit/f0a9c1783bd237f307647f0b3cb978edeb814037))
* **ml-core:** treat a pretender target that is a component name as a component ([f20dc1b](https://github.com/markuplint/markuplint/commit/f20dc1be225e2f2e90f2c721bc2c10e8847b9809))
* **rules:** compare attribute names as the DOM does in the rules that list attributes ([51faee6](https://github.com/markuplint/markuplint/commit/51faee6f13a8f09f136438873991f0581071012a))
* **selector:** match a prefixed attribute by its local name as well ([a9beb11](https://github.com/markuplint/markuplint/commit/a9beb112b87bf9ade372ede0fe0d7958d05027fc))

### Features

* **ml-core:** ask whether a name is a prefix of an attribute, and keep suggesting the property ([bd195ef](https://github.com/markuplint/markuplint/commit/bd195ef6ededb80482c642a86360c5f932f8b91b))
* **ml-core:** expose attrNameCaseSensitive on MLDocument ([d73a2fd](https://github.com/markuplint/markuplint/commit/d73a2fdc337425e6203da696abe785172f7b277d)), closes [#4229](https://github.com/markuplint/markuplint/issues/4229)
* **ml-core:** read the parser's name rules through the document ([b4f03ea](https://github.com/markuplint/markuplint/commit/b4f03eaff13f52421993bbec490330a4039ee850)), closes [MLElement#tagNameKind](https://github.com/MLElement/issues/tagNameKind)
* **parser-utils:** let a parser say how an attribute name gets into the DOM ([abd81e5](https://github.com/markuplint/markuplint/commit/abd81e5d20f4ffeb0ba878e77fd4122c1a803a9f))

### Performance Improvements

* **ml-core:** guard debug logging on the rule mapper and verify paths ([1a6249f](https://github.com/markuplint/markuplint/commit/1a6249f333e2dc75d65607b5059f9d8d647e7b3b))


# [5.2.0](https://github.com/markuplint/markuplint/compare/v5.1.1...v5.2.0) (2026-10-13)

### Bug Fixes

- **ml-core:** resolve the namespace of a component and the children given to it ([00ecbba](https://github.com/markuplint/markuplint/commit/00ecbbae6095dd8eb7d10148633d6610bed7f1e2))
- **ml-core:** return the DOM values from MLAttr.namespaceURI ([05467ad](https://github.com/markuplint/markuplint/commit/05467ad28d61ae0a272c8335db9a0b2f614e5592))
- use caret ranges for third-party dependencies of published packages ([5fb5d2e](https://github.com/markuplint/markuplint/commit/5fb5d2ee81eaeea45fe7256a40dd41c95ff0d672))

## [5.1.1](https://github.com/markuplint/markuplint/compare/v5.1.0...v5.1.1) (2026-10-09)

**Note:** Version bump only for package @markuplint/ml-core

# [5.1.0](https://github.com/markuplint/markuplint/compare/v5.0.1...v5.1.0) (2026-10-08)

### Bug Fixes

- **ml-core:** compute the accessible name of a pretender from what it renders ([22ea8f9](https://github.com/markuplint/markuplint/commit/22ea8f9da831a06084e5748ec5db44c6e1e66e24)), closes [#4056](https://github.com/markuplint/markuplint/issues/4056)
- **ml-core:** ignore the children of a component that never renders them in its name ([9867097](https://github.com/markuplint/markuplint/commit/986709732e69ed2bc63d7261efbaeb1567ab6505)), closes [#4056](https://github.com/markuplint/markuplint/issues/4056)
- **ml-core:** mark the slot content mutable when any of several slots has unknown content ([b657ab9](https://github.com/markuplint/markuplint/commit/b657ab97de39242ba3d26d5484693230d89400aa))
- **ml-core:** narrow getNodeStoreFor()'s parameter to MLDocument ([bbdbc44](https://github.com/markuplint/markuplint/commit/bbdbc444a2e5267418ef8adedb9e3e40aa42b6e6)), closes [#4081](https://github.com/markuplint/markuplint/issues/4081) [/github.com/markuplint/markuplint/pull/4081#discussion_r4162890932](https://github.com//github.com/markuplint/markuplint/pull/4081/issues/discussion_r4162890932)
- **ml-core:** omit a forwarded attribute the usage site does not write ([7be4d86](https://github.com/markuplint/markuplint/commit/7be4d867ed95f6e50f68a7bd267bf693a18e7c4c))
- **ml-core:** scope NodeStore per document instead of a process-wide singleton ([71e2042](https://github.com/markuplint/markuplint/commit/71e204262261ca4317bb1fbe8967e998dd24628f))

### Features

- **ml-core:** build slot wrappers and static contents for pretenders ([7770c19](https://github.com/markuplint/markuplint/commit/7770c197e76f6cc6f1f8380c4b8221d9e878e058)), closes [#4054](https://github.com/markuplint/markuplint/issues/4054)
- **ml-core:** let setCode swap in pretenders within the same re-parse ([0b8a3c5](https://github.com/markuplint/markuplint/commit/0b8a3c5e8b9ce048dedae43e8ba1cc91f9ec5e31)), closes [#4064](https://github.com/markuplint/markuplint/issues/4064)

## [5.0.1](https://github.com/markuplint/markuplint/compare/v5.0.0...v5.0.1) (2026-09-22)

**Note:** Version bump only for package @markuplint/ml-core

# [5.0.0](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.7...v5.0.0) (2026-09-11)

**Note:** Version bump only for package @markuplint/ml-core

# [5.0.0-rc.7](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.6...v5.0.0-rc.7) (2026-08-31)

### Bug Fixes

- **ml-core:** fix named rule group disable propagation and validation ([139f466](https://github.com/markuplint/markuplint/commit/139f4661a12ac10b15ade305c30bbd8234b07b0f))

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

### Bug Fixes

- **ml-core:** look up dedupe contract under both alias and base rule names ([a5dde7e](https://github.com/markuplint/markuplint/commit/a5dde7e23a12a43d976fbfaa1cc3dec67265447e)), closes [#3844](https://github.com/markuplint/markuplint/issues/3844) [#3871](https://github.com/markuplint/markuplint/issues/3871)
- **ml-core:** re-verify fixed code and detect N-pass fix cycles ([8c96516](https://github.com/markuplint/markuplint/commit/8c96516d8057acdcf06dc279c2183390f0966e98)), closes [#3890](https://github.com/markuplint/markuplint/issues/3890) [#3891](https://github.com/markuplint/markuplint/issues/3891)
- **ml-core:** stop accumulating duplicate mapping errors across setCode ([2874d5b](https://github.com/markuplint/markuplint/commit/2874d5b60b24ccc501f7dae1f6ab25fb6e51e58b)), closes [#3900](https://github.com/markuplint/markuplint/issues/3900)
- **pretenders:** resolve same-named components via imports, not scan order ([#3957](https://github.com/markuplint/markuplint/issues/3957)) ([d46a514](https://github.com/markuplint/markuplint/commit/d46a5148c4d7afb156962f4ed795f40a9324e6c5)), closes [#3951](https://github.com/markuplint/markuplint/issues/3951) [#3951](https://github.com/markuplint/markuplint/issues/3951) [#3951](https://github.com/markuplint/markuplint/issues/3951)
- **rules:** surface disallowed-element reason via reasonOnly (close [#3815](https://github.com/markuplint/markuplint/issues/3815)) ([#3986](https://github.com/markuplint/markuplint/issues/3986)) ([0142cec](https://github.com/markuplint/markuplint/commit/0142cec667f70fee086f2a6e06d7a26e66bda380))

### Code Refactoring

- **rules:** redesign v5 rule system — naming, splits, specConformance ([#3989](https://github.com/markuplint/markuplint/issues/3989)) ([e925565](https://github.com/markuplint/markuplint/commit/e925565ce537848d7d1573369723cbce724a841b)), closes [#4](https://github.com/markuplint/markuplint/issues/4) [#aside-conditional-role-mapping-aria-13](https://github.com/markuplint/markuplint/issues/aside-conditional-role-mapping-aria-13)

- fix(ml-core)!: reject pretender on standard HTML elements ([0576425](https://github.com/markuplint/markuplint/commit/0576425baf9b78141523bcd0e4a102062b96bc81)), closes [#3740](https://github.com/markuplint/markuplint/issues/3740)

### Features

- **ml-core:** hook-based dedupe for parse-error channel via mirrorsParseErrorCodes ([6a36f17](https://github.com/markuplint/markuplint/commit/6a36f17d292a2400494a3670c93cb2f02999b48b)), closes [#3844](https://github.com/markuplint/markuplint/issues/3844)
- **ml-core:** surface non-fatal parser errors via opt-in parse-error channel ([d715fbe](https://github.com/markuplint/markuplint/commit/d715fbe586c478b98472a570b3175873cf244aef)), closes [#3844](https://github.com/markuplint/markuplint/issues/3844)

### BREAKING CHANGES

- **rules:** with no alias coverage.
- `pretenders` config entries whose selector matches a
  standard HTML element are now ignored. Configurations that previously
  relied on `<marquee as="div">` to suppress markuplint violations must
  remove the entry; the original element is now linted on its own merits.

# [5.0.0-rc.4](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.3...v5.0.0-rc.4) (2026-04-19)

**Note:** Version bump only for package @markuplint/ml-core

# [5.0.0-rc.3](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.2...v5.0.0-rc.3) (2026-04-19)

**Note:** Version bump only for package @markuplint/ml-core

# [5.0.0-rc.2](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.1...v5.0.0-rc.2) (2026-04-15)

### Bug Fixes

- **ml-core:** propagate base rule disable to virtual rules in nodeRules/childNodeRules ([06fa269](https://github.com/markuplint/markuplint/commit/06fa2695d43671adc1ebcadf1304aca44fd10919)), closes [#3578](https://github.com/markuplint/markuplint/issues/3578)

- build!: remove ESLint and replace with oxlint ([1e0a337](https://github.com/markuplint/markuplint/commit/1e0a337707f76b903b16beeeb8c4d4fc0d8fc9e4))
- feat(ml-core)!: remove deprecated getIndent function ([7ab1a2d](https://github.com/markuplint/markuplint/commit/7ab1a2dae8f36002f4e5f3108a400bb9095db319))

### Features

- **ml-core:** propagate option overrides to virtual rules in nodeRules/childNodeRules ([9cb9521](https://github.com/markuplint/markuplint/commit/9cb9521fc1303c132f547ffd1e8c82b3b9099bef))

### BREAKING CHANGES

- ESLint is no longer used. Use oxlint instead.
- getIndent() has been removed from the public API.

# [5.0.0-rc.1](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.0...v5.0.0-rc.1) (2026-03-27)

### Bug Fixes

- add isFatalError guard to MLEngine.exec and fix accname Deno crash ([c4b20de](https://github.com/markuplint/markuplint/commit/c4b20de128b2cfee582b3588e5004cb90065825b))
- **ml-core:** add DOM stubs for TS 6 lib.dom.d.ts updates ([837a2ba](https://github.com/markuplint/markuplint/commit/837a2bad5afe967d4d309b91d056b46fc91c7512))

- feat(ml-core)!: resolve node references via UUID instead of object refs ([e9b6f4e](https://github.com/markuplint/markuplint/commit/e9b6f4e68bda2f60c9fa69699bf251b51874a4ac))

### BREAKING CHANGES

- MLDOM now resolves parent and pair nodes via UUID
  strings from the AST instead of direct object references.

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>

# [5.0.0-rc.0](https://github.com/markuplint/markuplint/compare/v5.0.0-alpha.3...v5.0.0-rc.0) (2026-03-12)

### Bug Fixes

- **pretenders:** fix false positives in children detection and harden tests ([96f7af3](https://github.com/markuplint/markuplint/commit/96f7af3adf4d6a3b8c65a9e9464cf1bf34c48613))

### Features

- **pretenders,ml-core:** implement slots detection in JSX scanner and ml-core consumption ([ad9c8e2](https://github.com/markuplint/markuplint/commit/ad9c8e20d233cddc752fce9ad83838857f81787f)), closes [#3341](https://github.com/markuplint/markuplint/issues/3341)

# [5.0.0-alpha.3](https://github.com/markuplint/markuplint/compare/v5.0.0-alpha.2...v5.0.0-alpha.3) (2026-02-26)

### Bug Fixes

- **ml-core:** treat edits within a single FixData as atomic unit ([0bb980b](https://github.com/markuplint/markuplint/commit/0bb980b7cc6fc9b89a82f3d4df58b7137a6b8766))

### Features

- **ml-core:** add cursor offset computation and fix summary metadata ([74b6e28](https://github.com/markuplint/markuplint/commit/74b6e28e4be2802e841697899f57f6ae04e4ffe9))
- **ml-core:** add multi-pass fix loop and cycle detection ([866b1d5](https://github.com/markuplint/markuplint/commit/866b1d54199ed1f1b5195cd0f61f3ee392b1d8a7))

# [5.0.0-alpha.2](https://github.com/markuplint/markuplint/compare/v5.0.0-alpha.1...v5.0.0-alpha.2) (2026-02-23)

### Features

- **ml-core:** implement autofix engine with fix-applier and rule-fixer ([36efcec](https://github.com/markuplint/markuplint/commit/36efcecb17e2f4e0729390b1684e571c13c38a38))

### BREAKING CHANGES

- **ml-core:** verify() now returns VerifyResult instead of
  Violation[]. RuleSeed.fix() is removed in favor of inline fix
  callbacks on report().

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>

# [5.0.0-alpha.1](https://github.com/markuplint/markuplint/compare/v5.0.0-alpha.0...v5.0.0-alpha.1) (2026-02-22)

**Note:** Version bump only for package @markuplint/ml-core

# [5.0.0-alpha.0](https://github.com/markuplint/markuplint/compare/v4.14.1...v5.0.0-alpha.0) (2026-02-20)

### Bug Fixes

- **ml-core:** improve detection of namespace ([5b507ad](https://github.com/markuplint/markuplint/commit/5b507ad7c19c5015b8ce587845d901e31dfa6518))
- treat orphaned end tags as bogus instead of plain text ([#1575](https://github.com/markuplint/markuplint/issues/1575)) ([557199a](https://github.com/markuplint/markuplint/commit/557199a6960ab35573a544f9a33c00e98eb9967e))
- use explicit `export type` for type-only re-exports ([7c77c05](https://github.com/markuplint/markuplint/commit/7c77c05619518c8d18a183132040f5b2cd0ab6ec))

- feat(ml-core)!: adapt DOM layer to simplified AST types ([5d92f2b](https://github.com/markuplint/markuplint/commit/5d92f2be75ce0d45823fb26f72588aecee278ba3))

### Features

- delete htmx-parser, simplify alpine-parser, add migration guide and tests ([f8dbb09](https://github.com/markuplint/markuplint/commit/f8dbb090707d8cfbf3d859a9b868b2087064f89b))
- **ml-core:** add directive and IDL resolution to MLAttr constructor ([ba0ad66](https://github.com/markuplint/markuplint/commit/ba0ad66585c022cdb34fda8a8191bcc9af078e07))
- **ml-core:** add expandNamedRules for named rule groups in rules section ([7eed355](https://github.com/markuplint/markuplint/commit/7eed355075cee90b17a79c0f8a5b18213d1ce54e))
- **ml-core:** implement VirtualRule system for named nodeRules ([864f51d](https://github.com/markuplint/markuplint/commit/864f51d54dba26c6af2bc45eea3566db5f7d8e26))
- **ml-core:** require defaultValue for non-boolean rule types in createRule ([6c99908](https://github.com/markuplint/markuplint/commit/6c999087feff4fb8906cf47d564ee08ca8e5f450)), closes [#808](https://github.com/markuplint/markuplint/issues/808)
- **ml-core:** the each block skips linting in childNodes ([d5ca83d](https://github.com/markuplint/markuplint/commit/d5ca83d5ec6dc9b2f40b5d6599b07cc4746f3dca))
- **ml-core:** wire ruleCommonSettings through MLCore to Document ([28bb176](https://github.com/markuplint/markuplint/commit/28bb17601b983b3789b2ae200bd77ad887905cda))
- **ml-spec:** add declarative directivePatterns for parser-less framework support ([ceb9aa6](https://github.com/markuplint/markuplint/commit/ceb9aa67048e3a058b40a9e4d91eb903c8ff1861))

### Performance Improvements

- **ml-core:** add memoization cache to MLElement.getAccessibleName() ([cdbe289](https://github.com/markuplint/markuplint/commit/cdbe289755312ee30e3f02171f42bf2c00412eea)), closes [#2179](https://github.com/markuplint/markuplint/issues/2179)

### BREAKING CHANGES

- Multiple breaking changes to DOM API:

MLToken:

- Compute end positions via getEndCol/getEndLine helpers
  instead of storing them as private fields
- Use \_astToken.offset/line/col directly

MLElement:

- Remove selfClosingSolidus property
- Add blockBehavior: MLASTBlockBehavior | null

MLBlock:

- Replace conditionalType with blockBehavior property

Node traversal:

- Use blockBehavior?.type instead of conditionalType

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>

## [4.13.3](https://github.com/markuplint/markuplint/compare/@markuplint/ml-core@4.13.2...@markuplint/ml-core@4.13.3) (2026-02-10)

**Note:** Version bump only for package @markuplint/ml-core

## [4.13.2](https://github.com/markuplint/markuplint/compare/@markuplint/ml-core@4.13.1...@markuplint/ml-core@4.13.2) (2025-11-05)

**Note:** Version bump only for package @markuplint/ml-core

## [4.13.1](https://github.com/markuplint/markuplint/compare/@markuplint/ml-core@4.13.0...@markuplint/ml-core@4.13.1) (2025-08-24)

**Note:** Version bump only for package @markuplint/ml-core

# [4.13.0](https://github.com/markuplint/markuplint/compare/@markuplint/ml-core@4.12.4...@markuplint/ml-core@4.13.0) (2025-08-13)

### Bug Fixes

- ensure that each `clean` command correctly removes build files ([110b78e](https://github.com/markuplint/markuplint/commit/110b78e85379d29a84ca68325127344a87a570b6))

### Features

- **markuplint:** add maxViolations support to API layer ([cb6d577](https://github.com/markuplint/markuplint/commit/cb6d577483a38e32a378d89a13e950c0eb311b09))
- **markuplint:** add status field to MLResultInfo and simplify verification ([56deb99](https://github.com/markuplint/markuplint/commit/56deb999a330bb7d91333dc464a034cbc6010479))
- **ml-core:** add new DOM API properties from TypeScript 5.9.2 ([a6cfed3](https://github.com/markuplint/markuplint/commit/a6cfed32c3abf6874161aad9c4f5c47541320b7b))
- **ml-core:** add validation for rule existence ([4c7ee75](https://github.com/markuplint/markuplint/commit/4c7ee758bd98737e8df7b0aa247306e61e48d30a))
- **ml-core:** add ViolationCollector for performance optimization ([a4e9694](https://github.com/markuplint/markuplint/commit/a4e9694a87f3e0958a59974ad6d03775831ec399))
- **ml-core:** enhance ViolationCollector for max-count functionality ([92316a4](https://github.com/markuplint/markuplint/commit/92316a4b070a1d53ae12cf1ae8cfdf3444e02025))
- **ml-core:** implement consistent textContent property across DOM nodes ([6c0fb62](https://github.com/markuplint/markuplint/commit/6c0fb62ded45f779f30602bf11299e928bdf24aa))

## [4.12.4](https://github.com/markuplint/markuplint/compare/@markuplint/ml-core@4.12.3...@markuplint/ml-core@4.12.4) (2025-04-13)

**Note:** Version bump only for package @markuplint/ml-core

## [4.12.3](https://github.com/markuplint/markuplint/compare/@markuplint/ml-core@4.12.2...@markuplint/ml-core@4.12.3) (2025-03-09)

**Note:** Version bump only for package @markuplint/ml-core

## [4.12.2](https://github.com/markuplint/markuplint/compare/@markuplint/ml-core@4.12.1...@markuplint/ml-core@4.12.2) (2025-02-27)

**Note:** Version bump only for package @markuplint/ml-core

## [4.12.1](https://github.com/markuplint/markuplint/compare/@markuplint/ml-core@4.12.0...@markuplint/ml-core@4.12.1) (2025-02-11)

**Note:** Version bump only for package @markuplint/ml-core

# [4.12.0](https://github.com/markuplint/markuplint/compare/@markuplint/ml-core@4.11.0...@markuplint/ml-core@4.12.0) (2025-02-04)

### Bug Fixes

- **ml-core:** fix to match pretended element type selectors ([3f6d139](https://github.com/markuplint/markuplint/commit/3f6d1395ca6aab3698bfde771e8ba7086acb83c7))

### Features

- **ml-core:** add `matchMLSelector` method to Element ([cd822d6](https://github.com/markuplint/markuplint/commit/cd822d6f3f7b899ffbc03646337cb018d72ce5e7))

# [4.11.0](https://github.com/markuplint/markuplint/compare/@markuplint/ml-core@4.10.5...@markuplint/ml-core@4.11.0) (2024-12-04)

### Features

- **ml-core:** add `caretPositionFromPoint` prop to MLDocument ([8f7e822](https://github.com/markuplint/markuplint/commit/8f7e822d29f6ec287b9470eae0f4630cc2627eb7))
- **ml-core:** add `currentCSSZoom` prop to MLElement ([8b12e07](https://github.com/markuplint/markuplint/commit/8b12e07481ee1bbe2d54c9b4179e06ed01250662))
- **ml-core:** add `fragmentDirective` prop to MLDocument ([a62b6b1](https://github.com/markuplint/markuplint/commit/a62b6b10612601fd49bcd35f23723f0466d1b988))
- **ml-core:** add `writingSuggestions` prop to MLElement ([59c1d66](https://github.com/markuplint/markuplint/commit/59c1d6682cff93a17d0da8da3cd3c4dd1c63482b))

## [4.10.5](https://github.com/markuplint/markuplint/compare/@markuplint/ml-core@4.10.4...@markuplint/ml-core@4.10.5) (2024-11-17)

**Note:** Version bump only for package @markuplint/ml-core

## [4.10.4](https://github.com/markuplint/markuplint/compare/@markuplint/ml-core@4.10.3...@markuplint/ml-core@4.10.4) (2024-10-31)

**Note:** Version bump only for package @markuplint/ml-core

## [4.10.3](https://github.com/markuplint/markuplint/compare/@markuplint/ml-core@4.10.2...@markuplint/ml-core@4.10.3) (2024-10-28)

**Note:** Version bump only for package @markuplint/ml-core

## [4.10.2](https://github.com/markuplint/markuplint/compare/@markuplint/ml-core@4.10.1...@markuplint/ml-core@4.10.2) (2024-10-27)

**Note:** Version bump only for package @markuplint/ml-core

## [4.10.1](https://github.com/markuplint/markuplint/compare/@markuplint/ml-core@4.10.0...@markuplint/ml-core@4.10.1) (2024-10-15)

**Note:** Version bump only for package @markuplint/ml-core

# [4.10.0](https://github.com/markuplint/markuplint/compare/@markuplint/ml-core@4.9.0...@markuplint/ml-core@4.10.0) (2024-10-14)

### Features

- **ml-core:** enabled control over parse-error output using `severity.parseError` ([7ef6d6a](https://github.com/markuplint/markuplint/commit/7ef6d6ad58845c81367d5a2944c254a12eeaa17e))

# [4.9.0](https://github.com/markuplint/markuplint/compare/@markuplint/ml-core@4.8.3...@markuplint/ml-core@4.9.0) (2024-09-23)

### Features

- **ml-core:** update DOM API according to TypeScript DOM Libs ([b95b689](https://github.com/markuplint/markuplint/commit/b95b689a84f0a176175943edf5d4163de8b1522f))

## [4.8.3](https://github.com/markuplint/markuplint/compare/@markuplint/ml-core@4.8.2...@markuplint/ml-core@4.8.3) (2024-09-02)

**Note:** Version bump only for package @markuplint/ml-core

## [4.8.2](https://github.com/markuplint/markuplint/compare/@markuplint/ml-core@4.8.1...@markuplint/ml-core@4.8.2) (2024-06-25)

### Bug Fixes

- **ml-core:** `localName` returns lowercase when using case-sensitive parser for tag names ([b1acadd](https://github.com/markuplint/markuplint/commit/b1acaddfd6bf939ee809f6419ce85a701033ca4f))
- **ml-core:** selector matches both pretender's name and original name ([c683711](https://github.com/markuplint/markuplint/commit/c6837114638e07b22e8b35a4f6944e400222e69e))

## [4.8.1](https://github.com/markuplint/markuplint/compare/@markuplint/ml-core@4.8.0...@markuplint/ml-core@4.8.1) (2024-06-09)

### Bug Fixes

- fix to export type files ([eff4bbf](https://github.com/markuplint/markuplint/commit/eff4bbfd127574809dc5e15d7cafe87699758ee0))

# [4.8.0](https://github.com/markuplint/markuplint/compare/@markuplint/ml-core@4.7.2...@markuplint/ml-core@4.8.0) (2024-05-28)

### Features

- **ml-core:** change `childNodes` to no longer return fragment nodes ([bc41f13](https://github.com/markuplint/markuplint/commit/bc41f13c15ee61616ab9673ed81df52d19786c31))
- **ml-core:** separate getter `childNodes` and method `getPureChildNodes()` ([a98d22c](https://github.com/markuplint/markuplint/commit/a98d22c5bd291158ceae21c52580136e49bb938b))

## [4.7.2](https://github.com/markuplint/markuplint/compare/@markuplint/ml-core@4.7.1...@markuplint/ml-core@4.7.2) (2024-05-12)

**Note:** Version bump only for package @markuplint/ml-core

## [4.7.1](https://github.com/markuplint/markuplint/compare/@markuplint/ml-core@4.7.1-alpha.0...@markuplint/ml-core@4.7.1) (2024-05-04)

**Note:** Version bump only for package @markuplint/ml-core

## [4.7.1-alpha.0](https://github.com/markuplint/markuplint/compare/@markuplint/ml-core@4.7.0...@markuplint/ml-core@4.7.1-alpha.0) (2024-05-04)

**Note:** Version bump only for package @markuplint/ml-core
