# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

# [5.12.0](https://github.com/markuplint/markuplint/compare/v5.11.0...v5.12.0) (2027-01-01)

### Bug Fixes

* allow aria-disabled on an a element without href ([3ae260b](https://github.com/markuplint/markuplint/commit/3ae260bebb3d93155039146592fda256a49c8c99)), closes [#5705](https://github.com/markuplint/markuplint/issues/5705)
* decide an allowed-in-body link by what is written ([4d7d2ae](https://github.com/markuplint/markuplint/commit/4d7d2ae19a6ba31232ac3e8b3d1601465e5cd2c2))
* **html-spec:** allow blocking on a link rel=expect ([b2670c0](https://github.com/markuplint/markuplint/commit/b2670c005b302d464200bff3b420fa1e43f4892f)), closes [#5704](https://github.com/markuplint/markuplint/issues/5704)
* **html-spec:** allow HTML, SVG and Content MathML in MathML ([20c3eac](https://github.com/markuplint/markuplint/commit/20c3eacab3c400d31b9a4452644f3a02ebdb2b5d)), closes [#5706](https://github.com/markuplint/markuplint/issues/5706)
* **html-spec:** ask mmultiscripts for its base, and take the link by its parent ([7139767](https://github.com/markuplint/markuplint/commit/7139767857d7f74a61f336b87e85507bbded2db3))
* **html-spec:** keep HTML out of an annotation-xml of another encoding ([b500490](https://github.com/markuplint/markuplint/commit/b500490268791618bfa97c65ec82046c136611db))
* **rules:** check an element of html by the tag rule of permitted-contents too ([5ad797b](https://github.com/markuplint/markuplint/commit/5ad797b763515511560407e3a8cf258a0740c5a0)), closes [#5574](https://github.com/markuplint/markuplint/issues/5574)
* **rules:** check an element that has its name from a string ([a9f2c7b](https://github.com/markuplint/markuplint/commit/a9f2c7b24bbf6df8776c808553101b2e8c23c934))
* **rules:** check aria-* on role="none" and on img as the specifications say ([f2e67c6](https://github.com/markuplint/markuplint/commit/f2e67c6ee8e39456d4562e9b0524fdd8d6189186))
* **rules:** compare aria-* only with a native value that the markup tells ([a6a407b](https://github.com/markuplint/markuplint/commit/a6a407b16a3523550a555f56febe3835d05de704))
* **rules:** compare the elements that are rendered together, in components and conditions ([d33148c](https://github.com/markuplint/markuplint/commit/d33148c1155af9c28f0c2c4f8d646c7abe690961))
* **rules:** count the label attribute of an option as a name source ([68af182](https://github.com/markuplint/markuplint/commit/68af182a7d69836aa33ed2c42596ea457912624f))
* **rules:** declare the package that the types import ([1835e1d](https://github.com/markuplint/markuplint/commit/1835e1da31e8f666f63ebcf5ae4864397c897047)), closes [#5436](https://github.com/markuplint/markuplint/issues/5436)
* **rules:** do not count an attribute of what the output does not have in a content model ([9892f48](https://github.com/markuplint/markuplint/commit/9892f4808a0c3656aaca65292df02f3d8c26de6d))
* **rules:** do not count what another part of an expression renders ([1415a11](https://github.com/markuplint/markuplint/commit/1415a119cbf9c09d69675d5931150e0fa452b098))
* **rules:** do not judge the raw text of a component that has an unknown expression ([60d844f](https://github.com/markuplint/markuplint/commit/60d844ff87bc9fd8d74c429112cf90fd52cca4f6))
* **rules:** do not report a self-closed element as open at the end of the file ([e335324](https://github.com/markuplint/markuplint/commit/e335324a7da3721a6e13fee9ab339179526ad8d1))
* **rules:** do not report a state that the element gives itself ([275821a](https://github.com/markuplint/markuplint/commit/275821af5e1c337fe2d89f4655f1073fd132dc6e)), closes [#5703](https://github.com/markuplint/markuplint/issues/5703)
* **rules:** do not report an option or an rp that may be empty ([a0d0f12](https://github.com/markuplint/markuplint/commit/a0d0f12faf983e3cfc4a6628ba2b826b98807769)), closes [#5489](https://github.com/markuplint/markuplint/issues/5489)
* **rules:** do not report the characters of a divided or unclosed CDATA section ([0c87cd8](https://github.com/markuplint/markuplint/commit/0c87cd86527591abf5f5d2919c39a6e3356f8aac))
* **rules:** do not run out of the stack on transparent elements that are nested deeply ([3ff158b](https://github.com/markuplint/markuplint/commit/3ff158ba709ea83164e6518247b55c24fb064321))
* **rules:** do not write a child of `head` twice with `--fix` ([9c4c7c2](https://github.com/markuplint/markuplint/commit/9c4c7c268f96a6e0b82146eb8d0dbea90cc533c4))
* **rules:** follow the tree of the html parser ([2cc48d4](https://github.com/markuplint/markuplint/commit/2cc48d46822abd428110efa4712d162065a9b211))
* **rules:** judge a condition by its renders, and an element of a name that is not known as one ([c2179ec](https://github.com/markuplint/markuplint/commit/c2179eccba19a0ef272f18480288aab3a8c78cc7))
* **rules:** judge an empty column in the renders that have the cell over it ([b83065b](https://github.com/markuplint/markuplint/commit/b83065b3350c3234aac4e79b6b8c6e9202d39fdd))
* **rules:** judge each branch of a template language alone, and keep its code in a fix ([7080402](https://github.com/markuplint/markuplint/commit/70804026d3fceff50d8a4d1538aa3bb10f9e6c0b))
* **rules:** judge nothing by a value that is known only at run time ([5ab5cf3](https://github.com/markuplint/markuplint/commit/5ab5cf3f8ad3514761f89843cf25766033e68151))
* **rules:** judge the contents of a component by what the component renders ([e954e2b](https://github.com/markuplint/markuplint/commit/e954e2b445c4f25e879f905c0bf322324dcfa0e4))
* **rules:** judge the element that a pretender or an `as` attribute names ([2c83c50](https://github.com/markuplint/markuplint/commit/2c83c5049f5f7fcab531e1fbd472596f18f1a896)), closes [#5252](https://github.com/markuplint/markuplint/issues/5252) [#5325](https://github.com/markuplint/markuplint/issues/5325)
* **rules:** judge the tokens beside an expression, and not the expression ([ce158f0](https://github.com/markuplint/markuplint/commit/ce158f0b6e3ebeda48f8a3f1c4244ad141fe1e6f))
* **rules:** let an option name a directive as it is written ([02f1f30](https://github.com/markuplint/markuplint/commit/02f1f3083139d2fda3ebb683cf04d98d5e10508c))
* **rules:** name a control by the labels that HTML gives it ([419bf8b](https://github.com/markuplint/markuplint/commit/419bf8b92a0d182f5108056313a1a8c5e482d81d))
* **rules:** read :model(nonEmptyText) in permitted-contents as #nonEmptyText ([a9eff59](https://github.com/markuplint/markuplint/commit/a9eff59716a0fd6109f3de5ae08bee44d470f88b))
* **rules:** read a condition in the contents of a component as the component is written ([4740a8c](https://github.com/markuplint/markuplint/commit/4740a8c2281f4ee49bdda4bfb06b353ee6123967))
* **rules:** read no name from unrendered content, and a transparent entry in a choice ([0d6c2d3](https://github.com/markuplint/markuplint/commit/0d6c2d3dcf74052d45cd5d1e1537c59f4be272c0)), closes [#5537](https://github.com/markuplint/markuplint/issues/5537) [#5539](https://github.com/markuplint/markuplint/issues/5539)
* **rules:** read the end tags after a tag in a condition as the parser does ([7591547](https://github.com/markuplint/markuplint/commit/7591547f172dc5f86777c1e0968984a553198b12))
* **rules:** read the model of a tag rule for the output, for a component as well ([1bdbc6a](https://github.com/markuplint/markuplint/commit/1bdbc6ab81bed7fdc809dfd75190ccd8f2de163d))
* **rules:** read the rows and the cells of a table that are rendered together ([cd0eb46](https://github.com/markuplint/markuplint/commit/cd0eb469be889b38f928ade1d1037e92c1250111))
* **rules:** read the rows of a table below each render of a cell that spans them ([cbc2924](https://github.com/markuplint/markuplint/commit/cbc29249ea27a5c425ff9a96dfb02cc70711b211))
* **rules:** read the tags and the characters of a component as they are written ([b7ccd22](https://github.com/markuplint/markuplint/commit/b7ccd22388670d6399eabf60f72f6c58da23f3e5))
* **rules:** read what is rendered in another place ([df79e23](https://github.com/markuplint/markuplint/commit/df79e23e81122cc21f4c1849a81e54187870f94c))
* **rules:** report a figure and an option that no content can name ([cb203eb](https://github.com/markuplint/markuplint/commit/cb203eb73c481797eb6489aeedf8db1d2eea65a9))
* **rules:** report a mixed aria-checked only where the role takes mixed ([c0358b5](https://github.com/markuplint/markuplint/commit/c0358b5164e0f7a1f4be7df1bbc6d3a0d5e37049))
* **rules:** report a nameless element that has an attribute whose value is code ([3475b56](https://github.com/markuplint/markuplint/commit/3475b56cb8c1c8725e4efc1104c2524085b5c180)), closes [#5656](https://github.com/markuplint/markuplint/issues/5656)
* **rules:** report a text in a `ruby` that no branch of a condition has an `rt` after ([a79d1a3](https://github.com/markuplint/markuplint/commit/a79d1a36960c7145cd81d8776fc8def6e091872b))
* **rules:** report by the setting of what is reported, and by what is rendered ([d3bc0ff](https://github.com/markuplint/markuplint/commit/d3bc0ff3ca9f3d42c570bd0002e8041e9787a84a))
* **rules:** report the source of a value as `raw` in two rules ([838e139](https://github.com/markuplint/markuplint/commit/838e139091dc512bda1709d58e4425cb769869ae))
* **rules:** report what a transparent element disallows once, in linear time ([94b9a6c](https://github.com/markuplint/markuplint/commit/94b9a6cc2c66a0740f0cddc434eebe23b1fd1da8)), closes [#5482](https://github.com/markuplint/markuplint/issues/5482) [#5435](https://github.com/markuplint/markuplint/issues/5435)
* **rules:** report what an element excludes at any depth in a template of v-if ([5f131ab](https://github.com/markuplint/markuplint/commit/5f131ab0ebf1d055202f64a80f3716fe9e145d55))
* **rules:** report what the markup tells beside code, and nothing that it does not tell ([9ace5c9](https://github.com/markuplint/markuplint/commit/9ace5c919a482b483f06b61564439706e8069ac5)), closes [#5433](https://github.com/markuplint/markuplint/issues/5433) [#5437](https://github.com/markuplint/markuplint/issues/5437) [#5438](https://github.com/markuplint/markuplint/issues/5438) [#5444](https://github.com/markuplint/markuplint/issues/5444) [#5445](https://github.com/markuplint/markuplint/issues/5445) [#5490](https://github.com/markuplint/markuplint/issues/5490)
* **rules:** stop `require-datetime` from throwing, and suggest the whole of the text ([185d297](https://github.com/markuplint/markuplint/commit/185d29707b134575ff6a924735b8abdd3d2e1fe4)), closes [#5391](https://github.com/markuplint/markuplint/issues/5391)
* **rules:** take an ignored tag for nothing in `require-adjacent-popover` ([0542d7e](https://github.com/markuplint/markuplint/commit/0542d7ecaad570c61e746af29b0708ae29e897a9))
* **rules:** take no hidden text as the source of a name ([bb421c2](https://github.com/markuplint/markuplint/commit/bb421c2ccb9b02d728be19a82658e7dfa533f04a))
* **rules:** take the figcaption that names an image into account ([0044abc](https://github.com/markuplint/markuplint/commit/0044abcb926f93a89669f7106a63a6df2c5c658e))
* **rules:** tell where the output of a block in a table is put ([dc2e91e](https://github.com/markuplint/markuplint/commit/dc2e91ec7cadf5ec1b3f56f0c4c263e67cfe0bb8))
* **vue-spec:** accept indeterminate on a checkbox ([e68cef3](https://github.com/markuplint/markuplint/commit/e68cef33877d43765b5d48a2fb5d158197fabbf2)), closes [#5714](https://github.com/markuplint/markuplint/issues/5714)

### Features

* **rules:** add `no-stray-start-tag-or-doctype`, and judge what is rendered alone ([6bf7c74](https://github.com/markuplint/markuplint/commit/6bf7c7466b6fbee9dcf4908c5a90b22f4ac0c8e0))

### Performance Improvements

* **rules:** cache transparent parent errors and matches per document ([bd480cf](https://github.com/markuplint/markuplint/commit/bd480cf83edebfaf6643990d80e319b339817200))
* **rules:** keep the tracked nodes with the cached errors of a parent ([c70d744](https://github.com/markuplint/markuplint/commit/c70d744dc04661cde18067c75d7bde77fe44a6c5)), closes [#5465](https://github.com/markuplint/markuplint/issues/5465)
* **rules:** read the children of each branch once ([806d644](https://github.com/markuplint/markuplint/commit/806d6445eda5973ec3f4435630348cbbac5a0e97))


# [5.11.0](https://github.com/markuplint/markuplint/compare/v5.10.0...v5.11.0) (2026-12-19)

### Bug Fixes

* **rules:** accept `*` in the attribute name of an `ignoreFeatures` key again ([aa55370](https://github.com/markuplint/markuplint/commit/aa55370e8d3f0050559b9fb5aa64eea686fbd5db))
* **rules:** ask for imagesizes beside a width-descriptor imagesrcset only ([0a1f756](https://github.com/markuplint/markuplint/commit/0a1f756652fae0c83351d6ecacead74d2f8b8cd9)), closes [#5280](https://github.com/markuplint/markuplint/issues/5280)
* **rules:** count the legend of a toolbar as an accessible name source ([c145107](https://github.com/markuplint/markuplint/commit/c145107a6412288aaa4b0e33e5d82a128397164b)), closes [#5163](https://github.com/markuplint/markuplint/issues/5163)
* **rules:** judge a reference to a host by the element its reference target names ([26dc9a6](https://github.com/markuplint/markuplint/commit/26dc9a61f07abb4c33e4a57eb29741d5531c7590)), closes [whatwg/html#10995](https://github.com/whatwg/html/issues/10995) [#5172](https://github.com/markuplint/markuplint/issues/5172)
* **rules:** keep the checks that hold where the labeled control is not known ([3d8fa94](https://github.com/markuplint/markuplint/commit/3d8fa947463bb65a32fb3314afd991708cff9867)), closes [#5172](https://github.com/markuplint/markuplint/issues/5172)
* **rules:** read only the first legend in no-redundant-accessible-name ([4a1cc13](https://github.com/markuplint/markuplint/commit/4a1cc1312dbd73ffc8f1b5f489a6083a45893573)), closes [#5168](https://github.com/markuplint/markuplint/issues/5168)
* **rules:** read the condition and the openness of the values in no-default-value ([3361fe5](https://github.com/markuplint/markuplint/commit/3361fe59c782f866ede283d2687a11d7882ec420)), closes [#5309](https://github.com/markuplint/markuplint/issues/5309) [#5308](https://github.com/markuplint/markuplint/issues/5308)
* **rules:** test aria-expanded beside a command with no popover mapping ([37e6c1e](https://github.com/markuplint/markuplint/commit/37e6c1e1bb9015d54f40b5ed437cd0d4ced38552))

### Features

* **rules:** match families of attribute names (`msg-*`) in the attribute lookup and ignoreFeatures ([172f3fa](https://github.com/markuplint/markuplint/commit/172f3fab5acf177ddb90de9b4846f2aed309e242)), closes [#5161](https://github.com/markuplint/markuplint/issues/5161)
* **rules:** read DOM Localization, and only the requiredEither alternatives that apply ([bef44ee](https://github.com/markuplint/markuplint/commit/bef44ee5e8ed50976e49c4a78e69a00c24b0053e))
* **rules:** report experimental keywords in no-experimental-features ([3899c0a](https://github.com/markuplint/markuplint/commit/3899c0a2d4e5e08e29e106d0ba5fbb396480841c)), closes [#5161](https://github.com/markuplint/markuplint/issues/5161) [#5162](https://github.com/markuplint/markuplint/issues/5162)
* **rules:** report the keyword of an enumerated attribute's missing value default ([1c5476e](https://github.com/markuplint/markuplint/commit/1c5476e0552c71ef8b494b2a2bef71165cddd8f5)), closes [#5285](https://github.com/markuplint/markuplint/issues/5285)


# [5.10.0](https://github.com/markuplint/markuplint/compare/v5.9.0...v5.10.0) (2026-12-17)

### Bug Fixes

* **html-spec:** flag the svg discard element as obsolete ([162040d](https://github.com/markuplint/markuplint/commit/162040d7333ceaf38d14a3fe062e658b46d25479)), closes [#5184](https://github.com/markuplint/markuplint/issues/5184)
* **html-spec:** name the animate element of the content model of stop with the namespace separator ([7a94267](https://github.com/markuplint/markuplint/commit/7a94267b5e5b951a16e82f4a9f408369bef54eb7))
* **rules:** capitalize the following sentences of a value message and skip selectedcontent ([8aa722e](https://github.com/markuplint/markuplint/commit/8aa722e12be0682b1407cdfb808b27b27ccac306)), closes [#5189](https://github.com/markuplint/markuplint/issues/5189) [#5177](https://github.com/markuplint/markuplint/issues/5177)
* **rules:** compare a value with the default in its type's letter case ([ff897e3](https://github.com/markuplint/markuplint/commit/ff897e3ddabd4a0892d7c227a20ce9910f733962))
* **rules:** do not count the content of install as a name in no-redundant-accessible-name ([76fe18b](https://github.com/markuplint/markuplint/commit/76fe18b6287bd70088900565fa9d7d4ff1143c13))
* **rules:** do not judge the props of a component with `as` against the element ([12f0b4a](https://github.com/markuplint/markuplint/commit/12f0b4aec70c5deaf305d56848bde5728a61ef06))
* **rules:** do not report on what the markup does not decide ([37db283](https://github.com/markuplint/markuplint/commit/37db2832236436806291be451036c5b891b1147f)), closes [#5239](https://github.com/markuplint/markuplint/issues/5239)
* **rules:** let install be empty in no-empty-palpable-content ([63f3590](https://github.com/markuplint/markuplint/commit/63f3590cd2cbe5319c9864ed41388e3ff9c87322))
* **rules:** let model be empty in no-empty-palpable-content ([e08fe55](https://github.com/markuplint/markuplint/commit/e08fe5511f298585130aa69bf65861723420f867))
* **rules:** let the capability elements be empty in no-empty-palpable-content ([36e0347](https://github.com/markuplint/markuplint/commit/36e0347a8b5ba6c01b268d985ae295d2f27163d3))
* **types:** check a meta CSP as one policy without the directives HTML disallows ([3c6d206](https://github.com/markuplint/markuplint/commit/3c6d206e7268f85bf09ae0eea59f6d9160bb8ef1))

### Features

* **github:** read a ReSpec source that is served unrendered through the W3C spec generator ([f5b7f95](https://github.com/markuplint/markuplint/commit/f5b7f95ed4f2073c356c80a55109efaee5840331))
* **rules:** report a min greater than max and media on SVG animations ([211f6cd](https://github.com/markuplint/markuplint/commit/211f6cd999c173020ef8a805700776869335f9ba)), closes [#5239](https://github.com/markuplint/markuplint/issues/5239)


# [5.9.0](https://github.com/markuplint/markuplint/compare/v5.8.0...v5.9.0) (2026-12-07)

### Bug Fixes

* **rules:** accept /pattern/flags in attr-order, reject non-feature ignoreFeatures keys ([9931973](https://github.com/markuplint/markuplint/commit/993197325e87c4c15c0a572b93f85d6febd70fe0))
* **rules:** accept the CSS-wide keywords on the SVG presentation attributes ([52e2b72](https://github.com/markuplint/markuplint/commit/52e2b7248d34742d4420ca76fbbb960272a20e69)), closes [#5093](https://github.com/markuplint/markuplint/issues/5093)
* **rules:** do not report the value of an inherited SVG presentation attribute as the default ([6b894a6](https://github.com/markuplint/markuplint/commit/6b894a669b0ca375b3a610b84c95a53fc5c94ad4))
* **rules:** read an offset the markup does not tell in the heading rules ([3a529f6](https://github.com/markuplint/markuplint/commit/3a529f67c9778702338371e9320e4bdb8bc6fa8f)), closes [#5085](https://github.com/markuplint/markuplint/issues/5085) [#5086](https://github.com/markuplint/markuplint/issues/5086)
* **rules:** read the heading levels a run-time offset may give in the heading rules ([30d3480](https://github.com/markuplint/markuplint/commit/30d34804c0dacada6a7ec84e4021295f588f22fe)), closes [#5073](https://github.com/markuplint/markuplint/issues/5073) [#5073](https://github.com/markuplint/markuplint/issues/5073)


# [5.8.0](https://github.com/markuplint/markuplint/compare/v5.7.0...v5.8.0) (2026-12-02)

### Bug Fixes

* **rules:** use HTML computed heading level in no-skipped-heading-level ([e9cf6c8](https://github.com/markuplint/markuplint/commit/e9cf6c830c80973b108c5767a0a2c38f8ac92b0c))

### Features

* **rules:** compare heading levels with aria-level and top headings ([6e28213](https://github.com/markuplint/markuplint/commit/6e282133bb8c9d9567c0e73d56046784da5e7cc5)), closes [#5015](https://github.com/markuplint/markuplint/issues/5015) [#5016](https://github.com/markuplint/markuplint/issues/5016) [#5017](https://github.com/markuplint/markuplint/issues/5017) [#5018](https://github.com/markuplint/markuplint/issues/5018)


# [5.7.0](https://github.com/markuplint/markuplint/compare/v5.6.1...v5.7.0) (2026-11-30)

### Bug Fixes

* **html-spec:** extract the contenteditable row of ARIA in HTML ([912988b](https://github.com/markuplint/markuplint/commit/912988b69afa31cb92b50c823e39d032269d4fa0)), closes [#3896](https://github.com/markuplint/markuplint/issues/3896)
* **html-spec:** give SVG and MathML elements the attributes of any element, not those of HTML ([96af7d8](https://github.com/markuplint/markuplint/commit/96af7d8ad8b67d6d03f7b155542003f31a9bf3eb))
* **rules:** allow aria-required, aria-disabled and aria-readonly without the native attribute ([f32265f](https://github.com/markuplint/markuplint/commit/f32265f27ca06d5a1585d210b9f1e684b8307ddd)), closes [#4892](https://github.com/markuplint/markuplint/issues/4892)
* **rules:** check a fragment link and a usemap in a whole document only ([97863d8](https://github.com/markuplint/markuplint/commit/97863d87494013b7ff7abe7bd61e01177339678b))
* **rules:** compare a value with the implicit value of the role in no-default-aria-value ([f322820](https://github.com/markuplint/markuplint/commit/f322820ad9596245abd633988abcb5d296b0c30f)), closes [#4821](https://github.com/markuplint/markuplint/issues/4821)
* **rules:** compare an ARIA value with its native attribute by type, and contenteditable ([b87589c](https://github.com/markuplint/markuplint/commit/b87589ce2d01a79d48833825a57f3fafd6ca703d)), closes [#4912](https://github.com/markuplint/markuplint/issues/4912) [#4903](https://github.com/markuplint/markuplint/issues/4903)
* **rules:** compare with what the element has without the attribute in no-default-aria-value ([1237176](https://github.com/markuplint/markuplint/commit/1237176b496f653ea3047ac998d8466d277edd20))
* **rules:** do not ask for aria-valuemin / aria-valuemax of separator in ARIA 1.1 ([a0e1824](https://github.com/markuplint/markuplint/commit/a0e18243c7c2fe0abdf307afefb0cc49708c98f0)), closes [#4946](https://github.com/markuplint/markuplint/issues/4946)
* **rules:** do not judge an element whose role is not known until it is rendered ([238e3ce](https://github.com/markuplint/markuplint/commit/238e3cefb5815f08b9efd7be38a317e5904bfdb5))
* **rules:** do not judge by a name that is not known until it is rendered ([4400aaf](https://github.com/markuplint/markuplint/commit/4400aaf5905cf5d2852ea54ef347b22164e899a8)), closes [#4893](https://github.com/markuplint/markuplint/issues/4893)
* **rules:** do not keep the documents that the table rules have searched ([28d0c7b](https://github.com/markuplint/markuplint/commit/28d0c7bd7fafa79c9e9c0c5de3ea66e6487cd8b9))
* **rules:** do not report a reference that a file that is a part of a page cannot tell ([64c9ab5](https://github.com/markuplint/markuplint/commit/64c9ab574707a6f71851cc3a7f47449cec212be6))
* **rules:** do not report a reference that an element the markup does not tell may satisfy ([23352dc](https://github.com/markuplint/markuplint/commit/23352dcf321376fd2a0d88483db15cd8cc511af0)), closes [#4790](https://github.com/markuplint/markuplint/issues/4790)
* **rules:** do not report a reference that an id that is not known may satisfy ([556aea6](https://github.com/markuplint/markuplint/commit/556aea610617e00278acd80e023cfaf527cca75a))
* **rules:** do not report an element below a template that Vue renders away ([637a83a](https://github.com/markuplint/markuplint/commit/637a83ac80fa0fc7ccbd4ffcd62de6c0c3a63343)), closes [#4744](https://github.com/markuplint/markuplint/issues/4744)
* **rules:** do not report an element whose name may be in a branch of a conditional block ([a39af15](https://github.com/markuplint/markuplint/commit/a39af15f713a8add6c9df68f50d3646a3296f90c)), closes [#4580](https://github.com/markuplint/markuplint/issues/4580)
* **rules:** follow the end tag of an element whose start tag is omitted ([8e5e1bf](https://github.com/markuplint/markuplint/commit/8e5e1bf20edb13bb467ddd293d2fe553c885d104))
* **rules:** read an ARIA value as the computed ARIA props read it ([a670ad2](https://github.com/markuplint/markuplint/commit/a670ad2223893a908a3e7e3c278b56182f737ddc))
* **rules:** read an escaped auto in sizes as auto and disallow auto in imagesizes ([9c89fd5](https://github.com/markuplint/markuplint/commit/9c89fd5c3536618249990975363503fcb11de0c6))
* **rules:** read no token from a white-space-only aria-labelledby in require-accessible-name ([a4ae6a1](https://github.com/markuplint/markuplint/commit/a4ae6a17f6da4072d19f5ea9db13c1ccd087114a)), closes [#4851](https://github.com/markuplint/markuplint/issues/4851)
* **rules:** read sizes auto by the grammar and require its literal form on img ([4ea5937](https://github.com/markuplint/markuplint/commit/4ea5937dd83e92aa0bdf6d3e52344099bf74576c))
* **rules:** read the attribute values that the DOM has ([a3227cb](https://github.com/markuplint/markuplint/commit/a3227cbe05fe4e8cea89ef62d3b1ba039791b21e)), closes [#99](https://github.com/markuplint/markuplint/issues/99) [#116](https://github.com/markuplint/markuplint/issues/116) [#32](https://github.com/markuplint/markuplint/issues/32) [#4927](https://github.com/markuplint/markuplint/issues/4927)
* **rules:** read the decoded characters of a text ([eee0517](https://github.com/markuplint/markuplint/commit/eee051735a66c691c26c52ad0ebe875be663bde1)), closes [#32](https://github.com/markuplint/markuplint/issues/32)
* **rules:** read the ownership of aria-owns in the owned elements and the parent role ([56bbaae](https://github.com/markuplint/markuplint/commit/56bbaae07b8987a4dce31ee56ada2ee8eb65a381))
* **rules:** read values and texts as HTML defines them ([f819d15](https://github.com/markuplint/markuplint/commit/f819d15c6b991d4556e84a5b0f35f242318544f2)), closes [#4911](https://github.com/markuplint/markuplint/issues/4911)
* **rules:** report a value of a boolean attribute that is neither empty nor its name ([c67b2cd](https://github.com/markuplint/markuplint/commit/c67b2cd25f0720cdae82f403fdd300e408634bc7)), closes [#4678](https://github.com/markuplint/markuplint/issues/4678)
* **rules:** report aria-placeholder, aria-valuemax and aria-valuemin beside their native attribute ([34d8ebc](https://github.com/markuplint/markuplint/commit/34d8ebc657aec4966d24da692494c9975671389c))
* **rules:** report content after the end of body wherever the parser puts it ([6514e83](https://github.com/markuplint/markuplint/commit/6514e832c905c85081e180abd1a6c660350b5303)), closes [#4922](https://github.com/markuplint/markuplint/issues/4922)
* **rules:** resolve the ids of the elements a pretender declares ([2e32d68](https://github.com/markuplint/markuplint/commit/2e32d68bf4ade71a7a9f326325ae487c79f450a8)), closes [#4791](https://github.com/markuplint/markuplint/issues/4791)
* **rules:** skip a native attribute in no-default-aria-value only where it applies ([ccc0e7f](https://github.com/markuplint/markuplint/commit/ccc0e7fc2c2c298155701e8c54fe992b0281c483))
* **rules:** split token lists on ASCII white space, count only a labelledby that gives text ([c48edec](https://github.com/markuplint/markuplint/commit/c48edecb55a725e805b08e85e63afe6507d15f5d)), closes [#4879](https://github.com/markuplint/markuplint/issues/4879) [#4867](https://github.com/markuplint/markuplint/issues/4867) [#4873](https://github.com/markuplint/markuplint/issues/4873)
* **rules:** take non-ASCII white space only for text in the naming sources ([561c06e](https://github.com/markuplint/markuplint/commit/561c06e463f836098a5104775c6f3c7336143ec6))
* **rules:** take only ASCII white space for white space in the wai-aria checkings ([ecff0d3](https://github.com/markuplint/markuplint/commit/ecff0d3321ade6e0e598a39fe60ba4e06ccc34e1))
* **rules:** take the elements a pretender declares into aria-owns and the names they give ([7fc06eb](https://github.com/markuplint/markuplint/commit/7fc06eb1c86ea29193900f1d9c53393fa5d4f5fd)), closes [#4914](https://github.com/markuplint/markuplint/issues/4914)
* **rules:** take the end tag of html that closed body in no-content-after-body ([9ebf3ea](https://github.com/markuplint/markuplint/commit/9ebf3eac4b7856cac9307d59caaa1a29a7e4e205))
* satisfy oxlint 1.93 no-useless-undefined rule ([c1dfacf](https://github.com/markuplint/markuplint/commit/c1dfacf3628f99febb0ba09d87d0dc907aada6ef))
* **types:** check the paths of URLs with an authority and the lone surrogates in check-url ([d1cc282](https://github.com/markuplint/markuplint/commit/d1cc282c2fb70b779cefd142bca369fdd639346c))
* **types:** report a Windows drive letter only as the host of a file URL ([d368090](https://github.com/markuplint/markuplint/commit/d3680902b6a414a6e32af3cbd580031c77f8d2c9))
* **types:** report the code points that are not URL code points, and a drive letter as a file host ([53466d2](https://github.com/markuplint/markuplint/commit/53466d2ac8eb330cf8fca6a67332bcbe3d199f8e))

### Features

* add yarn spec-baseline to measure the spec data and to record what every rule says ([d259dd7](https://github.com/markuplint/markuplint/commit/d259dd7dd52d0ad17833436f41667789e62bd7a8))
* **html-spec:** add the MathML a element ([a87d565](https://github.com/markuplint/markuplint/commit/a87d5653369d9160c90d3bafdb8dda0209846fc8)), closes [#4726](https://github.com/markuplint/markuplint/issues/4726)
* **rules:** add three rules for the author requirements of aria-owns ([984bde3](https://github.com/markuplint/markuplint/commit/984bde3f06d8d16c23b32a6ca6cf860f94a05bf7))
* **rules:** report a deprecation that depends on the element and a value that differs ([c118bb5](https://github.com/markuplint/markuplint/commit/c118bb5eeff3ca04b1235bcf2e7cbbf797248d3c))
* **rules:** report the status flags of SVG and MathML elements and attributes ([94187f1](https://github.com/markuplint/markuplint/commit/94187f1615b914ded8797e6a6ac50f595a6f3b25))

### Reverts

* **types:** restore the drive-letter check of file URLs ([1a36a3d](https://github.com/markuplint/markuplint/commit/1a36a3d559a53e6193f406eedd7c6905baf1bfd6))


## [5.6.1](https://github.com/markuplint/markuplint/compare/v5.6.0...v5.6.1) (2026-11-13)

### Bug Fixes

* **rules:** report in no-duplicate-attr what the framework counts as a repeat ([5164c08](https://github.com/markuplint/markuplint/commit/5164c08ceca6f74f6e71544080d5b58fb2d8cbfd))


# [5.6.0](https://github.com/markuplint/markuplint/compare/v5.5.0...v5.6.0) (2026-11-12)

### Bug Fixes

* do not report an area element that has no parent node in the file ([916a166](https://github.com/markuplint/markuplint/commit/916a166916e4efd5292402abcd293927605ff799)), closes [#4528](https://github.com/markuplint/markuplint/issues/4528)
* **rules:** do not report an area that a component of unknown output may enclose in a map ([91f796a](https://github.com/markuplint/markuplint/commit/91f796acd865c4815c66bf733a80c838b6f43be3)), closes [#4575](https://github.com/markuplint/markuplint/issues/4575)
* **rules:** do not report what a component that no pretender resolved may render ([ecf810c](https://github.com/markuplint/markuplint/commit/ecf810c021b8fde9a6053b43293c5261f3911a46)), closes [#4572](https://github.com/markuplint/markuplint/issues/4572) [#4064](https://github.com/markuplint/markuplint/issues/4064)
* **rules:** read the declarative shadow root as owned by its host ([2324117](https://github.com/markuplint/markuplint/commit/2324117dc83627db98f1f2f2b2f6d26d6886708f)), closes [#4527](https://github.com/markuplint/markuplint/issues/4527)
* **rules:** read what a slot of a shadow root renders ([d3a5c76](https://github.com/markuplint/markuplint/commit/d3a5c76f5293322986ad0a122f13884f971735c5))
* **rules:** show every message in Japanese and the names in it as written ([9145904](https://github.com/markuplint/markuplint/commit/9145904e5b43fbeb51b5d5efa6e4735eddef7921))
* **rules:** write "an ambiguous" in the message of no-ambiguous-navigable-target-names ([9be22b3](https://github.com/markuplint/markuplint/commit/9be22b3949e114f08308d068c238666206384a45)), closes [#4585](https://github.com/markuplint/markuplint/issues/4585)


# [5.5.0](https://github.com/markuplint/markuplint/compare/v5.4.0...v5.5.0) (2026-11-10)

### Bug Fixes

* **html-spec:** allow script-supporting elements in table sections, colgroup and dl ([197176a](https://github.com/markuplint/markuplint/commit/197176a7aae805e2949f9b96c6a27f39d478d261)), closes [#3591](https://github.com/markuplint/markuplint/issues/3591) [#4492](https://github.com/markuplint/markuplint/issues/4492)
* report a main element that is not hierarchically correct ([b44c936](https://github.com/markuplint/markuplint/commit/b44c936cf2e40c8142f88fe6b503af6f437cd341))
* **rules:** accept style as the first child in permitted-contents ([0523872](https://github.com/markuplint/markuplint/commit/05238722e9501b7758035d55293a178ab766001a)), closes [#x20](https://github.com/markuplint/markuplint/issues/x20)
* **rules:** accept the interactive content that canvas allows ([095eb3a](https://github.com/markuplint/markuplint/commit/095eb3aeb16186b0f5cb3f4a3bd342360dae1c2c)), closes [#4491](https://github.com/markuplint/markuplint/issues/4491)
* **rules:** count an element inside a conditional block as a label's descendant ([6ca1da5](https://github.com/markuplint/markuplint/commit/6ca1da545a903bec024f4418c3595f16d72365bc))
* **rules:** do not judge an element that the framework moves to the head by its parent ([db28a20](https://github.com/markuplint/markuplint/commit/db28a20bc562233f0c55594077a15276ec9c113a)), closes [#4484](https://github.com/markuplint/markuplint/issues/4484) [#4484](https://github.com/markuplint/markuplint/issues/4484)
* **rules:** do not look for an ancestor across the boundary of template content ([b660c8b](https://github.com/markuplint/markuplint/commit/b660c8bc5d2b4cbcc16f592ad536db9a2b8bdaaa))
* **rules:** do not treat template content as an accessible name ([0d004ef](https://github.com/markuplint/markuplint/commit/0d004efd84e6cd201cdcdc66163b89c4b0a714d2))
* **rules:** ignore comment nodes in permitted-contents ([38881eb](https://github.com/markuplint/markuplint/commit/38881eb71e80bfef45832a8f2378d336e5bfbe09)), closes [#4488](https://github.com/markuplint/markuplint/issues/4488)
* **rules:** judge an id and a structure in the tree that it is in ([#4489](https://github.com/markuplint/markuplint/issues/4489)) ([b17db6d](https://github.com/markuplint/markuplint/commit/b17db6d813012e127beb2c2b9e3fc21a393e2d4d))
* **rules:** require as to satisfy every matched link destination ([b4dbea2](https://github.com/markuplint/markuplint/commit/b4dbea2a08d761c90c98098102d7af40cf485849))

### Features

* **rules:** judge an attribute by what the framework renders ([3beee5a](https://github.com/markuplint/markuplint/commit/3beee5ad51e96fc3033b7930fec2889ea5bf18e6))


# [5.4.0](https://github.com/markuplint/markuplint/compare/v5.3.0...v5.4.0) (2026-10-29)

### Bug Fixes

* **rules:** do not report descendant attributes that take part in a text alternative ([46002a7](https://github.com/markuplint/markuplint/commit/46002a75e06f877938d134ce0958a625e5d989d3)), closes [#4408](https://github.com/markuplint/markuplint/issues/4408)


# [5.3.0](https://github.com/markuplint/markuplint/compare/v5.2.0...v5.3.0) (2026-10-21)

### Bug Fixes

* **github:** retry unreachable spec pages before failing the check ([02c7d35](https://github.com/markuplint/markuplint/commit/02c7d353037f9cf0c04bb11aa3c5827c129a7231))
* make published packages loadable from require() and put types first ([723106f](https://github.com/markuplint/markuplint/commit/723106f51aac4e60dc02db2c1a894617368b0253)), closes [#4198](https://github.com/markuplint/markuplint/issues/4198)
* **rules:** accept a pretender that stands for a component in permitted-contents ([0efc2c9](https://github.com/markuplint/markuplint/commit/0efc2c9b2ef423a9b9e72128f3d6e2eb4ba4dd22))
* **rules:** apply a tag rule of permitted-contents to every spelling of a Vue component ([f3f96dc](https://github.com/markuplint/markuplint/commit/f3f96dcff5cbd514b3aeb55fc387297fa7af6f5a))
* **rules:** apply the conditional contents of a tag rule to the component of a pretender ([df96f58](https://github.com/markuplint/markuplint/commit/df96f58af9be0ee20ca04f3cc22d17a681ba674e)), closes [#4352](https://github.com/markuplint/markuplint/issues/4352)
* **rules:** check upper-case ARIA attributes as the DOM names them ([29eaf3b](https://github.com/markuplint/markuplint/commit/29eaf3bfbfd40dc74977f0940a83e6f90eb7ddc6))
* **rules:** compare attribute names as the DOM does in the rules that list attributes ([51faee6](https://github.com/markuplint/markuplint/commit/51faee6f13a8f09f136438873991f0581071012a))
* **rules:** do not count a self-referencing aria-labelledby as a naming source ([84efeb1](https://github.com/markuplint/markuplint/commit/84efeb136260bcf0dd7161b38d69a9fadccb7834)), closes [#4217](https://github.com/markuplint/markuplint/issues/4217)
* **rules:** do not report a placeholder option whose value is not known ([edfc526](https://github.com/markuplint/markuplint/commit/edfc5262a9e784ed80ec0d1a5000f7ed55b94583)), closes [#32](https://github.com/markuplint/markuplint/issues/32)
* **rules:** do not translate the suggested property name in no-unknown-attr ([bb22ae2](https://github.com/markuplint/markuplint/commit/bb22ae2e4a1ac5ef9b36e922892e8f608e363940))
* **rules:** find a compat key by the name the DOM gives it, in any spelling ([a5b286b](https://github.com/markuplint/markuplint/commit/a5b286b57afba6ef7a33073e650b983df1d8cc46))
* **rules:** fix case-sensitive attribute lookup, duplicate landmarks and raw text scan ([a98b850](https://github.com/markuplint/markuplint/commit/a98b850cd64f4a277e4fd65ff5b7bb20c170d38b)), closes [#4180](https://github.com/markuplint/markuplint/issues/4180)
* **rules:** follow the spec's definition of the placeholder label option ([4797eec](https://github.com/markuplint/markuplint/commit/4797eec2f2b7a45d3ffdb251f2401f977327725a))
* **rules:** judge loading and sizes of the img the same way in both directions ([9cdab16](https://github.com/markuplint/markuplint/commit/9cdab1618e923f6271dea95998c42fbe260848b5))
* **rules:** keep ranking the other sources of a self-referencing aria-labelledby element ([33563fb](https://github.com/markuplint/markuplint/commit/33563fbc76e46d26562e230bec9d378a8d564e1b)), closes [#4251](https://github.com/markuplint/markuplint/issues/4251) [#4251](https://github.com/markuplint/markuplint/issues/4251) [#4250](https://github.com/markuplint/markuplint/issues/4250) [#4217](https://github.com/markuplint/markuplint/issues/4217)
* **rules:** look attributes up in the spec as the DOM names them ([149d3fd](https://github.com/markuplint/markuplint/commit/149d3fd63b762ff334307977ec3059dc839ccbc3))
* **rules:** name the spelling in the case-sensitive-attr-name report on foreign elements ([b63ebf4](https://github.com/markuplint/markuplint/commit/b63ebf4c0de648428dbf72220dda321e594b8728))
* **rules:** order attributes and match ignoreFeatures keys as the DOM names them ([f955369](https://github.com/markuplint/markuplint/commit/f955369505bb3a7fc739c99cf8b32827a4e10e46))
* **rules:** recognize sizes="auto" the way the spec defines it ([91cfae3](https://github.com/markuplint/markuplint/commit/91cfae3ef8fccc7d7139a3c523d9f7f1bc99c386))
* **rules:** require the img after a source to allow auto-sizes, not only to load lazily ([9774217](https://github.com/markuplint/markuplint/commit/977421797466a13028f59228c8b40a521f3a6e82))
* **rules:** skip case-sensitive-attr-name for case-sensitive languages ([238f011](https://github.com/markuplint/markuplint/commit/238f011b8393644057a6258cc5444101f3d18deb)), closes [#4229](https://github.com/markuplint/markuplint/issues/4229)
* **rules:** skip class-naming when no pattern is configured ([7387c16](https://github.com/markuplint/markuplint/commit/7387c167dbb0a22e480924b556e1fae62635ffc4)), closes [#4202](https://github.com/markuplint/markuplint/issues/4202)
* **rules:** skip no-redundant-accessible-name for a self-referencing aria-labelledby with aria-label ([a46715f](https://github.com/markuplint/markuplint/commit/a46715f0c46283709274cbf16d5484089236dec1)), closes [#4217](https://github.com/markuplint/markuplint/issues/4217) [#4250](https://github.com/markuplint/markuplint/issues/4250) [#4217](https://github.com/markuplint/markuplint/issues/4217)
* **rules:** sort the props of a component in attr-order by the name as written ([a2d3b48](https://github.com/markuplint/markuplint/commit/a2d3b48c810b5800dbf718975d4758461656b588))
* **rules:** tell the namespace of a component's prop by the name as written ([157f434](https://github.com/markuplint/markuplint/commit/157f434b9dc4bb0f51c3fb77b219f38ef4035dd8))
* **selector:** match a prefixed attribute by its local name as well ([a9beb11](https://github.com/markuplint/markuplint/commit/a9beb112b87bf9ade372ede0fe0d7958d05027fc))
* supersede no-input-file-value with no-disallowed-attr ([2450fa1](https://github.com/markuplint/markuplint/commit/2450fa11c6cd0c32271ccfaed237fbd3b4b31953))

### Features

* **github:** watch the spec passages that rules cite ([c0203d1](https://github.com/markuplint/markuplint/commit/c0203d14d9db3168d9720375c08edaeed2691aa0))

### Performance Improvements

* **rules:** guard debug logging in permitted-contents and attribute checks ([db3281e](https://github.com/markuplint/markuplint/commit/db3281e048cdecfae6a51cb50b3bfb2f19a73e5c))


# [5.2.0](https://github.com/markuplint/markuplint/compare/v5.1.1...v5.2.0) (2026-10-13)

### Bug Fixes

- use caret ranges for third-party dependencies of published packages ([5fb5d2e](https://github.com/markuplint/markuplint/commit/5fb5d2ee81eaeea45fe7256a40dd41c95ff0d672))

## [5.1.1](https://github.com/markuplint/markuplint/compare/v5.1.0...v5.1.1) (2026-10-09)

### Bug Fixes

- **rules:** check pretenders against content models that include #custom ([d70aa26](https://github.com/markuplint/markuplint/commit/d70aa2666c2318daaab4585aed62db00e5fd9a45))

# [5.1.0](https://github.com/markuplint/markuplint/compare/v5.0.1...v5.1.0) (2026-10-08)

### Bug Fixes

- **rules:** count owned elements rendered by a pretended component in require-owned-elements ([87ae63d](https://github.com/markuplint/markuplint/commit/87ae63d65196829c3908f4c3c74ceffb2fedc60d)), closes [#4068](https://github.com/markuplint/markuplint/issues/4068)
- **rules:** hold permitted-contents condition cache weakly by specs ([9b3200e](https://github.com/markuplint/markuplint/commit/9b3200e49cab314f978b8753c56463a2025d8bd0))
- **rules:** skip require-accessible-name when unknown pretender content may be the name ([f82b254](https://github.com/markuplint/markuplint/commit/f82b25451f4e1f1da67a568444fce9d51709378e)), closes [#4069](https://github.com/markuplint/markuplint/issues/4069)

### Features

- **rules:** evaluate pretender slot content in permitted-contents ([1da4b30](https://github.com/markuplint/markuplint/commit/1da4b30d7997ee6e1e7500e3b6602c46ea576548)), closes [#4054](https://github.com/markuplint/markuplint/issues/4054)

## [5.0.1](https://github.com/markuplint/markuplint/compare/v5.0.0...v5.0.1) (2026-09-22)

### Bug Fixes

- **rules:** skip framework directives in no-event-handler-attr ([1da97ed](https://github.com/markuplint/markuplint/commit/1da97ed5ff6a17aeabd9dbe7077ebe057a3b674d)), closes [#4044](https://github.com/markuplint/markuplint/issues/4044)

# [5.0.0](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.7...v5.0.0) (2026-09-11)

### Bug Fixes

- **rules:** add role predefined group to attr-order ([ed07019](https://github.com/markuplint/markuplint/commit/ed07019cafaf5dc85ce5c5e6f4ac56f908b93b54)), closes [#4033](https://github.com/markuplint/markuplint/issues/4033)

# [5.0.0-rc.7](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.6...v5.0.0-rc.7) (2026-08-31)

### Bug Fixes

- **rules:** exempt no-unclosed-element-at-eof for never-close-tag parsers ([4f426d9](https://github.com/markuplint/markuplint/commit/4f426d9dd7e29fc28b14873674069dcbd7424970)), closes [#4022](https://github.com/markuplint/markuplint/issues/4022)

# [5.0.0-rc.6](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.5...v5.0.0-rc.6) (2026-08-30)

### Bug Fixes

- add no-aria-hidden-on-hidden-until-found rule (closes [#3999](https://github.com/markuplint/markuplint/issues/3999)) ([#4017](https://github.com/markuplint/markuplint/issues/4017)) ([3dfb300](https://github.com/markuplint/markuplint/commit/3dfb3001dc66452918d5cebbb071244b68779b30))

# [5.0.0-rc.5](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.4...v5.0.0-rc.5) (2026-08-28)

### Bug Fixes

- **html-spec:** div in dl allows exactly one dt+dd group per HTML LS ([6f344bb](https://github.com/markuplint/markuplint/commit/6f344bbc72bc82dbe2d1ebf05600a5fce9838de1))
- **html-spec:** forbid aria-expanded / aria-pressed on summary in details ([#3927](https://github.com/markuplint/markuplint/issues/3927)) ([92efa50](https://github.com/markuplint/markuplint/commit/92efa500ff6033d0bb82f816cbc27090afb5dbfe))
- **rules:** apply always-matching check to srcset-less sources ([2b6960d](https://github.com/markuplint/markuplint/commit/2b6960d59f6be3b35cc44466d549813c9c14f2c3))
- **rules:** apply deprecated-element and no-unsupported-features to pretendered components ([9becedd](https://github.com/markuplint/markuplint/commit/9becedd2e6403721fe57cc4624673d46343b811b)), closes [#3740](https://github.com/markuplint/markuplint/issues/3740)
- **rules:** flag placeholder-label-option on empty required select ([#3936](https://github.com/markuplint/markuplint/issues/3936)) ([8a80802](https://github.com/markuplint/markuplint/commit/8a80802fb27010f4cba5a604857ee85608398caa))
- **rules:** heading-levels must only fire when preceded by another heading ([34d380c](https://github.com/markuplint/markuplint/commit/34d380c4ada1315a389a18357feabb93daab2c93))
- **rules:** keep transparent element itself in parent content-model check ([#3960](https://github.com/markuplint/markuplint/issues/3960)) ([88c0412](https://github.com/markuplint/markuplint/commit/88c04125a0a582436d865c7463c3d52b528e529e)), closes [#3928](https://github.com/markuplint/markuplint/issues/3928) [#3928](https://github.com/markuplint/markuplint/issues/3928) [#3928](https://github.com/markuplint/markuplint/issues/3928) [#3838](https://github.com/markuplint/markuplint/issues/3838)
- **rules:** log when the permitted-contents transparent pattern cap is exceeded ([3d26ed4](https://github.com/markuplint/markuplint/commit/3d26ed4018a6a219fe0f69864d2d1e39cd3130c7)), closes [#3895](https://github.com/markuplint/markuplint/issues/3895)
- **rules:** only require aria-valuenow on focusable separators ([fe97162](https://github.com/markuplint/markuplint/commit/fe971625962a25540a1cd0aff790fd882541da30)), closes [#3682](https://github.com/markuplint/markuplint/issues/3682)
- **rules:** preserve [invalid-attr-valid-007] structure and mark breaking change inline ([de27044](https://github.com/markuplint/markuplint/commit/de27044fd64526ddcdf345795dca17ebb8456cf1))
- **rules:** quote input-button-non-empty-value description in YAML frontmatter ([d289824](https://github.com/markuplint/markuplint/commit/d289824ed6b394d4a130de3f6ac819e568b06761))
- **rules:** rename test fixture id "myform" to "form1" for cspell ([a9a1194](https://github.com/markuplint/markuplint/commit/a9a11943809e434d81a724aad516f18e29df794b))
- **rules:** replace "unparseable" with "unparsable" for cspell ([fb63696](https://github.com/markuplint/markuplint/commit/fb6369612fcdae0f4f12a3581e467fe92faaad96))
- **rules:** script-content guards Tier 1 errors and covers scopes specifier-map branches ([7004652](https://github.com/markuplint/markuplint/commit/700465223ad504b7b014d0314fe6a1c456ad20f7))
- **rules:** skip condition-disallow when a referenced attr value is dynamic ([f04557d](https://github.com/markuplint/markuplint/commit/f04557d2f5526ad0b47a3ffc2691ccba9a67fa49))
- **rules:** srcset-sizes-constraint now covers source-in-picture for w-without-sizes ([fb442a6](https://github.com/markuplint/markuplint/commit/fb442a6c3a9e2d4e20f1adcad1723621fbaa3c2c))
- **rules:** strip only ASCII whitespace in always-matching media check ([e309e97](https://github.com/markuplint/markuplint/commit/e309e97bc4ba0bb2cf66b2c07a17c826b544482c))
- **rules:** surface disallowed-element reason via reasonOnly (close [#3815](https://github.com/markuplint/markuplint/issues/3815)) ([#3986](https://github.com/markuplint/markuplint/issues/3986)) ([0142cec](https://github.com/markuplint/markuplint/commit/0142cec667f70fee086f2a6e06d7a26e66bda380))
- **rules:** tighten new conformance rules from QA review ([3096626](https://github.com/markuplint/markuplint/commit/3096626bcf34c1897c8fb77cc0ff6a4f3d4c9fb4))
- **rules:** wrap attr-bearing tags in description so MDX accepts them ([1ad1225](https://github.com/markuplint/markuplint/commit/1ad12256f67246d6ec18d5b97078ef1e2a85fd85))
- **types): strict charset=utf-8; feat(rules:** usemap-references-map ([#3969](https://github.com/markuplint/markuplint/issues/3969)) ([c63070e](https://github.com/markuplint/markuplint/commit/c63070e29ccb283da7468b2fc67db372ebfcf42a)), closes [#3945](https://github.com/markuplint/markuplint/issues/3945) [#3966](https://github.com/markuplint/markuplint/issues/3966) [#3966](https://github.com/markuplint/markuplint/issues/3966) [#3928](https://github.com/markuplint/markuplint/issues/3928)

### Code Refactoring

- **rules:** redesign v5 rule system — naming, splits, specConformance ([#3989](https://github.com/markuplint/markuplint/issues/3989)) ([e925565](https://github.com/markuplint/markuplint/commit/e925565ce537848d7d1573369723cbce724a841b)), closes [#4](https://github.com/markuplint/markuplint/issues/4) [#aside-conditional-role-mapping-aria-13](https://github.com/markuplint/markuplint/issues/aside-conditional-role-mapping-aria-13)

- feat(rules)!: enforce ARIA naming prohibition on autonomous custom elements ([7e01a4b](https://github.com/markuplint/markuplint/commit/7e01a4b691df643255ad5b1e6542688198b01a01))
- fix(rules)!: scope invalid-attr virtual rules to narrow checks (#3803) ([77acb1d](https://github.com/markuplint/markuplint/commit/77acb1d1ac7cadd35203fa209ca016f802775b59)), closes [#3803](https://github.com/markuplint/markuplint/issues/3803)

### Features

- **config-presets:** forbid <base> after <link> or <script> in <head> ([#3925](https://github.com/markuplint/markuplint/issues/3925)) ([ceb892d](https://github.com/markuplint/markuplint/commit/ceb892d64772d459a6bd9564684218e3afbdec2e))
- **html-spec:** enforce X-UA-Compatible content="IE=edge" ([#3929](https://github.com/markuplint/markuplint/issues/3929)) ([2638fba](https://github.com/markuplint/markuplint/commit/2638fba826a489ad745ee30c4b8ed195b2362403)), closes [#3928](https://github.com/markuplint/markuplint/issues/3928) [#3928](https://github.com/markuplint/markuplint/issues/3928) [#3734](https://github.com/markuplint/markuplint/issues/3734)
- **rules:** add form-attr-references-form rule ([6b541f0](https://github.com/markuplint/markuplint/commit/6b541f032b76c3712c99ea35596b6b0aa79b6137))
- **rules:** add input-button-non-empty-value rule ([2cc73dd](https://github.com/markuplint/markuplint/commit/2cc73ddd0f874fae9faf005f498d73fa364b682c))
- **rules:** add input-file-empty-value rule ([228cbd7](https://github.com/markuplint/markuplint/commit/228cbd752956d3df8f525e4f19f9278a44d87160))
- **rules:** add input-list-references-datalist rule ([#3931](https://github.com/markuplint/markuplint/issues/3931)) ([bf4ef54](https://github.com/markuplint/markuplint/commit/bf4ef54a1b2937ecbe05fbe5121ddfe199781a95))
- **rules:** add itemprop-requires-itemscope rule ([2b4cba4](https://github.com/markuplint/markuplint/commit/2b4cba4a3afe205f1b4c96744e8d5115ea3bc0ee)), closes [#3852](https://github.com/markuplint/markuplint/issues/3852)
- **rules:** add label-for-references-labelable rule ([#3932](https://github.com/markuplint/markuplint/issues/3932)) ([3713e6b](https://github.com/markuplint/markuplint/commit/3713e6b435a76fe03a941a36a5e33c0ab06c9a80)), closes [#3918](https://github.com/markuplint/markuplint/issues/3918)
- **rules:** add label-no-multiple-controls rule ([5da3f85](https://github.com/markuplint/markuplint/commit/5da3f8523dd6ffd9f44ea73d9012952aad85d821))
- **rules:** add map-id-name-match rule ([1472daf](https://github.com/markuplint/markuplint/commit/1472daf62470bf56c4cb326ab47dc43ba87a8cb3))
- **rules:** add meter-value-bounds rule ([82cb9a0](https://github.com/markuplint/markuplint/commit/82cb9a01edaf574f5b3b1e8e8ce531d0fab21f1c))
- **rules:** add no-extra-selected-options rule ([3ea75ac](https://github.com/markuplint/markuplint/commit/3ea75ac0b6850c36d5419924b18c1002dfb864a9))
- **rules:** add progress-value-bounds rule ([#3926](https://github.com/markuplint/markuplint/issues/3926)) ([1e259ec](https://github.com/markuplint/markuplint/commit/1e259ec9929ceb3c7ac5864ce2807420646e9602))
- **rules:** add script-content rule for `<script type=importmap>` JSON validation ([c635970](https://github.com/markuplint/markuplint/commit/c6359707af6b37abb0bca130e880cb1e9b5b9005))
- **rules:** add wai-aria-tab-requires-tabpanel rule ([#3955](https://github.com/markuplint/markuplint/issues/3955)) ([eac9abe](https://github.com/markuplint/markuplint/commit/eac9abef20ef304c3da2114849686b9cf0733942))
- **rules:** character-reference consumes parse5 malformed-reference codes via parseErrors hook ([a33bb4e](https://github.com/markuplint/markuplint/commit/a33bb4e6674c23ae06b6a12d45ace1c2e954b3be)), closes [#3844](https://github.com/markuplint/markuplint/issues/3844)
- **rules:** declare mirrorsParseErrorCodes on attr-duplication / doctype / no-orphaned-end-tag ([06893f0](https://github.com/markuplint/markuplint/commit/06893f07584be548c9719153cfae288bd2fdf83e)), closes [#3844](https://github.com/markuplint/markuplint/issues/3844)
- **rules:** detect always-matching source in srcset-sizes-constraint ([a11199c](https://github.com/markuplint/markuplint/commit/a11199cb13011a775630788a80820ade189b21bd))
- **rules:** disallow aria-\* on elements where html-spec says properties: false ([1850ee3](https://github.com/markuplint/markuplint/commit/1850ee3a854d25fd5291d4c2a555b8be3f99f245)), closes [#3735](https://github.com/markuplint/markuplint/issues/3735) [#3735](https://github.com/markuplint/markuplint/issues/3735)
- **rules:** extend label-no-multiple-controls for external labeled control ([#3933](https://github.com/markuplint/markuplint/issues/3933)) ([392f051](https://github.com/markuplint/markuplint/commit/392f051c0d7ee8be8f3dc12afae6a902c6c8ea2b))
- **rules:** report HTML LS table model errors in table-row-column-alignment ([#3953](https://github.com/markuplint/markuplint/issues/3953)) ([bacdcd6](https://github.com/markuplint/markuplint/commit/bacdcd697f76300153388f5b1cabaa8504f08d1f)), closes [#3916](https://github.com/markuplint/markuplint/issues/3916) [#3915](https://github.com/markuplint/markuplint/issues/3915) [#3916](https://github.com/markuplint/markuplint/issues/3916) [#3915](https://github.com/markuplint/markuplint/issues/3915)
- **rules:** script-content validates the integrity top-level key ([cc1a050](https://github.com/markuplint/markuplint/commit/cc1a0504ab0664c96ae326e6c5580d4fe04fed58))
- **rules:** surface parse5-silent HTML LS parse errors (close nu-only umbrella [#3943](https://github.com/markuplint/markuplint/issues/3943)) ([#3980](https://github.com/markuplint/markuplint/issues/3980)) ([89951fa](https://github.com/markuplint/markuplint/commit/89951fa274007d56370510cb0cf11aead808ce13))
- **rules:** validate `<script type="speculationrules">` content ([d000a84](https://github.com/markuplint/markuplint/commit/d000a84badfc359c11258f8d46230c44a254cc05)), closes [#3882](https://github.com/markuplint/markuplint/issues/3882)
- **types:** enforce element-context autocomplete constraints (select webauthn, input[type=hidden] on/off) ([#3930](https://github.com/markuplint/markuplint/issues/3930)) ([dc51d46](https://github.com/markuplint/markuplint/commit/dc51d460731541c963c9aa8bdf407c20974dced4))
- **types:** reject general-enclosed matches in MediaQueryList and SourceSizeList ([#3934](https://github.com/markuplint/markuplint/issues/3934)) ([2fc8615](https://github.com/markuplint/markuplint/commit/2fc8615c475540d4e5b85661baa1491d791cb661))
- **types:** validate CSP3 grammar for meta[content][http-equiv=content-security-policy] ([#3982](https://github.com/markuplint/markuplint/issues/3982)) ([b2d1d84](https://github.com/markuplint/markuplint/commit/b2d1d84ea92c754fe2dbf54950ae8fdb74fe51eb)), closes [#3942](https://github.com/markuplint/markuplint/issues/3942) [#3942](https://github.com/markuplint/markuplint/issues/3942) [#3942](https://github.com/markuplint/markuplint/issues/3942) [#3946](https://github.com/markuplint/markuplint/issues/3946)

### BREAKING CHANGES

- **rules:** with no alias coverage.
- **rules:** is visible in the test source, not only in git history.

Also drop the duplicate `//user:pass@sample.com/path/to` case from
[invalid-attr-invalid-044]; valid-007 now carries the canonical
assertion for that URL, while invalid-044 covers the empty-userinfo
variant (`http://@host`) and the other six URL LS categories.

- <my-widget aria-label="x"> now reports an error
  under wai-aria-disallowed-props. Add an explicit role
  (<my-widget role="button" aria-label="x">) or remove the naming
  attribute. Affects autonomous custom elements only;
  customised-built-in elements (<button is="x-y">) are unaffected.

Source: https://w3c.github.io/html-aria/#docconformance

Co-Authored-By: Claude Opus 4.7 <noreply@anthropic.com>

- Named rules wrapping `invalid-attr` (e.g., `a11y/no-accesskey`)
  only perform their configured allow/disallow checks and no longer fall back to
  HTML-spec validation. To retain spec validation, extend `markuplint:html-standard`
  or set `"invalid-attr": true` in your config.

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>

# [5.0.0-rc.4](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.3...v5.0.0-rc.4) (2026-04-19)

**Note:** Version bump only for package @markuplint/rules

# [5.0.0-rc.3](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.2...v5.0.0-rc.3) (2026-04-19)

**Note:** Version bump only for package @markuplint/rules

# [5.0.0-rc.2](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.1...v5.0.0-rc.2) (2026-04-15)

### Bug Fixes

- **rules:** allow zeroOrMore to match zero times in countPattern ([f5da340](https://github.com/markuplint/markuplint/commit/f5da340ac264c831ba0c74adfd039a1d0b6ff3fb)), closes [#3592](https://github.com/markuplint/markuplint/issues/3592)
- **rules:** apply permitted-contents user rule on pretended elements ([04c42d1](https://github.com/markuplint/markuplint/commit/04c42d165aabde754d6544486ca5d39ef4a868bc)), closes [#3739](https://github.com/markuplint/markuplint/issues/3739)
- **rules:** enforce descendantOf constraint in permitted-contents rule ([5375207](https://github.com/markuplint/markuplint/commit/5375207f169d26c65be6510f28c904d39454d08e))
- **rules:** preserve role name in permitted-roles message, dedupe with implicit-role ([3123cd6](https://github.com/markuplint/markuplint/commit/3123cd690e140e142a94c09d6948bb9cf0dfd23e)), closes [#3641](https://github.com/markuplint/markuplint/issues/3641) [#3641](https://github.com/markuplint/markuplint/issues/3641) [#3641](https://github.com/markuplint/markuplint/issues/3641)
- **types:** reject zero and negative srcset descriptors ([5584d20](https://github.com/markuplint/markuplint/commit/5584d2089fe1dfe508d43601fa14aeff4e08b265))

### Features

- **ml-spec:** add ConditionalAttributeType to Attribute.type union ([#3685](https://github.com/markuplint/markuplint/issues/3685)) ([a619a07](https://github.com/markuplint/markuplint/commit/a619a071d93566dd8aa7ab8dee2ed751c2e8756c)), closes [#3598](https://github.com/markuplint/markuplint/issues/3598) [#3189](https://github.com/markuplint/markuplint/issues/3189)
- **rules:** add #nonEmptyText matching to permitted-contents engine ([4b91cf3](https://github.com/markuplint/markuplint/commit/4b91cf37cb8d54b86e8bfe125276251f2d8cb97b))
- **rules:** add document uniqueness rules (autofocus, visible-main, charset) ([1befb20](https://github.com/markuplint/markuplint/commit/1befb2051015df7669fbd07da3fea3a0b6542a90))
- **rules:** check forbiddenAncestors in permitted-contents rule ([0633c05](https://github.com/markuplint/markuplint/commit/0633c05df91a2f51361a72efe8ebb2e604a53918))
- **rules:** check uniqueAttrs constraint in permitted-contents rule ([6b2cf6b](https://github.com/markuplint/markuplint/commit/6b2cf6b9fc7d5320543acdc9271de12e46677b9f))
- **rules:** disallow is attribute on autonomous custom elements ([ed7ec78](https://github.com/markuplint/markuplint/commit/ed7ec78c058030caacc8bd23c90c489c77c40b27))
- **rules:** enforce ARIA naming prohibition on elements without role ([f67bd5d](https://github.com/markuplint/markuplint/commit/f67bd5dcb33f28ef3daf3ecd3b5d30ad4ced7814)), closes [#3630](https://github.com/markuplint/markuplint/issues/3630)
- **rules:** implement conditional type resolution for input value ([#3598](https://github.com/markuplint/markuplint/issues/3598)) ([d478ce6](https://github.com/markuplint/markuplint/commit/d478ce669387c868dd2e4b81cad32bcccddef7f2))
- **rules:** split wai-aria into 16 granular sub-rules ([1aded91](https://github.com/markuplint/markuplint/commit/1aded912ca839a75b89d14f3ae6ba30c2701a61b)), closes [#3645](https://github.com/markuplint/markuplint/issues/3645)

# [5.0.0-rc.1](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.0...v5.0.0-rc.1) (2026-03-27)

**Note:** Version bump only for package @markuplint/rules

# [5.0.0-rc.0](https://github.com/markuplint/markuplint/compare/v5.0.0-alpha.3...v5.0.0-rc.0) (2026-03-12)

### Bug Fixes

- **rules:** update ARIA version default from 1.2 to 1.3 in schema.json ([f25185f](https://github.com/markuplint/markuplint/commit/f25185f124815a2a51666e8b326ba59baf2c8c93))
- **rules:** use forLegacyNode import for BCD to fix ERR_IMPORT_ATTRIBUTE_MISSING ([53f236e](https://github.com/markuplint/markuplint/commit/53f236e1e73d6dca569d7602a1d3e31e42bd0461)), closes [#3328](https://github.com/markuplint/markuplint/issues/3328)

# [5.0.0-alpha.3](https://github.com/markuplint/markuplint/compare/v5.0.0-alpha.2...v5.0.0-alpha.3) (2026-02-26)

### Bug Fixes

- **rules:** remove redundant untranslated message from non-existent-role ([6c002bb](https://github.com/markuplint/markuplint/commit/6c002bb03d44c9a5561c4a40840820e1ada31025))

### Features

- **rules:** add attr-order rule for attribute sorting ([993c0a5](https://github.com/markuplint/markuplint/commit/993c0a53823206dfa24ba699bffc27e25b11ab00))
- **rules:** add fix callbacks to 6 rules and extract shared helpers ([a3bf3c6](https://github.com/markuplint/markuplint/commit/a3bf3c69c028917548c2cc762e1562e8d99dbd9b))
- **rules:** add fixable flag to rule metadata ([10e3f26](https://github.com/markuplint/markuplint/commit/10e3f266a3431a0cae9eb402f02f00031421ac7b))
- **rules:** add head-element-order rule for head element sorting ([4f72f35](https://github.com/markuplint/markuplint/commit/4f72f350fe2fceafbb811e3538e771834fb87854))
- **rules:** support event name array for no-use-event-handler-attr ([5e854b2](https://github.com/markuplint/markuplint/commit/5e854b2198aff43b83fd5b8a8f93f840c50536ea))

# [5.0.0-alpha.2](https://github.com/markuplint/markuplint/compare/v5.0.0-alpha.1...v5.0.0-alpha.2) (2026-02-23)

### Features

- **rules:** add inline fix callbacks to three rules ([16f9600](https://github.com/markuplint/markuplint/commit/16f9600a1f495046541c195859e218ca6dd61eca))

# [5.0.0-alpha.1](https://github.com/markuplint/markuplint/compare/v5.0.0-alpha.0...v5.0.0-alpha.1) (2026-02-22)

- fix(rules)!: remove complementary from top-level landmark check ([4643651](https://github.com/markuplint/markuplint/commit/4643651d256276ae0473d4756e72277d59398e3d))

### BREAKING CHANGES

- The landmark-roles rule no longer checks that
  complementary landmarks are top-level. This aligns with axe-core's
  deprecation of landmark-complementary-is-top-level.

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>

# [5.0.0-alpha.0](https://github.com/markuplint/markuplint/compare/v4.14.1...v5.0.0-alpha.0) (2026-02-20)

### Bug Fixes

- **rules:** address review feedback for require-dialog-autofocus ([6fcadb2](https://github.com/markuplint/markuplint/commit/6fcadb2ab0e6a974e8ba6f644eff914a7840b8ef))
- treat orphaned end tags as bogus instead of plain text ([#1575](https://github.com/markuplint/markuplint/issues/1575)) ([557199a](https://github.com/markuplint/markuplint/commit/557199a6960ab35573a544f9a33c00e98eb9967e))

- feat(rules)!: simplify invalid-attr options and remove attrs ([3ced12d](https://github.com/markuplint/markuplint/commit/3ced12d200f12ba4c9e177c9aaca25e7e24a9151))
- feat(rules)!: add no-unsupported-features rule for browser support checks ([8525a96](https://github.com/markuplint/markuplint/commit/8525a96fb04f634820362a9a73d6541284b53686))
- feat(rules)!: change ignoreOmittedElements default to true ([5ec04a7](https://github.com/markuplint/markuplint/commit/5ec04a7d63cbf19846b42124c22653197f603a59)), closes [#3136](https://github.com/markuplint/markuplint/issues/3136)
- refactor(rules)!: replace selfClosingSolidus with tagCloseChar ([f9cd9d8](https://github.com/markuplint/markuplint/commit/f9cd9d81bfb0ba49c2578eace7b04a9a1ebdd12a))

### Features

- **html-spec:** require href or imagesrcset on link element ([e6a2631](https://github.com/markuplint/markuplint/commit/e6a26318ed8e4be9ba4e81884eb0b879a816efb5)), closes [#717](https://github.com/markuplint/markuplint/issues/717)
- **ml-spec,rules:** adopt ARIA 1.3 property names with 1.2 compat ([4f7e54d](https://github.com/markuplint/markuplint/commit/4f7e54d21593495d36e48fbe8ad27f8be85ab5ef))
- **rules:** add correct-aspect-ratio rule ([4068582](https://github.com/markuplint/markuplint/commit/40685828da697dfa8565288438a5d027dd0fae45))
- **rules:** add ignoreAttrs option to required-attr rule ([#690](https://github.com/markuplint/markuplint/issues/690)) ([fe4ce5e](https://github.com/markuplint/markuplint/commit/fe4ce5e283bc9e5284d209322dc0bbe3cbe07d55))
- **rules:** add link-types rule for rel attribute validation ([95d22a5](https://github.com/markuplint/markuplint/commit/95d22a596c1f786c385b7e99c3b818434995f4b5))
- **rules:** add redundant-accessible-name rule for detecting overridden accessible name sources ([63b89d4](https://github.com/markuplint/markuplint/commit/63b89d47bf5056f823d5b27cda4fda2b96419bb3))
- **rules:** add require-dialog-autofocus rule ([2d8d650](https://github.com/markuplint/markuplint/commit/2d8d650f8bc82e706687d292b27c310f3552b418)), closes [#689](https://github.com/markuplint/markuplint/issues/689)
- **rules:** add required context role check to wai-aria rule ([#970](https://github.com/markuplint/markuplint/issues/970)) ([1433a5a](https://github.com/markuplint/markuplint/commit/1433a5ae429aca4e7dc0a1a7f514a184eb423c03))
- **rules:** add srcset-sizes-constraint rule ([#1051](https://github.com/markuplint/markuplint/issues/1051)) ([bcc624a](https://github.com/markuplint/markuplint/commit/bcc624a3c6535ef85ad155b05d7571198983277a))
- **rules:** recognize DPub ARIA roles in wai-aria rule ([3dd32ff](https://github.com/markuplint/markuplint/commit/3dd32ffa7e5e706bad33bf9b9ff1785de8c8e630))
- **rules:** suggest similar attribute names for typos in invalid-attr rule ([337c7c5](https://github.com/markuplint/markuplint/commit/337c7c56b792cf7bc72baa3a2528f0c93892d550)), closes [#1487](https://github.com/markuplint/markuplint/issues/1487)
- **rules:** support ARIA 1.3 generic transparency in owned elements check ([c1d6991](https://github.com/markuplint/markuplint/commit/c1d6991cb197d511c5751bba183fde1208001590))
- **rules:** support source elements inside picture in correct-aspect-ratio ([3cd3dc9](https://github.com/markuplint/markuplint/commit/3cd3dc9981a04f4ff5b78b97c28cc7852d31886e))
- **rules:** use ruleCommonSettings.ariaVersion fallback in ARIA rules ([07ccd8a](https://github.com/markuplint/markuplint/commit/07ccd8acd8b9db11ccf473b419a3d01cc782e15c))

### Performance Improvements

- **rules:** fix exponential slowdown in transparent element resolution ([f657e6a](https://github.com/markuplint/markuplint/commit/f657e6a0156933c3acafb8e3975fbc31488b7cca)), closes [#3249](https://github.com/markuplint/markuplint/issues/3249)

### BREAKING CHANGES

- Remove the deprecated `attrs` option and the
  `{ type: X }` value wrapper from `invalid-attr` rule options.

* Remove `attrs` option (deprecated since v3.7.0)
* Remove `{ type: X }` wrapper; specify type strings directly
* Deprecate object format for `allowAttrs`/`disallowAttrs`
* Unify value type validation via the types API

- non-standard element/attribute detection moved from
  deprecated-element to no-unsupported-features with checkNonStandard option.
  Users of recommended preset are unaffected (auto-enabled via compat preset).
- The `ignoreOmittedElements` option in the
  `required-element` rule now defaults to `true` instead of `false`.
  Ghost (omitted) elements implicitly created by the HTML parser
  are no longer counted as satisfying the requirement by default.
  Users who relied on the previous behavior should explicitly set
  `ignoreOmittedElements: false`.
- The end-tag rule now checks tagCloseChar for
  self-closing detection instead of the removed selfClosingSolidus
  property.

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>

# [4.12.0](https://github.com/markuplint/markuplint/compare/@markuplint/rules@4.11.2...@markuplint/rules@4.12.0) (2026-02-10)

### Features

- **rules:** add ignoreOmittedElements option to required-element ([0cc879c](https://github.com/markuplint/markuplint/commit/0cc879ca175491da7eda4d6f4d0638b74fe528e5)), closes [#2066](https://github.com/markuplint/markuplint/issues/2066)
- **rules:** support Invoker Commands API in neighbor-popovers rule ([963853f](https://github.com/markuplint/markuplint/commit/963853f9f3701ab552d7d03fe5712a671c50d444)), closes [#3065](https://github.com/markuplint/markuplint/issues/3065)

## [4.11.2](https://github.com/markuplint/markuplint/compare/@markuplint/rules@4.11.1...@markuplint/rules@4.11.2) (2025-11-05)

**Note:** Version bump only for package @markuplint/rules

## [4.11.1](https://github.com/markuplint/markuplint/compare/@markuplint/rules@4.11.0...@markuplint/rules@4.11.1) (2025-08-24)

### Bug Fixes

- **rules:** handle rowspan/colspan combinations correctly in table-row-column-alignment ([5579c98](https://github.com/markuplint/markuplint/commit/5579c98995fbad02086e2c9a5470cfcee5ef9ef0))

# [4.11.0](https://github.com/markuplint/markuplint/compare/@markuplint/rules@4.10.12...@markuplint/rules@4.11.0) (2025-08-13)

### Bug Fixes

- ensure that each `clean` command correctly removes build files ([110b78e](https://github.com/markuplint/markuplint/commit/110b78e85379d29a84ca68325127344a87a570b6))

### Features

- **rules:** improve error message for multiple required attributes ([4aa4e4f](https://github.com/markuplint/markuplint/commit/4aa4e4fe54efc05edf7e9166a7fd769127b75769))

## [4.10.12](https://github.com/markuplint/markuplint/compare/@markuplint/rules@4.10.11...@markuplint/rules@4.10.12) (2025-04-13)

**Note:** Version bump only for package @markuplint/rules

## [4.10.11](https://github.com/markuplint/markuplint/compare/@markuplint/rules@4.10.10...@markuplint/rules@4.10.11) (2025-03-09)

**Note:** Version bump only for package @markuplint/rules

## [4.10.10](https://github.com/markuplint/markuplint/compare/@markuplint/rules@4.10.9...@markuplint/rules@4.10.10) (2025-02-27)

### Bug Fixes

- **html-spec:** fix required attrs and conditional attrs of the `picture` element ([60f9089](https://github.com/markuplint/markuplint/commit/60f908979238d98950a7141cf74b6925f829283e))

## [4.10.9](https://github.com/markuplint/markuplint/compare/@markuplint/rules@4.10.8...@markuplint/rules@4.10.9) (2025-02-11)

**Note:** Version bump only for package @markuplint/rules

## [4.10.8](https://github.com/markuplint/markuplint/compare/@markuplint/rules@4.10.7...@markuplint/rules@4.10.8) (2025-02-04)

### Bug Fixes

- **rules:** fix verifing pretendered label element ([9b3266a](https://github.com/markuplint/markuplint/commit/9b3266a4f08ca725586672054f1353b1c663babc)), closes [#2392](https://github.com/markuplint/markuplint/issues/2392)

## [4.10.7](https://github.com/markuplint/markuplint/compare/@markuplint/rules@4.10.6...@markuplint/rules@4.10.7) (2024-12-04)

**Note:** Version bump only for package @markuplint/rules

## [4.10.6](https://github.com/markuplint/markuplint/compare/@markuplint/rules@4.10.5...@markuplint/rules@4.10.6) (2024-11-17)

### Bug Fixes

- **rules:** change to spread syntax ([6f2688b](https://github.com/markuplint/markuplint/commit/6f2688bfd4a7f10d63f653d90bbb19463c1066fb))

## [4.10.5](https://github.com/markuplint/markuplint/compare/@markuplint/rules@4.10.4...@markuplint/rules@4.10.5) (2024-10-31)

**Note:** Version bump only for package @markuplint/rules

## [4.10.4](https://github.com/markuplint/markuplint/compare/@markuplint/rules@4.10.3...@markuplint/rules@4.10.4) (2024-10-28)

**Note:** Version bump only for package @markuplint/rules

## [4.10.3](https://github.com/markuplint/markuplint/compare/@markuplint/rules@4.10.2...@markuplint/rules@4.10.3) (2024-10-27)

**Note:** Version bump only for package @markuplint/rules

## [4.10.2](https://github.com/markuplint/markuplint/compare/@markuplint/rules@4.10.1...@markuplint/rules@4.10.2) (2024-10-15)

**Note:** Version bump only for package @markuplint/rules

## [4.10.1](https://github.com/markuplint/markuplint/compare/@markuplint/rules@4.10.0...@markuplint/rules@4.10.1) (2024-10-14)

**Note:** Version bump only for package @markuplint/rules

# [4.10.0](https://github.com/markuplint/markuplint/compare/@markuplint/rules@4.9.4...@markuplint/rules@4.10.0) (2024-09-23)

### Bug Fixes

- **rules:** excluded cases where the element is palpable from the `no-empty-palpable-content` rule ([6071c51](https://github.com/markuplint/markuplint/commit/6071c5133b7c5d52d8e052ac9f39fb5b10c38b8e))
- **rules:** fix the message of the `heading-levels` rule and add to translate in Japanese ([ec57e1e](https://github.com/markuplint/markuplint/commit/ec57e1e5ff4549ee5574928ad20fd461d87974a5))

### Features

- **types:** avoid parsing and simply accept any value when the CSS includes `var()` ([5817693](https://github.com/markuplint/markuplint/commit/5817693cfcd1a253c627db323505e4b515f69395))

## [4.9.4](https://github.com/markuplint/markuplint/compare/@markuplint/rules@4.9.3...@markuplint/rules@4.9.4) (2024-09-02)

**Note:** Version bump only for package @markuplint/rules

## [4.9.3](https://github.com/markuplint/markuplint/compare/@markuplint/rules@4.9.2...@markuplint/rules@4.9.3) (2024-06-25)

### Bug Fixes

- **ml-core:** `localName` returns lowercase when using case-sensitive parser for tag names ([b1acadd](https://github.com/markuplint/markuplint/commit/b1acaddfd6bf939ee809f6419ce85a701033ca4f))

## [4.9.2](https://github.com/markuplint/markuplint/compare/@markuplint/rules@4.9.1...@markuplint/rules@4.9.2) (2024-06-09)

### Bug Fixes

- fix to export type files ([eff4bbf](https://github.com/markuplint/markuplint/commit/eff4bbfd127574809dc5e15d7cafe87699758ee0))

## [4.9.1](https://github.com/markuplint/markuplint/compare/@markuplint/rules@4.9.0...@markuplint/rules@4.9.1) (2024-05-28)

**Note:** Version bump only for package @markuplint/rules

# [4.9.0](https://github.com/markuplint/markuplint/compare/@markuplint/rules@4.8.0...@markuplint/rules@4.9.0) (2024-05-12)

### Features

- **rules:** support directive type ([2303ca7](https://github.com/markuplint/markuplint/commit/2303ca7118d1c25b336e5fca6ebb2380b63b4b2f))

# [4.8.0](https://github.com/markuplint/markuplint/compare/@markuplint/rules@4.8.0-alpha.0...@markuplint/rules@4.8.0) (2024-05-04)

**Note:** Version bump only for package @markuplint/rules

# [4.8.0-alpha.0](https://github.com/markuplint/markuplint/compare/@markuplint/rules@4.7.0...@markuplint/rules@4.8.0-alpha.0) (2024-05-04)

### Features

- **rules:** add `no-ambiguous-navigable-target-names` rule ([742db4e](https://github.com/markuplint/markuplint/commit/742db4eb98b8f27e8a1f6a82d3b6541871e02a5c))
- **rules:** add `table-row-column-alignment` rule ([4b071f8](https://github.com/markuplint/markuplint/commit/4b071f8d7dae0f1500e1a77046b289489eb5a598))
- **rules:** apply `no-ambiguous-navigable-target-names` to build-in rules ([93d34f0](https://github.com/markuplint/markuplint/commit/93d34f0ead2624107a5b6f315af0c8bbd4f1e1ec))
- **rules:** apply `table-row-column-alignment` to build-in rules ([85de609](https://github.com/markuplint/markuplint/commit/85de6098813cd7c3167099f9e7e6250ca8324539))
