# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

# [5.12.0](https://github.com/markuplint/markuplint/compare/v5.11.0...v5.12.0) (2027-01-01)

### Bug Fixes

* decide an allowed-in-body link by what is written ([4d7d2ae](https://github.com/markuplint/markuplint/commit/4d7d2ae19a6ba31232ac3e8b3d1601465e5cd2c2))
* **html-spec:** allow blocking on a link rel=expect ([b2670c0](https://github.com/markuplint/markuplint/commit/b2670c005b302d464200bff3b420fa1e43f4892f)), closes [#5704](https://github.com/markuplint/markuplint/issues/5704)
* **html-spec:** allow HTML, SVG and Content MathML in MathML ([20c3eac](https://github.com/markuplint/markuplint/commit/20c3eacab3c400d31b9a4452644f3a02ebdb2b5d)), closes [#5706](https://github.com/markuplint/markuplint/issues/5706)
* **ml-spec:** compute a name in a time that grows with the number of the elements ([2583457](https://github.com/markuplint/markuplint/commit/25834576ad26cd7fe7cea963593cecb048c259b6)), closes [#5572](https://github.com/markuplint/markuplint/issues/5572)
* **ml-spec:** compute names and roles from what is rendered, without one asking the other again ([a481af2](https://github.com/markuplint/markuplint/commit/a481af2bde9f72cf99fddbceade1b7668c0a0fdd))
* **ml-spec:** do not compute a state from an attribute whose value is not told ([0975a30](https://github.com/markuplint/markuplint/commit/0975a30d132e4f5a993510fa0cddf34b6798bcce))
* **ml-spec:** do not decide aria-owns or ARIA conditions on what the markup does not tell ([774224b](https://github.com/markuplint/markuplint/commit/774224b75fd9d7e209b93b7dd25f1453f743ac28))
* **ml-spec:** do not require a state that the element gives itself ([00f01b0](https://github.com/markuplint/markuplint/commit/00f01b08db4935c0b976430df43a29dde4ebef8e))
* **ml-spec:** do not tell the role of a cell whose table is not in the markup ([818c7b2](https://github.com/markuplint/markuplint/commit/818c7b208bc21e42a6ee16877d35df722aada508))
* **ml-spec:** end the computation of the owners when a role asks for them ([8268154](https://github.com/markuplint/markuplint/commit/826815445925d8c61564801d4bc16b13f5221c1d))
* **ml-spec:** keep a string that both arrays have in mergeArray ([fdaf2e0](https://github.com/markuplint/markuplint/commit/fdaf2e082317c50b0c20cc6c4018114772c76ef0))
* **ml-spec:** keep an answer about an element only while it is read as it is rendered ([9a0bd68](https://github.com/markuplint/markuplint/commit/9a0bd6899cc7fd88a1df657b9817dbc08f792c57))
* **ml-spec:** leave to code only the states that code may set ([73b7579](https://github.com/markuplint/markuplint/commit/73b75793e0d8abc5d29c398cad521703c0773746))
* **ml-spec:** leave what is not displayed or closed out of a name ([8fb2017](https://github.com/markuplint/markuplint/commit/8fb2017814afbeb841e0ecbc4a94c7ed038592ed))
* **ml-spec:** name an img in a figure from its figcaption ([4b1f52b](https://github.com/markuplint/markuplint/commit/4b1f52b9d19270d7ae34648d5d8ab28901ebf8b2))
* **ml-spec:** name an option and an optgroup from their label ([b6ed2d4](https://github.com/markuplint/markuplint/commit/b6ed2d4e865aa609131e24bce9ffa3c4e778fb79))
* **ml-spec:** read a style that code writes a part of by its own declarations ([58e299f](https://github.com/markuplint/markuplint/commit/58e299f3caac8ac2db21b3fd57c79ff75673fe95))
* **ml-spec:** read an element whose hidden attribute is always output as hidden ([841f769](https://github.com/markuplint/markuplint/commit/841f76930f2f8320208e2cef8e6ba8caa376a8fd))
* **ml-spec:** read no name from the content of an element that does not render it ([9de38d2](https://github.com/markuplint/markuplint/commit/9de38d2d049d8fa53a03d2f7fc796e495c5d333c)), closes [#5537](https://github.com/markuplint/markuplint/issues/5537)
* **ml-spec:** read the content of a descendant before its title in a name ([59c3561](https://github.com/markuplint/markuplint/commit/59c3561d21a72d14d8598d772219aaa2ad5c1316))
* **ml-spec:** read the role that an element has for what is in it ([5619034](https://github.com/markuplint/markuplint/commit/561903413204e9cfbed00e9dfdb7898f57eebfb2)), closes [#1265](https://github.com/markuplint/markuplint/issues/1265)
* **ml-spec:** read the style directives of Svelte as they are written ([08e1a14](https://github.com/markuplint/markuplint/commit/08e1a146aef1336a14b8eb98152546d48c8f9ad1))
* **ml-spec:** settle the name, the labels and the spec of an element ([9b205cd](https://github.com/markuplint/markuplint/commit/9b205cdd1e994791901cdd9fa8f32a4f8cbaee96))
* **ml-spec:** settle the names and roles that depend on each other ([ce67062](https://github.com/markuplint/markuplint/commit/ce67062726168d5974f84807aee83ad2fbeb57f3))
* **ml-spec:** take a datalist and what is in it for not rendered ([5305a01](https://github.com/markuplint/markuplint/commit/5305a019eed1701ee8b6a3568d00b9b0d931bf2f))
* **ml-spec:** take visibility as inherited when a style attribute sets it ([16b940e](https://github.com/markuplint/markuplint/commit/16b940ec2795de3b9b8b0307d0bafdaabc283bf8))
* **ml-spec:** tell in one place whether the markup hides an element ([13270b3](https://github.com/markuplint/markuplint/commit/13270b335154eadf5438e55d495621fa6ad38af9))

### Features

* **ml-spec:** add a flag for a directive that renders the content of a `<template>` ([32ce2d4](https://github.com/markuplint/markuplint/commit/32ce2d4249b156aa71ad630aa6ee90c764e15932))
* **ml-spec:** add containertiming and containertimingignore to the global attributes ([10d2eca](https://github.com/markuplint/markuplint/commit/10d2eca30d8fd7191917d0292063e355074c12fb))
* **ml-spec:** add rendersTemplateContentElsewhere to a directive ([8e77ad7](https://github.com/markuplint/markuplint/commit/8e77ad710eec17848a3573ed2602853de116d95f))
* **ml-spec:** export getExplicitRole ([2565512](https://github.com/markuplint/markuplint/commit/2565512272ffa4d1053f6f7b2404857122e3ee27))
* **ml-spec:** tell which elements have no character reference in their text ([279f365](https://github.com/markuplint/markuplint/commit/279f3658017da47bdbb4687e59b2a1620b0b4828))

### Performance Improvements

* **ml-spec:** compute the permitted roles only for a written role ([83fb99c](https://github.com/markuplint/markuplint/commit/83fb99c9d3da632d0520362577e1748e5d3ca677))


# [5.11.0](https://github.com/markuplint/markuplint/compare/v5.10.0...v5.11.0) (2026-12-19)

### Bug Fixes

* correct the missing value default of button[type] and track[kind], and of link ([03f99db](https://github.com/markuplint/markuplint/commit/03f99db614bf177cd0e9d33970b2e2ecfa0463eb))
* **ml-spec:** expose the HTML attribute over its aria-* attribute where HTML-AAM says so ([874af8b](https://github.com/markuplint/markuplint/commit/874af8bb46158cd3b84de2542464192bd0939a6f))
* **ml-spec:** read an ARIA condition the markup leaves undecided only where it can apply ([a0acada](https://github.com/markuplint/markuplint/commit/a0acadaacae297e905e706f77e8994781eefefc4))
* **ml-spec:** read each undecided ARIA condition on its own for required states ([8c42bbd](https://github.com/markuplint/markuplint/commit/8c42bbd09f6deedb2829abbf7c46defa3940385e))
* **ml-spec:** require the role name where the required state reads a native state ([70c02e0](https://github.com/markuplint/markuplint/commit/70c02e02b81dc2e12cc3b3f73f4b17aefaadc983))

### Features

* **html-spec:** mark the proposals whose defaults are open with provisionalDefaults ([73b0f00](https://github.com/markuplint/markuplint/commit/73b0f00536fb65e3dc6af3b96dfb44e0dc1b063e))
* **ml-spec:** accept a family of attribute names and an empty keyword list in the attribute schema ([2f9f97e](https://github.com/markuplint/markuplint/commit/2f9f97e534418fc18be0c4f4de4802332ef82f34)), closes [#5161](https://github.com/markuplint/markuplint/issues/5161)
* **ml-spec:** add `msg` and `msg-*` of DOM Localization to the HTML global attributes ([b786462](https://github.com/markuplint/markuplint/commit/b786462f4be3ae5ece502bbf07a46f242da1b68b))
* **ml-spec:** add drawable to the global attributes ([e27bbb6](https://github.com/markuplint/markuplint/commit/e27bbb6ee89ebba6801b0815f2d6e2122aaff1a9)), closes [#5173](https://github.com/markuplint/markuplint/issues/5173)
* **ml-spec:** add experimentalValues and experimentalTokens to the attribute spec ([42129ac](https://github.com/markuplint/markuplint/commit/42129ac2dabbc50d18a1f60d4171f68fb89077c5)), closes [#5161](https://github.com/markuplint/markuplint/issues/5161) [#5162](https://github.com/markuplint/markuplint/issues/5162)
* **ml-spec:** add overscrollcontainer and overscrollarea to the global attributes ([bd58c70](https://github.com/markuplint/markuplint/commit/bd58c70005f897ef29e89714393a4bc89cf889c5)), closes [#5162](https://github.com/markuplint/markuplint/issues/5162)
* **ml-spec:** give a checkbox with defaultindeterminate aria-checked="mixed" ([4be2b91](https://github.com/markuplint/markuplint/commit/4be2b9162750902b81c48de5740cff022b423e4b)), closes [#5008](https://github.com/markuplint/markuplint/issues/5008) [whatwg/html#13224](https://github.com/whatwg/html/issues/13224)
* **ml-spec:** name a toolbar from its first child legend ([d0694cd](https://github.com/markuplint/markuplint/commit/d0694cd29deb7b8aebdf08e369ce6501c4f252f0)), closes [#5163](https://github.com/markuplint/markuplint/issues/5163)


# [5.10.0](https://github.com/markuplint/markuplint/compare/v5.9.0...v5.10.0) (2026-12-17)

### Bug Fixes

* **ml-spec:** give install the accessible name of the user agent ([98b1f92](https://github.com/markuplint/markuplint/commit/98b1f9232a387152e462c1c2019ea10cbb6170e6))
* **ml-spec:** treat fencedframe as an element with the nothing content model ([2327cf8](https://github.com/markuplint/markuplint/commit/2327cf8313f47162935c57f2b3c57c661e9c5640))

### Features

* add the onfencedtreeclick event handler attribute ([757bb3c](https://github.com/markuplint/markuplint/commit/757bb3cf9d8b882f2b5b7798e4e0d2e5e0042331))
* **ml-spec:** add the clockValueNotGreaterThan attribute property ([c202f87](https://github.com/markuplint/markuplint/commit/c202f87708f96bfdc98e8ab5a5d691b0f0abf972))
* **ml-spec:** read a condition that the markup does not decide as unknown ([cff341c](https://github.com/markuplint/markuplint/commit/cff341cce29dd49266b406be2d0ee6c929d9b4ff))
* **types:** add ConnectionAllowlist for the connectionallowlist attribute of iframe ([adf941c](https://github.com/markuplint/markuplint/commit/adf941cd27555b39654d93b15832c14fc006fb46))
* **types:** add RequiredCSP for the csp attribute of iframe ([a1f2ea0](https://github.com/markuplint/markuplint/commit/a1f2ea041ae1a73a5ea7f21867eb30feb1955252))
* **types:** add the conflicts option to the list type ([7b81aff](https://github.com/markuplint/markuplint/commit/7b81aff9b9147051677705fe0e42b92cb8cfd4ff))
* **types:** check the values of the SVG animation timing attributes ([35c514b](https://github.com/markuplint/markuplint/commit/35c514b1066bb9d3b53b826bf03c551e40ae1a2c)), closes [#5210](https://github.com/markuplint/markuplint/issues/5210)


# [5.9.0](https://github.com/markuplint/markuplint/compare/v5.8.0...v5.9.0) (2026-12-07)

### Bug Fixes

* **html-spec:** flag the SVG presentation attributes and leave fill of animate to its animation ([ee8d559](https://github.com/markuplint/markuplint/commit/ee8d5598cf16d7c0eea2d9f2c2b02eaf8a613e0e)), closes [#5094](https://github.com/markuplint/markuplint/issues/5094)
* **ml-spec:** apply framework #extends on every namespace ([455bed3](https://github.com/markuplint/markuplint/commit/455bed317a5601284067324b0e51c99827fcc89d))
* **ml-spec:** cite the maintained SVG 2 draft at w3c.github.io/svgwg ([9e8de75](https://github.com/markuplint/markuplint/commit/9e8de7552051f146f1f1e2b2381681b63d734a0d)), closes [#5056](https://github.com/markuplint/markuplint/issues/5056)
* **ml-spec:** do not take a key of the object prototype for a heading rank ([92d77d4](https://github.com/markuplint/markuplint/commit/92d77d45ec964660ba23e02042ac38c01389ed20))
* **ml-spec:** read an offset the markup does not tell as unknown in the heading level ([d3fcdac](https://github.com/markuplint/markuplint/commit/d3fcdac827785e6933339d5d5b8c6f654546972c))

### Features

* **ml-spec:** add getPossibleHeadingLevels for a heading offset known only at run time ([b0e4635](https://github.com/markuplint/markuplint/commit/b0e4635cf16b8e1c7747e4648bd40ed2170bfcb5)), closes [#5085](https://github.com/markuplint/markuplint/issues/5085) [#5086](https://github.com/markuplint/markuplint/issues/5086) [#5073](https://github.com/markuplint/markuplint/issues/5073)
* **ml-spec:** add the inherited flag to the attribute spec ([bc94b13](https://github.com/markuplint/markuplint/commit/bc94b13194e9db894fe6d195426733009d3eac55))
* **ml-spec:** add the presentationAttribute flag to the attribute data ([42d6166](https://github.com/markuplint/markuplint/commit/42d616678beb223408721eb1b8ab5574db5038bc))


# [5.8.0](https://github.com/markuplint/markuplint/compare/v5.7.0...v5.8.0) (2026-12-02)

### Features

* **ml-spec:** add HTML computed heading level and offset ([8e99be4](https://github.com/markuplint/markuplint/commit/8e99be460bcfa9754803b6c4c6607dd7fbcf20b3))


# [5.7.0](https://github.com/markuplint/markuplint/compare/v5.6.1...v5.7.0) (2026-11-30)

### Bug Fixes

* **html-spec:** extract the contenteditable row of ARIA in HTML ([912988b](https://github.com/markuplint/markuplint/commit/912988b69afa31cb92b50c823e39d032269d4fa0)), closes [#3896](https://github.com/markuplint/markuplint/issues/3896)
* **html-spec:** give SVG and MathML elements the attributes of any element, not those of HTML ([96af7d8](https://github.com/markuplint/markuplint/commit/96af7d8ad8b67d6d03f7b155542003f31a9bf3eb))
* **ml-spec:** add labelledbyMayReferToUnknownId for a reference that may be to an unknown id ([9d7c005](https://github.com/markuplint/markuplint/commit/9d7c005ef43b8191d49c39874e786dc31be12017)), closes [#4893](https://github.com/markuplint/markuplint/issues/4893)
* **ml-spec:** cache the ARIA and the content model categories per spec ([db401eb](https://github.com/markuplint/markuplint/commit/db401eb3d4959865ac231459278cb85997d0ced2))
* **ml-spec:** give a heading element its rank as aria-level only for its heading role ([8b000db](https://github.com/markuplint/markuplint/commit/8b000db3e5fd5d23268dbe61a6343a6fc94da5fe))
* **ml-spec:** give a role its implicit values, and its superclass's required properties ([7ee886c](https://github.com/markuplint/markuplint/commit/7ee886c63caf909551ce9c4e3a776e98e2e43277)), closes [#4940](https://github.com/markuplint/markuplint/issues/4940)
* **ml-spec:** give the rank of a heading element only to its heading role ([6428261](https://github.com/markuplint/markuplint/commit/6428261b0ae455b0e006a5ebb3445a4895ad0170))
* **ml-spec:** make the schemas accept the source files of html-spec ([3d24aa4](https://github.com/markuplint/markuplint/commit/3d24aa46a29056df9a37b62f62e920b0d4399f9a))
* **ml-spec:** pass through elements the framework renders away in the ancestor walk ([bb610db](https://github.com/markuplint/markuplint/commit/bb610dbf95c8bce6edcdb5466f96ab394db1a414))
* **ml-spec:** propagate the error of getComputedStyle in the accname hidden check ([474a3d1](https://github.com/markuplint/markuplint/commit/474a3d142b4b4be3b9db39f349ccd4cf3ba58e4d))
* **ml-spec:** read an ARIA keyword as browsers do, and only an editing host as focusable ([0c33883](https://github.com/markuplint/markuplint/commit/0c33883e826fd21350b2c6d24546863517c58d58))
* **ml-spec:** read aria-hidden and keywords as browsers read them ([f00cde7](https://github.com/markuplint/markuplint/commit/f00cde789a433fee7d6b8bfbd9e371b84c34fbaa))
* **ml-spec:** read each legend, caption and title that a branch may leave out ([75c7d3b](https://github.com/markuplint/markuplint/commit/75c7d3ba036f88ef42d5ac2915a3108ee7e7d6ff))
* **ml-spec:** read ID reference lists and role tokens as ASCII white space separates them ([c33eac4](https://github.com/markuplint/markuplint/commit/c33eac47d56b8816b06a6491c49c7249db2d79e7))
* **ml-spec:** read implicit values per edition, and keep the condition of a superclass ([ae6f604](https://github.com/markuplint/markuplint/commit/ae6f6043df50ba3b370734f67b9aa66e818f9888))
* **ml-spec:** read the value of an ARIA attribute with ASCII white space and whole numbers ([ee18f23](https://github.com/markuplint/markuplint/commit/ee18f2317ab2575c37e9ea5440da840fcf57691f)), closes [#4867](https://github.com/markuplint/markuplint/issues/4867) [#4879](https://github.com/markuplint/markuplint/issues/4879)
* **ml-spec:** resolve aria-owns and aria-labelledby against what a component renders ([21a22d0](https://github.com/markuplint/markuplint/commit/21a22d00e0246e7760178afc691c020d41149b67)), closes [#4874](https://github.com/markuplint/markuplint/issues/4874)
* **ml-spec:** resolve aria-owns in the accessibility tree ([c05ec92](https://github.com/markuplint/markuplint/commit/c05ec929f1228db9e1544b24d13cd1ff9deefa2d))
* **ml-spec:** take no implicit value for the own state of an input or an option ([1261126](https://github.com/markuplint/markuplint/commit/126112635912a6c0ec7becf0621c5047eaa64c37))
* **ml-spec:** take non-ASCII white space only for text in the accessible name ([64bca3a](https://github.com/markuplint/markuplint/commit/64bca3aed04245ebade7cb75deea3b545199b0d8))
* **ml-spec:** take the document of a part of a page as one that may hold an unknown id ([96449d3](https://github.com/markuplint/markuplint/commit/96449d335c0a15ec085a6bdb0f8e646824caacd7)), closes [#4844](https://github.com/markuplint/markuplint/issues/4844)
* **ml-spec:** treat a landmark that refers to what is not known as named ([c32bf35](https://github.com/markuplint/markuplint/commit/c32bf355f20799f317e2617acad724afd51ef8f1))
* **ml-spec:** treat a tree that may hold an id the markup does not tell as undecidable ([44ae3a8](https://github.com/markuplint/markuplint/commit/44ae3a828ef9f66cebfa1f2265f0e29005948cae))
* **rules:** read no token from a white-space-only aria-labelledby in require-accessible-name ([a4ae6a1](https://github.com/markuplint/markuplint/commit/a4ae6a17f6da4072d19f5ea9db13c1ccd087114a)), closes [#4851](https://github.com/markuplint/markuplint/issues/4851)
* **types:** decode escaped auto in sizes and add a sizes type without auto ([4ffec12](https://github.com/markuplint/markuplint/commit/4ffec124212edf4faa909ddcfad298d820d15647))

### Features

* **html-spec:** write the flags of the specifications, read the others from BCD ([3d60fe2](https://github.com/markuplint/markuplint/commit/3d60fe2987c533b1051c597d1f7db6c44cd9f210))
* **ml-spec:** allow nonStandard on an attribute of the sources ([dd2819a](https://github.com/markuplint/markuplint/commit/dd2819aa2a00e0ae695f81cb42e59595d6b80d19)), closes [#4678](https://github.com/markuplint/markuplint/issues/4678)
* **ml-spec:** describe an obsolete attribute, a conditional deprecation and a same value ([ad8bf3c](https://github.com/markuplint/markuplint/commit/ad8bf3c18bd2f2f1faec18ab6450d2d1907e22ff))
* **ml-spec:** let a directive pattern declare an attribute as a spread ([e5e17f4](https://github.com/markuplint/markuplint/commit/e5e17f499c04944f29db313aca87a547188ce658))
* **ml-spec:** let a directive pattern declare an inner HTML attribute and a winning spread ([1dea4cd](https://github.com/markuplint/markuplint/commit/1dea4cd44759493c429d273c7309ad7bb2061090))
* **ml-spec:** list customelementregistry in the global attributes of HTML ([ddbf8fe](https://github.com/markuplint/markuplint/commit/ddbf8fe825e3d8c65750cdd3a4993261afc9994d))
* **ml-spec:** read an ARIA value with one validator ([82fc9ed](https://github.com/markuplint/markuplint/commit/82fc9ed3c16951351c4b73c1a667b4adfcc6814f)), closes [#4908](https://github.com/markuplint/markuplint/issues/4908)
* **ml-spec:** resolve the required state of ARIA properties in one place ([b0e6a25](https://github.com/markuplint/markuplint/commit/b0e6a2566cb5ee5ba5100ba52fde42feb5b02485)), closes [#4946](https://github.com/markuplint/markuplint/issues/4946)

### Performance Improvements

* **html-spec:** stop shipping the descriptions copied from MDN and the W3C ([a08a10c](https://github.com/markuplint/markuplint/commit/a08a10ce36d8052b6eada034233293de251f9b27))


## [5.6.1](https://github.com/markuplint/markuplint/compare/v5.6.0...v5.6.1) (2026-11-13)

### Bug Fixes

* **ml-spec:** let a directive pattern declare the key of its repeat ([df95b4c](https://github.com/markuplint/markuplint/commit/df95b4cd56753fa4c665991f6bc091e4c0620225))


# [5.6.0](https://github.com/markuplint/markuplint/compare/v5.5.0...v5.6.0) (2026-11-12)

### Bug Fixes

* do not report an area element that has no parent node in the file ([916a166](https://github.com/markuplint/markuplint/commit/916a166916e4efd5292402abcd293927605ff799)), closes [#4528](https://github.com/markuplint/markuplint/issues/4528)
* **ml-spec:** follow a light child to the slot that takes it ([5269f1f](https://github.com/markuplint/markuplint/commit/5269f1f3892df6e383a9f08de6ccb07f71b5cfb9))


# [5.5.0](https://github.com/markuplint/markuplint/compare/v5.4.0...v5.5.0) (2026-11-10)

### Bug Fixes

* **html-spec:** allow script-supporting elements in table sections, colgroup and dl ([197176a](https://github.com/markuplint/markuplint/commit/197176a7aae805e2949f9b96c6a27f39d478d261)), closes [#3591](https://github.com/markuplint/markuplint/issues/3591) [#4492](https://github.com/markuplint/markuplint/issues/4492)
* **ml-spec:** skip aria-label on a slot element and cite the current accname and ARIA text ([57fe6a6](https://github.com/markuplint/markuplint/commit/57fe6a6f9ac2cdc7afda7595b67c4c9392a1c073))
* **ml-spec:** stop the ancestor walks at the boundary of template content ([37d66d9](https://github.com/markuplint/markuplint/commit/37d66d99ac4b6b85f12df6a0cd32aa39cf27d901))
* report a main element that is not hierarchically correct ([b44c936](https://github.com/markuplint/markuplint/commit/b44c936cf2e40c8142f88fe6b503af6f437cd341))

### Features

* **ml-spec:** add getSelectDisplaySize ([9788707](https://github.com/markuplint/markuplint/commit/9788707dbefa096d15be09e6baf0657e940400eb))
* **ml-spec:** add movedToHead to the spec for elements a framework places in the head ([c78991c](https://github.com/markuplint/markuplint/commit/c78991c612ed038f6e597a3cc3c06e80d31c47f6))
* **ml-spec:** declare where a template keeps its children, and resolve aria-labelledby per token ([5534b91](https://github.com/markuplint/markuplint/commit/5534b9149db8f7297e50bb4afadab0749c46ff33)), closes [#104](https://github.com/markuplint/markuplint/issues/104)
* **ml-spec:** merge how a framework renders a literal, and skip attributes not output ([1f6b61c](https://github.com/markuplint/markuplint/commit/1f6b61cb5137f4409bd10522c44cd5bff7c6f688))


# [5.4.0](https://github.com/markuplint/markuplint/compare/v5.3.0...v5.4.0) (2026-10-29)

### Bug Fixes

* **ml-spec:** keep roles that are not permitted and align the accessible name with AccName ([6c38c60](https://github.com/markuplint/markuplint/commit/6c38c60971690edec8b6453e50c76146eb10deb2)), closes [#4408](https://github.com/markuplint/markuplint/issues/4408)


# [5.3.0](https://github.com/markuplint/markuplint/compare/v5.2.0...v5.3.0) (2026-10-21)

### Bug Fixes

* make published packages loadable from require() and put types first ([723106f](https://github.com/markuplint/markuplint/commit/723106f51aac4e60dc02db2c1a894617368b0253)), closes [#4198](https://github.com/markuplint/markuplint/issues/4198)
* **ml-spec:** ask the element whether a name is the attribute, and keep the spelling of a directive ([e414513](https://github.com/markuplint/markuplint/commit/e414513598bf068c323dc335b4177c63941d5775))
* **ml-spec:** keep the results of getSpecByTagName for each list of specs ([3322329](https://github.com/markuplint/markuplint/commit/33223295d7990561a8686a80029706c096e65666))

### Reverts

* **ml-spec:** leave is-exposed as it was on dev ([ce4c5c8](https://github.com/markuplint/markuplint/commit/ce4c5c833ca542bcfef8460d1a8228c2a3144f87))


# [5.2.0](https://github.com/markuplint/markuplint/compare/v5.1.1...v5.2.0) (2026-10-13)

### Bug Fixes

- use caret ranges for third-party dependencies of published packages ([5fb5d2e](https://github.com/markuplint/markuplint/commit/5fb5d2ee81eaeea45fe7256a40dd41c95ff0d672))

## [5.1.1](https://github.com/markuplint/markuplint/compare/v5.1.0...v5.1.1) (2026-10-09)

**Note:** Version bump only for package @markuplint/ml-spec

# [5.1.0](https://github.com/markuplint/markuplint/compare/v5.0.1...v5.1.0) (2026-10-08)

### Bug Fixes

- **ml-spec:** read option, SVG title and control text through the accname resolver ([4c66d1f](https://github.com/markuplint/markuplint/commit/4c66d1fb960e746dc9f3c6cec0c8b3c9284a657e))
- **ml-spec:** read the SVG title and select options through the accname resolver ([0a7c162](https://github.com/markuplint/markuplint/commit/0a7c162a83a553d7872388184ea0020735def6fb)), closes [#4067](https://github.com/markuplint/markuplint/issues/4067)

### Features

- **ml-spec:** let the accname resolver supply the child nodes to traverse ([caa8263](https://github.com/markuplint/markuplint/commit/caa82633dcecb604b32e8e9438b1096c116f059c)), closes [#4056](https://github.com/markuplint/markuplint/issues/4056)

## [5.0.1](https://github.com/markuplint/markuplint/compare/v5.0.0...v5.0.1) (2026-09-22)

**Note:** Version bump only for package @markuplint/ml-spec

# [5.0.0](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.7...v5.0.0) (2026-09-11)

**Note:** Version bump only for package @markuplint/ml-spec

# [5.0.0-rc.7](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.6...v5.0.0-rc.7) (2026-08-31)

**Note:** Version bump only for package @markuplint/ml-spec

# [5.0.0-rc.6](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.5...v5.0.0-rc.6) (2026-08-30)

**Note:** Version bump only for package @markuplint/ml-spec

# [5.0.0-rc.5](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.4...v5.0.0-rc.5) (2026-08-28)

### Bug Fixes

- **html-spec:** div in dl allows exactly one dt+dd group per HTML LS ([6f344bb](https://github.com/markuplint/markuplint/commit/6f344bbc72bc82dbe2d1ebf05600a5fce9838de1))

### Features

- **ml-spec:** add requiredCondition field to ARIARoleOwnedProperties ([6867215](https://github.com/markuplint/markuplint/commit/686721537b3d9b141dac12666a2796635d320151)), closes [#3682](https://github.com/markuplint/markuplint/issues/3682)

# [5.0.0-rc.4](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.3...v5.0.0-rc.4) (2026-04-19)

**Note:** Version bump only for package @markuplint/ml-spec

# [5.0.0-rc.3](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.2...v5.0.0-rc.3) (2026-04-19)

**Note:** Version bump only for package @markuplint/ml-spec

# [5.0.0-rc.2](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.1...v5.0.0-rc.2) (2026-04-15)

### Bug Fixes

- **ml-spec:** apply optimizePermittedRoles to condition-specific overrides ([f6ad782](https://github.com/markuplint/markuplint/commit/f6ad7823c298011fb690cd3360392bc2893c05f2)), closes [#3724](https://github.com/markuplint/markuplint/issues/3724)
- **ml-spec:** back-port content-model fields to schema source ([835d4d8](https://github.com/markuplint/markuplint/commit/835d4d8e4aa6bc2329b087194748159a8c1f86f6))
- **ml-spec:** treat permittedRoles:false as forbidding all explicit roles ([098cc41](https://github.com/markuplint/markuplint/commit/098cc4167297599e7721bf88119af7d8f3c2df08)), closes [#3641](https://github.com/markuplint/markuplint/issues/3641)

### Features

- **html-spec:** add conditional value types for input element ([#3598](https://github.com/markuplint/markuplint/issues/3598)) ([290be1c](https://github.com/markuplint/markuplint/commit/290be1cde53165f1f6165731bf2ec184b0c46b54))
- **ml-spec:** add #nonEmptyText to Category type ([d60be3f](https://github.com/markuplint/markuplint/commit/d60be3f43bff6cc5d9c1cfa9dcdbe5d69f8697b8))
- **ml-spec:** add ConditionalAttributeType to Attribute.type union ([#3685](https://github.com/markuplint/markuplint/issues/3685)) ([a619a07](https://github.com/markuplint/markuplint/commit/a619a071d93566dd8aa7ab8dee2ed751c2e8756c)), closes [#3598](https://github.com/markuplint/markuplint/issues/3598) [#3189](https://github.com/markuplint/markuplint/issues/3189)
- **ml-spec:** add forbiddenAncestors field to ContentModel type ([5b32af5](https://github.com/markuplint/markuplint/commit/5b32af5ee7041843b63ca1542cb811d3192e8527))
- **ml-spec:** add uniqueAttrs field to ContentModel type ([d9e6f16](https://github.com/markuplint/markuplint/commit/d9e6f169888e92c9e8c85de884775cf026c2d1bf))

# [5.0.0-rc.1](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.0...v5.0.0-rc.1) (2026-03-27)

**Note:** Version bump only for package @markuplint/ml-spec

# [5.0.0-rc.0](https://github.com/markuplint/markuplint/compare/v5.0.0-alpha.3...v5.0.0-rc.0) (2026-03-12)

**Note:** Version bump only for package @markuplint/ml-spec

# [5.0.0-alpha.3](https://github.com/markuplint/markuplint/compare/v5.0.0-alpha.2...v5.0.0-alpha.3) (2026-02-26)

**Note:** Version bump only for package @markuplint/ml-spec

# [5.0.0-alpha.2](https://github.com/markuplint/markuplint/compare/v5.0.0-alpha.1...v5.0.0-alpha.2) (2026-02-23)

### Features

- **ml-spec:** add MathML content model categories and namespace support ([80f0945](https://github.com/markuplint/markuplint/commit/80f0945595aed48c9766423e83e8cd2b1c454a54))

# [5.0.0-alpha.1](https://github.com/markuplint/markuplint/compare/v5.0.0-alpha.0...v5.0.0-alpha.1) (2026-02-22)

### Bug Fixes

- **ml-spec:** add transparent traversal fallback in collectLabelText ([d6096c1](https://github.com/markuplint/markuplint/commit/d6096c1ceba190e7799974d0c682695946f852ed))

- feat(ml-spec)!: update default ARIA version to 1.3 ([c3b56e2](https://github.com/markuplint/markuplint/commit/c3b56e2bf06a667a00aa621f2f51a082a90d4e2f))

### BREAKING CHANGES

- The default ARIA specification version used when none
  is explicitly configured changes from 1.2 to 1.3. This may produce
  different lint results for rules that depend on ARIA version.

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>

# [5.0.0-alpha.0](https://github.com/markuplint/markuplint/compare/v4.14.1...v5.0.0-alpha.0) (2026-02-20)

### Bug Fixes

- **ml-spec:** add explicit return type to getContentModel to fix d.ts output ([52724e5](https://github.com/markuplint/markuplint/commit/52724e5f40813b7637862bfe5c7d40f3908113b3))
- **ml-spec:** fix broken getContentModel cache using WeakMap ([4074caa](https://github.com/markuplint/markuplint/commit/4074caa002fed6fd5a8b63da88ea356b544d1f57)), closes [#1022](https://github.com/markuplint/markuplint/issues/1022)
- **ml-spec:** gate context role transparency to ARIA 1.3 only ([0535787](https://github.com/markuplint/markuplint/commit/053578760013f308e6135fb4c482e90e0d983643))
- resolve additional eslint-plugin-unicorn v63 errors ([e58a72c](https://github.com/markuplint/markuplint/commit/e58a72c17c97bbec522f9513b99777fac6904d64))

### Features

- **ml-spec,rules:** adopt ARIA 1.3 property names with 1.2 compat ([4f7e54d](https://github.com/markuplint/markuplint/commit/4f7e54d21593495d36e48fbe8ad27f8be85ab5ef))
- **ml-spec:** add ARIA 1.3 generic role transparency and image/img synonym ([58172f0](https://github.com/markuplint/markuplint/commit/58172f0ed3925bc3d68f5573ff0ba9b158db588b)), closes [#1265](https://github.com/markuplint/markuplint/issues/1265) [#2364](https://github.com/markuplint/markuplint/issues/2364)
- **ml-spec:** add context role validation with caching and transparency ([7a27e0d](https://github.com/markuplint/markuplint/commit/7a27e0d729256919c926b03a11daeeebfd513e4b))
- **ml-spec:** add declarative directivePatterns for parser-less framework support ([ceb9aa6](https://github.com/markuplint/markuplint/commit/ceb9aa67048e3a058b40a9e4d91eb903c8ff1861))
- **ml-spec:** add dpubRoles to ARIASpec type and algorithms ([f88fe77](https://github.com/markuplint/markuplint/commit/f88fe778594e032e003c09396e53e9f64d4772c8)), closes [#1490](https://github.com/markuplint/markuplint/issues/1490)
- **ml-spec:** add useIDLAttributeNames to ExtendedSpec type and merge logic ([ad4f563](https://github.com/markuplint/markuplint/commit/ad4f563a417e3a706f04882252aed2e89fb109c3))

## [4.10.2](https://github.com/markuplint/markuplint/compare/@markuplint/ml-spec@4.10.1...@markuplint/ml-spec@4.10.2) (2026-02-10)

**Note:** Version bump only for package @markuplint/ml-spec

## [4.10.1](https://github.com/markuplint/markuplint/compare/@markuplint/ml-spec@4.10.0...@markuplint/ml-spec@4.10.1) (2025-11-05)

**Note:** Version bump only for package @markuplint/ml-spec

# [4.10.0](https://github.com/markuplint/markuplint/compare/@markuplint/ml-spec@4.9.7...@markuplint/ml-spec@4.10.0) (2025-08-24)

### Features

- **types:** add link type definitions for specific HTML elements ([7199a8e](https://github.com/markuplint/markuplint/commit/7199a8eb4eaf334855ba78064c4340e040d8614c))

## [4.9.7](https://github.com/markuplint/markuplint/compare/@markuplint/ml-spec@4.9.6...@markuplint/ml-spec@4.9.7) (2025-08-13)

### Bug Fixes

- ensure that each `clean` command correctly removes build files ([110b78e](https://github.com/markuplint/markuplint/commit/110b78e85379d29a84ca68325127344a87a570b6))

## [4.9.6](https://github.com/markuplint/markuplint/compare/@markuplint/ml-spec@4.9.5...@markuplint/ml-spec@4.9.6) (2025-04-13)

**Note:** Version bump only for package @markuplint/ml-spec

## [4.9.5](https://github.com/markuplint/markuplint/compare/@markuplint/ml-spec@4.9.4...@markuplint/ml-spec@4.9.5) (2025-03-09)

**Note:** Version bump only for package @markuplint/ml-spec

## [4.9.4](https://github.com/markuplint/markuplint/compare/@markuplint/ml-spec@4.9.3...@markuplint/ml-spec@4.9.4) (2025-02-27)

**Note:** Version bump only for package @markuplint/ml-spec

## [4.9.3](https://github.com/markuplint/markuplint/compare/@markuplint/ml-spec@4.9.2...@markuplint/ml-spec@4.9.3) (2025-02-11)

**Note:** Version bump only for package @markuplint/ml-spec

## [4.9.2](https://github.com/markuplint/markuplint/compare/@markuplint/ml-spec@4.9.1...@markuplint/ml-spec@4.9.2) (2025-02-04)

**Note:** Version bump only for package @markuplint/ml-spec

## [4.9.1](https://github.com/markuplint/markuplint/compare/@markuplint/ml-spec@4.9.0...@markuplint/ml-spec@4.9.1) (2024-12-04)

**Note:** Version bump only for package @markuplint/ml-spec

# [4.9.0](https://github.com/markuplint/markuplint/compare/@markuplint/ml-spec@4.8.2...@markuplint/ml-spec@4.9.0) (2024-11-17)

### Features

- **html-spec:** add `command` and `commandfor` attributes with the `command` event ([19142ab](https://github.com/markuplint/markuplint/commit/19142abe2dbefdf9b333ea43001f7492793cf93e))
- **types:** add `ValidCustomCommand` type for Invoker Command API ([4015eb4](https://github.com/markuplint/markuplint/commit/4015eb404c8a538ea966af114f0676777b7c1eb6))
- **types:** update CSS types ([54864fe](https://github.com/markuplint/markuplint/commit/54864fef43e753e9549f391de19fdf8f3f1d0c86))

## [4.8.2](https://github.com/markuplint/markuplint/compare/@markuplint/ml-spec@4.8.1...@markuplint/ml-spec@4.8.2) (2024-10-31)

**Note:** Version bump only for package @markuplint/ml-spec

## [4.8.1](https://github.com/markuplint/markuplint/compare/@markuplint/ml-spec@4.8.0...@markuplint/ml-spec@4.8.1) (2024-10-28)

**Note:** Version bump only for package @markuplint/ml-spec

# [4.8.0](https://github.com/markuplint/markuplint/compare/@markuplint/ml-spec@4.7.2...@markuplint/ml-spec@4.8.0) (2024-10-27)

### Features

- **html-spec:** add the `autocorrect` global attribute ([8035fbd](https://github.com/markuplint/markuplint/commit/8035fbd183c3eb1ab722eb7093a8e5916cf4ba25))

## [4.7.2](https://github.com/markuplint/markuplint/compare/@markuplint/ml-spec@4.7.1...@markuplint/ml-spec@4.7.2) (2024-10-15)

**Note:** Version bump only for package @markuplint/ml-spec

## [4.7.1](https://github.com/markuplint/markuplint/compare/@markuplint/ml-spec@4.7.0...@markuplint/ml-spec@4.7.1) (2024-10-14)

**Note:** Version bump only for package @markuplint/ml-spec

# [4.7.0](https://github.com/markuplint/markuplint/compare/@markuplint/ml-spec@4.6.4...@markuplint/ml-spec@4.7.0) (2024-09-23)

### Features

- **types:** update types according to CSSTree ([c4d97f9](https://github.com/markuplint/markuplint/commit/c4d97f9571dd2b93462e9dd51c01ecf4f95caf08))

## [4.6.4](https://github.com/markuplint/markuplint/compare/@markuplint/ml-spec@4.6.3...@markuplint/ml-spec@4.6.4) (2024-09-02)

**Note:** Version bump only for package @markuplint/ml-spec

## [4.6.3](https://github.com/markuplint/markuplint/compare/@markuplint/ml-spec@4.6.2...@markuplint/ml-spec@4.6.3) (2024-06-25)

**Note:** Version bump only for package @markuplint/ml-spec

## [4.6.2](https://github.com/markuplint/markuplint/compare/@markuplint/ml-spec@4.6.1...@markuplint/ml-spec@4.6.2) (2024-06-09)

### Bug Fixes

- fix to export type files ([eff4bbf](https://github.com/markuplint/markuplint/commit/eff4bbfd127574809dc5e15d7cafe87699758ee0))

## [4.6.1](https://github.com/markuplint/markuplint/compare/@markuplint/ml-spec@4.6.0...@markuplint/ml-spec@4.6.1) (2024-05-28)

**Note:** Version bump only for package @markuplint/ml-spec

# [4.6.0](https://github.com/markuplint/markuplint/compare/@markuplint/ml-spec@4.5.1...@markuplint/ml-spec@4.6.0) (2024-05-12)

### Features

- **types:** add `directive` type to schemas ([fc0cc0d](https://github.com/markuplint/markuplint/commit/fc0cc0d5b59c4a24abe8dc78a5bd8ab6cc346f9f))
- **types:** add `JSON` to types ([6dc6e06](https://github.com/markuplint/markuplint/commit/6dc6e0623f596fcf03961167a5acadfd4f627832))

## [4.5.1](https://github.com/markuplint/markuplint/compare/@markuplint/ml-spec@4.5.1-alpha.0...@markuplint/ml-spec@4.5.1) (2024-05-04)

**Note:** Version bump only for package @markuplint/ml-spec

## [4.5.1-alpha.0](https://github.com/markuplint/markuplint/compare/@markuplint/ml-spec@4.5.0...@markuplint/ml-spec@4.5.1-alpha.0) (2024-05-04)

**Note:** Version bump only for package @markuplint/ml-spec
