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
* **html-spec:** decide which keys of BCD are attributes before adding them ([e0f20a0](https://github.com/markuplint/markuplint/commit/e0f20a05a68bd9f9c269501d8488351462a17f56)), closes [#5326](https://github.com/markuplint/markuplint/issues/5326)
* **html-spec:** follow the specifications on none, presentation and an img with no name ([4d09184](https://github.com/markuplint/markuplint/commit/4d091844aefada417fd9ea333f8a136ee4d0e1cd))
* **html-spec:** judge a condition only by what the specification says ([d5e6a8d](https://github.com/markuplint/markuplint/commit/d5e6a8d5f56bd34445a6cc3544607de30e6f1c0f))
* **html-spec:** keep HTML out of an annotation-xml of another encoding ([b500490](https://github.com/markuplint/markuplint/commit/b500490268791618bfa97c65ec82046c136611db))
* **html-spec:** let an option anywhere in a datalist be text alone ([cba8929](https://github.com/markuplint/markuplint/commit/cba892910f63c3a326a700523c2119f99b2c7cca)), closes [#5489](https://github.com/markuplint/markuplint/issues/5489)
* **html-spec:** name aria-checked in the ARIA 1.1 row of a toggle checkbox ([6fe1b15](https://github.com/markuplint/markuplint/commit/6fe1b15d12f51a6d3294e47880f9b2f88881c627))


# [5.11.0](https://github.com/markuplint/markuplint/compare/v5.10.0...v5.11.0) (2026-12-19)

### Bug Fixes

* correct the missing value default of button[type] and track[kind], and of link ([03f99db](https://github.com/markuplint/markuplint/commit/03f99db614bf177cd0e9d33970b2e2ecfa0463eb))
* **html-spec:** allow `base[target]` without `href`, and `imagesrcset` without `imagesizes` ([4c65181](https://github.com/markuplint/markuplint/commit/4c651817508f70ab425cc462baf2ea858a5a201f)), closes [#5280](https://github.com/markuplint/markuplint/issues/5280)
* **html-spec:** decide the experimental keywords per element, and guard families of attribute names ([414ebf8](https://github.com/markuplint/markuplint/commit/414ebf811fdbe9362975fd301ecf7038276a8be4)), closes [#5161](https://github.com/markuplint/markuplint/issues/5161)
* **html-spec:** forbid aria-expanded beside commandfor only for a popover command ([d58e509](https://github.com/markuplint/markuplint/commit/d58e509fde460b966a4f523a67a005cbddcd12ef))
* **html-spec:** leave the keywords of an attribute with `deprecatedWhen` to BCD ([b43d25f](https://github.com/markuplint/markuplint/commit/b43d25f7b8632d73962fce0352c2e241f03c8a80))
* **html-spec:** read the flags of a specification apart from those of BCD when deciding keywords ([7f54b02](https://github.com/markuplint/markuplint/commit/7f54b02238e86e1341e9d4160c2cfec2289ad9a5))

### Features

* **html-spec:** add import of the module stylesheet link proposal as experimental ([4b56380](https://github.com/markuplint/markuplint/commit/4b5638040bf0a59dd8f5580a3ef33cc44d8dfbbe)), closes [whatwg/html#12860](https://github.com/whatwg/html/issues/12860)
* **html-spec:** add input[defaultindeterminate] as an experimental attribute ([cdf9235](https://github.com/markuplint/markuplint/commit/cdf92355ab99459c8961721059f09f1fd51fe9c0)), closes [#5008](https://github.com/markuplint/markuplint/issues/5008) [whatwg/html#13224](https://github.com/whatwg/html/issues/13224)
* **html-spec:** add priority and hint of the button proposal as experimental ([9b4eeaa](https://github.com/markuplint/markuplint/commit/9b4eeaa7fa3e3f3258c35a457bd3e101b6021339)), closes [whatwg/html#12615](https://github.com/whatwg/html/issues/12615)
* **html-spec:** add surfacecolor of the model element as experimental ([77ec487](https://github.com/markuplint/markuplint/commit/77ec4875cfc226669d4dc40b50cb4701bc0aea1e)), closes [#5201](https://github.com/markuplint/markuplint/issues/5201)
* **html-spec:** add the external fragment include attributes of template as experimental ([a011ed2](https://github.com/markuplint/markuplint/commit/a011ed203984220a6a49b6129f5935c887ac6fd8)), closes [#5010](https://github.com/markuplint/markuplint/issues/5010) [whatwg/html#13195](https://github.com/whatwg/html/issues/13195)
* **html-spec:** add the formatting attributes of the localized time proposal ([6f98116](https://github.com/markuplint/markuplint/commit/6f9811681d7613c7e81ef42fcf1f5a4d08f04194)), closes [whatwg/html#12591](https://github.com/whatwg/html/issues/12591)
* **html-spec:** add the markup of Declarative Overscroll Actions as experimental ([4c1e858](https://github.com/markuplint/markuplint/commit/4c1e858c65e8c8beb12f6823af7469bd8878d0e9)), closes [#5162](https://github.com/markuplint/markuplint/issues/5162)
* **html-spec:** add the markup of DOM Localization as experimental ([b749162](https://github.com/markuplint/markuplint/commit/b7491626e4f55e687b77ba27370216bd463ce00d)), closes [#5161](https://github.com/markuplint/markuplint/issues/5161) [#5161](https://github.com/markuplint/markuplint/issues/5161)
* **html-spec:** add the markup of HTML-in-Canvas ([659f7bd](https://github.com/markuplint/markuplint/commit/659f7bd93efe0912db5b42a3b5d71a4cc09d804b))
* **html-spec:** add the menu elements of the HTML Standard proposal ([78c6895](https://github.com/markuplint/markuplint/commit/78c6895e13a2feed8310a0cc4185e95d43d6d920)), closes [whatwg/html#12011](https://github.com/whatwg/html/issues/12011) [#5171](https://github.com/markuplint/markuplint/issues/5171)
* **html-spec:** add the poster element of the HTML Standard proposal ([9eb23ca](https://github.com/markuplint/markuplint/commit/9eb23cabd57d886ae338ed213f7a392207c2b89e)), closes [whatwg/html#10378](https://github.com/whatwg/html/issues/10378) [whatwg/html#12585](https://github.com/whatwg/html/issues/12585) [#5168](https://github.com/markuplint/markuplint/issues/5168)
* **html-spec:** add the toolbar element of the Open UI explainer ([53356af](https://github.com/markuplint/markuplint/commit/53356afca7b28eafe63dac88116406e4ad6543e1)), closes [whatwg/html#12255](https://github.com/whatwg/html/issues/12255) [#5163](https://github.com/markuplint/markuplint/issues/5163)
* **html-spec:** add the windowfeatures attribute of a, area and form ([9734f35](https://github.com/markuplint/markuplint/commit/9734f35c731858be765b8215d9d62693b9395ba5)), closes [whatwg/html#13245](https://github.com/whatwg/html/issues/13245) [#5011](https://github.com/markuplint/markuplint/issues/5011)
* **html-spec:** cite the pull request of the reference target of a shadow root ([7b3547b](https://github.com/markuplint/markuplint/commit/7b3547b6fa60210edb0ba3bfc26a923bae32ce50)), closes [whatwg/html#10995](https://github.com/whatwg/html/issues/10995) [#10707](https://github.com/markuplint/markuplint/issues/10707) [#5172](https://github.com/markuplint/markuplint/issues/5172)
* **html-spec:** decide the experimental keywords of an attribute by BCD ([55c4a52](https://github.com/markuplint/markuplint/commit/55c4a527601995035ebc8ae611341210c0d0ee71))
* **html-spec:** mark the proposals whose defaults are open with provisionalDefaults ([73b0f00](https://github.com/markuplint/markuplint/commit/73b0f00536fb65e3dc6af3b96dfb44e0dc1b063e))
* **html-spec:** report a hand-written experimental that BCD has ([c35c71f](https://github.com/markuplint/markuplint/commit/c35c71fc629cfe63bb13d5faef6d3fe859afd565))


# [5.10.0](https://github.com/markuplint/markuplint/compare/v5.9.0...v5.10.0) (2026-12-17)

### Bug Fixes

* **html-spec:** allow xml:lang on every SVG element and flag externalResourcesRequired obsolete ([c174950](https://github.com/markuplint/markuplint/commit/c1749502966b480b7b5ec72342a39996d3ae1a90)), closes [#5194](https://github.com/markuplint/markuplint/issues/5194) [#5195](https://github.com/markuplint/markuplint/issues/5195)
* **html-spec:** bound min by max and mark media as ignored on SVG animations ([5e41751](https://github.com/markuplint/markuplint/commit/5e417511888c4ce24fce8d379422dfb8f98be96a)), closes [#5233](https://github.com/markuplint/markuplint/issues/5233) [#5234](https://github.com/markuplint/markuplint/issues/5234)
* **html-spec:** cite each attribute's own definition ([3e16114](https://github.com/markuplint/markuplint/commit/3e1611473426bc1c6564d626335db29ee0f5f098)), closes [#5182](https://github.com/markuplint/markuplint/issues/5182)
* **html-spec:** correct edgeMode, xml:space and the SVG animation timing attributes ([37fe1a0](https://github.com/markuplint/markuplint/commit/37fe1a0b62915223656f10c954a63cecc65fd91f)), closes [#5209](https://github.com/markuplint/markuplint/issues/5209) [#5211](https://github.com/markuplint/markuplint/issues/5211) [#5210](https://github.com/markuplint/markuplint/issues/5210)
* **html-spec:** flag the svg discard element as obsolete ([162040d](https://github.com/markuplint/markuplint/commit/162040d7333ceaf38d14a3fe062e658b46d25479)), closes [#5184](https://github.com/markuplint/markuplint/issues/5184)
* **html-spec:** follow the HTML Standard for the sandbox keywords of iframe ([0a50c7d](https://github.com/markuplint/markuplint/commit/0a50c7dfa4ba110e7d5e2e8ab054a32e418dccc4)), closes [whatwg/html#7468](https://github.com/whatwg/html/issues/7468) [#5181](https://github.com/markuplint/markuplint/issues/5181)
* **html-spec:** mark actiontype and selection of maction as standard ([fa21f9d](https://github.com/markuplint/markuplint/commit/fa21f9deefd01ac6b8767e5e2c3fcd18f58c60ec)), closes [#5156](https://github.com/markuplint/markuplint/issues/5156)
* **html-spec:** match an HTML attribute to its BCD key ASCII case-insensitively ([09666ab](https://github.com/markuplint/markuplint/commit/09666ab1872bc208613e5d013899de5df49df9c8))
* **html-spec:** match the XML keyword values of SVG in their letter case ([df8fc44](https://github.com/markuplint/markuplint/commit/df8fc44a0a98dd0bdb35c2b9b4e5274359a3f2d3)), closes [#5186](https://github.com/markuplint/markuplint/issues/5186)
* **html-spec:** name the animate element of the content model of stop with the namespace separator ([7a94267](https://github.com/markuplint/markuplint/commit/7a94267b5e5b951a16e82f4a9f408369bef54eb7))

### Features

* add the onfencedtreeclick event handler attribute ([757bb3c](https://github.com/markuplint/markuplint/commit/757bb3cf9d8b882f2b5b7798e4e0d2e5e0042331))
* **html-spec:** add no-composite to feBlend ([a981f8c](https://github.com/markuplint/markuplint/commit/a981f8c1549b2bf81befbd6e2263e85a849aec10)), closes [#5154](https://github.com/markuplint/markuplint/issues/5154)
* **html-spec:** add the connectionallowlist attribute of iframe ([82d3180](https://github.com/markuplint/markuplint/commit/82d3180beb362d429f5f40d4558b0010e114ed29)), closes [#5155](https://github.com/markuplint/markuplint/issues/5155)
* **html-spec:** add the csp attribute of iframe ([ba79459](https://github.com/markuplint/markuplint/commit/ba79459ab9a4cfe9f3bc7d5b0d820f662d3810cd)), closes [#5157](https://github.com/markuplint/markuplint/issues/5157)
* **html-spec:** add the fencedframe element ([283fe91](https://github.com/markuplint/markuplint/commit/283fe91d13a108a85252d74dd8bb741a2d7e7a48)), closes [#5151](https://github.com/markuplint/markuplint/issues/5151)
* **html-spec:** add the geolocation, camera, microphone and usermedia elements ([2518b80](https://github.com/markuplint/markuplint/commit/2518b806ca842fad692c5a3ae7717c73ad884bad)), closes [#5148](https://github.com/markuplint/markuplint/issues/5148)
* **html-spec:** add the install element ([160959d](https://github.com/markuplint/markuplint/commit/160959d56fd1d355218ac53adce692a7c5356cd7)), closes [#5149](https://github.com/markuplint/markuplint/issues/5149)
* **html-spec:** add the model element ([965d918](https://github.com/markuplint/markuplint/commit/965d9181a6894b1a3ce027b8b6a73dd80e919afc)), closes [#5150](https://github.com/markuplint/markuplint/issues/5150)
* **html-spec:** add the SVG 1.1 elements that SVG 2 removed, flagged obsolete ([140928a](https://github.com/markuplint/markuplint/commit/140928ac850cc658e648aeb63b42ec3eddd74601)), closes [#5152](https://github.com/markuplint/markuplint/issues/5152)


# [5.9.0](https://github.com/markuplint/markuplint/compare/v5.8.0...v5.9.0) (2026-12-07)

### Bug Fixes

* **html-spec:** cite the maintained SVG drafts at w3c.github.io/svgwg ([7a363da](https://github.com/markuplint/markuplint/commit/7a363dab9c0a870b678dcb26b49e5b9b18df19ea)), closes [#5056](https://github.com/markuplint/markuplint/issues/5056)
* **html-spec:** flag the SVG presentation attributes and leave fill of animate to its animation ([ee8d559](https://github.com/markuplint/markuplint/commit/ee8d5598cf16d7c0eea2d9f2c2b02eaf8a613e0e)), closes [#5094](https://github.com/markuplint/markuplint/issues/5094)
* **html-spec:** follow SVG 2 where the 60 sections of the moved citations differ from the data ([beb9088](https://github.com/markuplint/markuplint/commit/beb90885c8a53e14bd9e32445878fcf56362329c)), closes [#5067](https://github.com/markuplint/markuplint/issues/5067)

### Features

* **html-spec:** add referrerpolicy to the SVG image and script elements ([35aa52c](https://github.com/markuplint/markuplint/commit/35aa52c300d8dca038505ffd0dcaaa9465dc9bce)), closes [#5045](https://github.com/markuplint/markuplint/issues/5045) [#4788](https://github.com/markuplint/markuplint/issues/4788)
* **html-spec:** align customizable select content models with HTML LS ([d9e574a](https://github.com/markuplint/markuplint/commit/d9e574a8e6739f0fc783a66574203472e093bc53))


# [5.8.0](https://github.com/markuplint/markuplint/compare/v5.7.0...v5.8.0) (2026-12-02)

**Note:** Version bump only for package @markuplint/html-spec





# [5.7.0](https://github.com/markuplint/markuplint/compare/v5.6.1...v5.7.0) (2026-11-30)

### Bug Fixes

* **html-spec:** cite the section that defines each element on the first line of its source ([56022c1](https://github.com/markuplint/markuplint/commit/56022c1e92b6ec23ef6de086f4b20d8f5557b475))
* **html-spec:** do not require aria-valuemin / aria-valuemax of separator in ARIA 1.1 ([1091f14](https://github.com/markuplint/markuplint/commit/1091f14c1641f721c27db563277bc1beae780521)), closes [#4946](https://github.com/markuplint/markuplint/issues/4946)
* **html-spec:** extract the contenteditable row of ARIA in HTML ([912988b](https://github.com/markuplint/markuplint/commit/912988b69afa31cb92b50c823e39d032269d4fa0)), closes [#3896](https://github.com/markuplint/markuplint/issues/3896)
* **html-spec:** flag async and defer of the SVG script element as non-standard ([0beb553](https://github.com/markuplint/markuplint/commit/0beb5535bf215482c1148d1f3cd5ff93ba91346d)), closes [#3961](https://github.com/markuplint/markuplint/issues/3961) [#4678](https://github.com/markuplint/markuplint/issues/4678)
* **html-spec:** follow the HTML Standard for switch, for, fetchpriority and privateToken ([ce4bfb8](https://github.com/markuplint/markuplint/commit/ce4bfb8708ede1b3d6cc1657155a4605b688675c))
* **html-spec:** give SVG and MathML elements the attributes of any element, not those of HTML ([96af7d8](https://github.com/markuplint/markuplint/commit/96af7d8ad8b67d6d03f7b155542003f31a9bf3eb))
* **html-spec:** leave an attributes value that is not an object as it is ([2c4eee6](https://github.com/markuplint/markuplint/commit/2c4eee6987dead742d913bb57792b4de5fd897a7))
* **html-spec:** make the content model of svg:script the character data that SVG 2 says ([151c032](https://github.com/markuplint/markuplint/commit/151c032acfda55c8877f3de028f5f70c654ed7dd))
* **rules:** read an escaped auto in sizes as auto and disallow auto in imagesizes ([9c89fd5](https://github.com/markuplint/markuplint/commit/9c89fd5c3536618249990975363503fcb11de0c6))

### Features

* compare the index of the HTML Standard with the data in the spec citation watch ([5bc33ce](https://github.com/markuplint/markuplint/commit/5bc33ce591cd25817cba68be2a711bbc153f5587)), closes [#4817](https://github.com/markuplint/markuplint/issues/4817)
* **html-spec:** add the customelementregistry global attribute ([032fcbe](https://github.com/markuplint/markuplint/commit/032fcbe9b24df6ac013109f8288f083f9df48f85))
* **html-spec:** add the MathML a element ([a87d565](https://github.com/markuplint/markuplint/commit/a87d5653369d9160c90d3bafdb8dda0209846fc8)), closes [#4726](https://github.com/markuplint/markuplint/issues/4726)
* **html-spec:** write the attribute names in the sources instead of taking them from MDN ([22fd97f](https://github.com/markuplint/markuplint/commit/22fd97fb2af2d928749aaa0c0770c6c175371fed)), closes [#4678](https://github.com/markuplint/markuplint/issues/4678)
* **html-spec:** write the flags of the specifications, read the others from BCD ([3d60fe2](https://github.com/markuplint/markuplint/commit/3d60fe2987c533b1051c597d1f7db6c44cd9f210))

### Performance Improvements

* **html-spec:** stop shipping the descriptions copied from MDN and the W3C ([a08a10c](https://github.com/markuplint/markuplint/commit/a08a10ce36d8052b6eada034233293de251f9b27))


## [5.6.1](https://github.com/markuplint/markuplint/compare/v5.6.0...v5.6.1) (2026-11-13)

**Note:** Version bump only for package @markuplint/html-spec





# [5.6.0](https://github.com/markuplint/markuplint/compare/v5.5.0...v5.6.0) (2026-11-12)

### Bug Fixes

* do not report an area element that has no parent node in the file ([916a166](https://github.com/markuplint/markuplint/commit/916a166916e4efd5292402abcd293927605ff799)), closes [#4528](https://github.com/markuplint/markuplint/issues/4528)


# [5.5.0](https://github.com/markuplint/markuplint/compare/v5.4.0...v5.5.0) (2026-11-10)

### Bug Fixes

* **html-spec:** accept as="text" on a modulepreload link ([7bf13ab](https://github.com/markuplint/markuplint/commit/7bf13ab3770c9e8579d758ab105fbad090734c2d)), closes [#4495](https://github.com/markuplint/markuplint/issues/4495) [#4483](https://github.com/markuplint/markuplint/issues/4483)
* **html-spec:** accept the empty string and a comma-separated email list as attribute values ([858c9a9](https://github.com/markuplint/markuplint/commit/858c9a9897ea7bb52af11a98e1735c4973674612)), closes [#4490](https://github.com/markuplint/markuplint/issues/4490)
* **html-spec:** allow script-supporting elements in table sections, colgroup and dl ([197176a](https://github.com/markuplint/markuplint/commit/197176a7aae805e2949f9b96c6a27f39d478d261)), closes [#3591](https://github.com/markuplint/markuplint/issues/3591) [#4492](https://github.com/markuplint/markuplint/issues/4492)
* **html-spec:** allow sizes="auto" on a lazily loaded img without srcset ([dd583ed](https://github.com/markuplint/markuplint/commit/dd583edf138b8940b6bcb059d48073355c636d78)), closes [#4481](https://github.com/markuplint/markuplint/issues/4481)
* **html-spec:** allow style as the first child where flow content is expected ([7e89da2](https://github.com/markuplint/markuplint/commit/7e89da2ee4d29404c165323124fdcba767dc30f6)), closes [#4475](https://github.com/markuplint/markuplint/issues/4475)
* **html-spec:** follow the canvas content model and the display size of select ([56c607a](https://github.com/markuplint/markuplint/commit/56c607aa3a87d7c6ba9d79347df4d1d005b83831))
* **html-spec:** make the content of the svg discard element zero or more ([5c2d36b](https://github.com/markuplint/markuplint/commit/5c2d36be381f01c9bfa100667375fd8d4173cd95))
* **html-spec:** scrape deprecated roles and properties regardless of the marker wording ([4d0acc2](https://github.com/markuplint/markuplint/commit/4d0acc2e233982db006c44deaad572724010dde8)), closes [#4385](https://github.com/markuplint/markuplint/issues/4385)
* **html-spec:** stop citing MDN pages that do not exist and report fetch problems ([0b8298f](https://github.com/markuplint/markuplint/commit/0b8298f6a188afa0ea660ad2d0fba01e39248c02))
* report a main element that is not hierarchically correct ([b44c936](https://github.com/markuplint/markuplint/commit/b44c936cf2e40c8142f88fe6b503af6f437cd341))


# [5.4.0](https://github.com/markuplint/markuplint/compare/v5.3.0...v5.4.0) (2026-10-29)

**Note:** Version bump only for package @markuplint/html-spec





# [5.3.0](https://github.com/markuplint/markuplint/compare/v5.2.0...v5.3.0) (2026-10-21)

### Bug Fixes

* **html-spec:** disallow the value attribute where input must omit it ([8c9a41d](https://github.com/markuplint/markuplint/commit/8c9a41d45785fe3911d6cb9fc7a81ee64e1c8c1d))
* make lint-check pass under oxfmt 0.72.0 ([7b7144f](https://github.com/markuplint/markuplint/commit/7b7144fdee46c522e54bc2af1700580f966e6121))
* make published packages loadable from require() and put types first ([723106f](https://github.com/markuplint/markuplint/commit/723106f51aac4e60dc02db2c1a894617368b0253)), closes [#4198](https://github.com/markuplint/markuplint/issues/4198)


# [5.2.0](https://github.com/markuplint/markuplint/compare/v5.1.1...v5.2.0) (2026-10-13)

**Note:** Version bump only for package @markuplint/html-spec

## [5.1.1](https://github.com/markuplint/markuplint/compare/v5.1.0...v5.1.1) (2026-10-09)

**Note:** Version bump only for package @markuplint/html-spec

# [5.1.0](https://github.com/markuplint/markuplint/compare/v5.0.1...v5.1.0) (2026-10-08)

**Note:** Version bump only for package @markuplint/html-spec

## [5.0.1](https://github.com/markuplint/markuplint/compare/v5.0.0...v5.0.1) (2026-09-22)

**Note:** Version bump only for package @markuplint/html-spec

# [5.0.0](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.7...v5.0.0) (2026-09-11)

**Note:** Version bump only for package @markuplint/html-spec

# [5.0.0-rc.7](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.6...v5.0.0-rc.7) (2026-08-31)

**Note:** Version bump only for package @markuplint/html-spec

# [5.0.0-rc.6](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.5...v5.0.0-rc.6) (2026-08-30)

**Note:** Version bump only for package @markuplint/html-spec

# [5.0.0-rc.5](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.4...v5.0.0-rc.5) (2026-08-28)

### Bug Fixes

- **html-spec:** condition link[disabled] and require title on alternate+stylesheet ([cc56f78](https://github.com/markuplint/markuplint/commit/cc56f78bef8dbc6a1d63cf8acdddab52b86fce76))
- **html-spec:** div in dl allows exactly one dt+dd group per HTML LS ([6f344bb](https://github.com/markuplint/markuplint/commit/6f344bbc72bc82dbe2d1ebf05600a5fce9838de1))
- **html-spec:** drop case-insensitive flag from input[name] isindex pattern ([6cd6173](https://github.com/markuplint/markuplint/commit/6cd617379f5c8627e3192e819cf0c9406388da0d))
- **html-spec:** enforce non-empty title on alternate stylesheet link ([380da48](https://github.com/markuplint/markuplint/commit/380da48eeda19d1d672de466e389f76c373a8848))
- **html-spec:** enforce script attr applicability table per HTML LS 4.12.1 ([5331d2c](https://github.com/markuplint/markuplint/commit/5331d2cc7bcc6e7038515487f288f9cd00478b20)), closes [#3648](https://github.com/markuplint/markuplint/issues/3648)
- **html-spec:** forbid aria-expanded / aria-pressed on summary in details ([#3927](https://github.com/markuplint/markuplint/issues/3927)) ([92efa50](https://github.com/markuplint/markuplint/commit/92efa500ff6033d0bb82f816cbc27090afb5dbfe))
- **html-spec:** forbid input[name="isindex"] ([eb770e8](https://github.com/markuplint/markuplint/commit/eb770e8057a93d8e74da29c1855fb6bdadf47852))
- **html-spec:** forbid nested svg|a per SVG2 §17.6 ([d18f1bf](https://github.com/markuplint/markuplint/commit/d18f1bf691ecab30482a9e30f52d5196367dedf4))
- **html-spec:** mark separator aria-valuenow as focusable-conditional ([386b16c](https://github.com/markuplint/markuplint/commit/386b16c82795256224da35c01b95a85dc1ea727f)), closes [#3682](https://github.com/markuplint/markuplint/issues/3682)
- **html-spec:** preserve deprecated flags dropped by MDN scrape ([#3995](https://github.com/markuplint/markuplint/issues/3995)) ([d38ebfe](https://github.com/markuplint/markuplint/commit/d38ebfe2625102ed53809302b4fc6d67c88a7a9f)), closes [#3981](https://github.com/markuplint/markuplint/issues/3981)
- **html-spec:** restore deprecated attribute flags lost to MDN's Baseline badge rename ([#4003](https://github.com/markuplint/markuplint/issues/4003)) ([c5c91b5](https://github.com/markuplint/markuplint/commit/c5c91b581606ffb02816fcd784c5b8cc9167c465)), closes [#3994](https://github.com/markuplint/markuplint/issues/3994) [#3995](https://github.com/markuplint/markuplint/issues/3995)
- **html-spec:** route media= attribute through MediaQueryList type checker ([e86d8c8](https://github.com/markuplint/markuplint/commit/e86d8c88961b4669fe36b7c306b4b0e722abcda4)), closes [#3850](https://github.com/markuplint/markuplint/issues/3850)
- **html-spec:** tighten itemref uniqueness and itemtype empty handling ([9ba05bf](https://github.com/markuplint/markuplint/commit/9ba05bff5e60df25fd2ac887f32349088e284009))
- **html-spec:** tighten MathML element content models per MathML Core ([2b1abb4](https://github.com/markuplint/markuplint/commit/2b1abb44d14015c7602d74947eb8f79dde41cf09)), closes [#3844](https://github.com/markuplint/markuplint/issues/3844)
- **html-spec:** tighten progress[value] lower bound and img[sizes]/srcset pairing ([74ac375](https://github.com/markuplint/markuplint/commit/74ac37541e24269f5ad10f740a7dc0dbe525c45c))
- **html-spec:** tighten script attribute conditions per HTML LS ([9285373](https://github.com/markuplint/markuplint/commit/92853738945f5b5a998455d48e9a0cddce07566f))
- **html-spec:** tighten source[sizes] to also require srcset ([71d3dd1](https://github.com/markuplint/markuplint/commit/71d3dd18d22a5b08e7c3ac9900d05f4c2d3af3b5))
- **html-spec:** tighten URL attribute types and required-attribute markers ([a946b43](https://github.com/markuplint/markuplint/commit/a946b433c28974db90e860dd101a5cfe016f7d1b))
- **html-spec:** video[poster] is NonEmptyURL (HTML LS §4.8.9) ([ed00089](https://github.com/markuplint/markuplint/commit/ed000898669da831b664a54e26130c57cc40db97))

### Code Refactoring

- **rules:** redesign v5 rule system — naming, splits, specConformance ([#3989](https://github.com/markuplint/markuplint/issues/3989)) ([e925565](https://github.com/markuplint/markuplint/commit/e925565ce537848d7d1573369723cbce724a841b)), closes [#4](https://github.com/markuplint/markuplint/issues/4) [#aside-conditional-role-mapping-aria-13](https://github.com/markuplint/markuplint/issues/aside-conditional-role-mapping-aria-13)

### Features

- **html-spec:** add shadowrootslotassignment + customelementregistry on template ([96df2ff](https://github.com/markuplint/markuplint/commit/96df2ffb337648ccea0e008c0ca944254e6b2007))
- **html-spec:** enforce X-UA-Compatible content="IE=edge" ([#3929](https://github.com/markuplint/markuplint/issues/3929)) ([2638fba](https://github.com/markuplint/markuplint/commit/2638fba826a489ad745ee30c4b8ed195b2362403)), closes [#3928](https://github.com/markuplint/markuplint/issues/3928) [#3928](https://github.com/markuplint/markuplint/issues/3928) [#3734](https://github.com/markuplint/markuplint/issues/3734)
- **html-spec:** forbid aria-expanded on button[popovertarget] ([3bdc265](https://github.com/markuplint/markuplint/commit/3bdc2652519ff106e8b67512bd352be1b6e8fe68)), closes [#3735](https://github.com/markuplint/markuplint/issues/3735)
- **html-spec:** forbid dir="auto" on bdo per HTML LS ([71bba9e](https://github.com/markuplint/markuplint/commit/71bba9e9f2be556ac3c256d37e035548bd3ccbd2))
- **html-spec:** harden generator validation and summarize spec changes ([2297699](https://github.com/markuplint/markuplint/commit/229769996539658d4d9a3d76a1bb60df4754490d)), closes [#3894](https://github.com/markuplint/markuplint/issues/3894) [#3897](https://github.com/markuplint/markuplint/issues/3897)
- **html-spec:** narrow del/ins datetime attribute to DateStringWithOptionalTime ([fd8848d](https://github.com/markuplint/markuplint/commit/fd8848d0bc97270ddba425faf81a110d755bd524))
- **html-spec:** require as attribute on link[rel=preload] ([3b11c49](https://github.com/markuplint/markuplint/commit/3b11c499c642af51587464fa43c0b162c50bc0ed))
- **html-spec:** require itemscope/itemtype for itemid and itemtype ([42f8fb9](https://github.com/markuplint/markuplint/commit/42f8fb9a292f491da21df63b852c5e3fd73c5c7e)), closes [#3733](https://github.com/markuplint/markuplint/issues/3733)
- **html-spec:** split meta[content] by http-equiv value ([e055f32](https://github.com/markuplint/markuplint/commit/e055f32822b86618f658971085c363d79777ce65)), closes [#3598](https://github.com/markuplint/markuplint/issues/3598) [#3734](https://github.com/markuplint/markuplint/issues/3734)
- **html-spec:** tighten input min/max + progress max value types ([3b0749d](https://github.com/markuplint/markuplint/commit/3b0749d212a651e238ac111f81740d93fe6ee5d4))
- **html-spec:** type svg:script async/defer attributes as Boolean ([#3961](https://github.com/markuplint/markuplint/issues/3961)) ([65f8a1d](https://github.com/markuplint/markuplint/commit/65f8a1da82e2c2d0ffa4ab742e792fdbfbfc2e90))
- **html-spec:** wire NonEmptyURL / AbsoluteURLOrEmpty into URL-typed attributes ([8ed5116](https://github.com/markuplint/markuplint/commit/8ed51169c688853d5bba21a0cedd82b35bc5eb96)), closes [#3868](https://github.com/markuplint/markuplint/issues/3868)
- **types:** enforce element-context autocomplete constraints (select webauthn, input[type=hidden] on/off) ([#3930](https://github.com/markuplint/markuplint/issues/3930)) ([dc51d46](https://github.com/markuplint/markuplint/commit/dc51d460731541c963c9aa8bdf407c20974dced4))
- **types:** validate CSP3 grammar for meta[content][http-equiv=content-security-policy] ([#3982](https://github.com/markuplint/markuplint/issues/3982)) ([b2d1d84](https://github.com/markuplint/markuplint/commit/b2d1d84ea92c754fe2dbf54950ae8fdb74fe51eb)), closes [#3942](https://github.com/markuplint/markuplint/issues/3942) [#3942](https://github.com/markuplint/markuplint/issues/3942) [#3942](https://github.com/markuplint/markuplint/issues/3942) [#3946](https://github.com/markuplint/markuplint/issues/3946)

### BREAKING CHANGES

- **rules:** with no alias coverage.

# [5.0.0-rc.4](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.3...v5.0.0-rc.4) (2026-04-19)

**Note:** Version bump only for package @markuplint/html-spec

# [5.0.0-rc.3](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.2...v5.0.0-rc.3) (2026-04-19)

**Note:** Version bump only for package @markuplint/html-spec

# [5.0.0-rc.2](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.1...v5.0.0-rc.2) (2026-04-15)

### Bug Fixes

- **html-spec:** add dir as required attribute for bdo element ([81a6c1f](https://github.com/markuplint/markuplint/commit/81a6c1f40630b3b9a904d380aed47042dfb90972))
- **html-spec:** change dl content model from oneOrMore to zeroOrMore groups ([e29f6e4](https://github.com/markuplint/markuplint/commit/e29f6e4beb6cee1143d2aa4f53b770d97624dd0a)), closes [#3592](https://github.com/markuplint/markuplint/issues/3592)
- **html-spec:** change optgroup label type from Any to NoEmptyAny ([c6b0e88](https://github.com/markuplint/markuplint/commit/c6b0e887cbb7576e9139a269c98b8718bcaffb18))
- **html-spec:** correct permittedRoles for input[type=button/image/reset/submit] ([054e8e2](https://github.com/markuplint/markuplint/commit/054e8e2b1ca9c1b85fa5a0bcd18f72a22669f4a5)), closes [#3588](https://github.com/markuplint/markuplint/issues/3588)
- **html-spec:** override MDN incorrect experimental flag on audio loading attribute ([09d5898](https://github.com/markuplint/markuplint/commit/09d5898256ef0880bcdce9d8a514fbcae6b4d226))
- **html-spec:** override MDN incorrect experimental flag on video loading attribute ([52def75](https://github.com/markuplint/markuplint/commit/52def759157d046cacc0660422db188e4d8da753)), closes [#3697](https://github.com/markuplint/markuplint/issues/3697)
- **html-spec:** remove global attr overrides that drop type definitions ([6ff2f0d](https://github.com/markuplint/markuplint/commit/6ff2f0d2ac8c0410b90af5e9ccb6be126ec96c39))
- **html-spec:** restore ARIA 1.3 role name extraction ([01b9ce3](https://github.com/markuplint/markuplint/commit/01b9ce350b472e9f37f04238be446c3898e317a8))

- refactor(html-spec)!: migrate spec-generator into html-spec and run via native TypeScript ([8f928cc](https://github.com/markuplint/markuplint/commit/8f928ccf17a959447f477eb4c3d0db13ab2ba730))

### Features

- **html-spec:** add conditional attribute constraints for script element ([9abbf95](https://github.com/markuplint/markuplint/commit/9abbf95c43d8bcedbfa19d0c09223a322967bc3b))
- **html-spec:** add conditional value types for input element ([#3598](https://github.com/markuplint/markuplint/issues/3598)) ([290be1c](https://github.com/markuplint/markuplint/commit/290be1cde53165f1f6165731bf2ec184b0c46b54))
- **html-spec:** add forbiddenAncestors for main, header, footer, address ([e51b745](https://github.com/markuplint/markuplint/commit/e51b745c0fd7662946b267b67f94b1bfbf95b89c))
- **html-spec:** add loading attribute type for audio and video elements ([12a03f7](https://github.com/markuplint/markuplint/commit/12a03f7252bfb8bae2bd427dbb9a553e2038ecb3)), closes [#3542](https://github.com/markuplint/markuplint/issues/3542)
- **html-spec:** add speculationrules to script type attribute enum ([3568ee6](https://github.com/markuplint/markuplint/commit/3568ee6012b3f30e3f913f346e000519939c1448))
- **html-spec:** add touch event handler attributes (ontouchstart, etc.) ([9be2b57](https://github.com/markuplint/markuplint/commit/9be2b57ea39ec33c7d3f24bca530a40b6e4d7708))
- **html-spec:** add uniqueAttrs for track default attribute ([ccafb65](https://github.com/markuplint/markuplint/commit/ccafb65fbda86e42f509566eb95798cfac271c11))
- **html-spec:** split link[as] enum by rel condition ([#3189](https://github.com/markuplint/markuplint/issues/3189)) ([6aa1fe8](https://github.com/markuplint/markuplint/commit/6aa1fe896223a3b7437e38a3c2b5092edefcd240))
- **html-spec:** use #nonEmptyText for title and option elements ([ede5d4c](https://github.com/markuplint/markuplint/commit/ede5d4c87c72b7e2e95f17799f3632eb9108feef))
- **types:** add SRIHash type for integrity attribute validation ([7672999](https://github.com/markuplint/markuplint/commit/7672999a17f7d96dc286aabfcea5cc0861b73be5))

### BREAKING CHANGES

- @markuplint/spec-generator package is removed.
  Its functionality is now internal to @markuplint/html-spec.

# [5.0.0-rc.1](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.0...v5.0.0-rc.1) (2026-03-27)

**Note:** Version bump only for package @markuplint/html-spec

# [5.0.0-rc.0](https://github.com/markuplint/markuplint/compare/v5.0.0-alpha.3...v5.0.0-rc.0) (2026-03-12)

### Features

- **html-spec:** add experimental focusgroup and focusgroupstart global attributes ([ff406f1](https://github.com/markuplint/markuplint/commit/ff406f1be43c9669e57ea0f05de161b797fc5ecc)), closes [#3384](https://github.com/markuplint/markuplint/issues/3384)

# [5.0.0-alpha.3](https://github.com/markuplint/markuplint/compare/v5.0.0-alpha.2...v5.0.0-alpha.3) (2026-02-26)

**Note:** Version bump only for package @markuplint/html-spec

# [5.0.0-alpha.2](https://github.com/markuplint/markuplint/compare/v5.0.0-alpha.1...v5.0.0-alpha.2) (2026-02-23)

### Features

- **html-spec:** add 32 MathML element specifications ([2acf2e1](https://github.com/markuplint/markuplint/commit/2acf2e1f1c6f536a6de424a6b7eb6c9b9ca2c178))

# [5.0.0-alpha.1](https://github.com/markuplint/markuplint/compare/v5.0.0-alpha.0...v5.0.0-alpha.1) (2026-02-22)

### Features

- **html-spec:** add conditional aside role mapping for ARIA 1.3 ([f3315b7](https://github.com/markuplint/markuplint/commit/f3315b7352d17308c8d6edfc0831da3cb33a0922))

# [5.0.0-alpha.0](https://github.com/markuplint/markuplint/compare/v4.14.1...v5.0.0-alpha.0) (2026-02-20)

### Bug Fixes

- **html-spec:** add aria-valuenow restrictions and missing alt fields ([b5af2b5](https://github.com/markuplint/markuplint/commit/b5af2b57238e40c4bf807fb968b4309871709046)), closes [#3214](https://github.com/markuplint/markuplint/issues/3214) [#2465](https://github.com/markuplint/markuplint/issues/2465)
- **html-spec:** add missing dpub-aria source URL to generated spec data ([0797e83](https://github.com/markuplint/markuplint/commit/0797e832a4b1c6ce80b1dc32529228db5a3e07cb))
- **html-spec:** fix optgroup selector and remove stale comment ([f6bcd7f](https://github.com/markuplint/markuplint/commit/f6bcd7f7036516e236117c34349085986efacfc3))
- **html-spec:** mark input switch attribute as non-standard ([5b28f44](https://github.com/markuplint/markuplint/commit/5b28f447b31f38420b8e0cc91827f66e0fe4331d))
- **html-spec:** update ARIA role descriptions for combobox, tab, and tabpanel ([4b8e5cc](https://github.com/markuplint/markuplint/commit/4b8e5cc69c9e2bd1c83b8dbf0a991324263a7156))
- **html-spec:** update as attribute enum values based on WHATWG spec changes ([f10bd77](https://github.com/markuplint/markuplint/commit/f10bd77e647d37b41a0ee99b1adfe4fd0cb42831)), closes [whatwg/html#10212](https://github.com/whatwg/html/issues/10212) [whatwg/html#11981](https://github.com/whatwg/html/issues/11981) [#1987](https://github.com/markuplint/markuplint/issues/1987)

### Features

- **html-spec:** add 41 DPub ARIA roles to generated spec data ([a98b9e5](https://github.com/markuplint/markuplint/commit/a98b9e53b5d96b700e66291dd643534f7df5cbaf))
- **html-spec:** require href or imagesrcset on link element ([e6a2631](https://github.com/markuplint/markuplint/commit/e6a26318ed8e4be9ba4e81884eb0b879a816efb5)), closes [#717](https://github.com/markuplint/markuplint/issues/717)

# [4.17.0](https://github.com/markuplint/markuplint/compare/@markuplint/html-spec@4.16.1...@markuplint/html-spec@4.17.0) (2026-02-10)

### Bug Fixes

- **html-spec:** add math and meter to img permitted roles ([97c9de0](https://github.com/markuplint/markuplint/commit/97c9de0596d2b9b17f91c875e853def4e45ec36b))
- **html-spec:** add permitted roles to button per html-aria ([1bcdf1b](https://github.com/markuplint/markuplint/commit/1bcdf1b2894908a4d05d80458cfb5ccbbc1029b8))
- **html-spec:** correct implicit role typo for meter element ([c7dc7c9](https://github.com/markuplint/markuplint/commit/c7dc7c9174047248f9170925b22d4fea5984b49d))
- **html-spec:** revert over-applied role description changes ([fbc8a46](https://github.com/markuplint/markuplint/commit/fbc8a46f570ccebcafda7825305285002573df31))
- **html-spec:** update html element implicit role to generic ([862a67d](https://github.com/markuplint/markuplint/commit/862a67d9283cec6854b0ab7ef678d3fa3516f3fe)), closes [w3c/aria#2504](https://github.com/w3c/aria/issues/2504) [w3c/html-aria#550](https://github.com/w3c/html-aria/issues/550)
- **spec-generator:** merge MDN data into spec-defined attributes ([ae4db37](https://github.com/markuplint/markuplint/commit/ae4db37b109bac3daed22d8ba0a147acf2d71787))

### Features

- **html-spec:** add headingoffset and headingreset attributes ([49aa8e7](https://github.com/markuplint/markuplint/commit/49aa8e72346ea61cb62db8239ef9fe99b8a4eac3)), closes [whatwg/html#11086](https://github.com/whatwg/html/issues/11086) [whatwg/html#11979](https://github.com/whatwg/html/issues/11979)
- **html-spec:** add iframe privateToken attribute ([6d6a45d](https://github.com/markuplint/markuplint/commit/6d6a45d2615f95b964e479c26e13ed3904ecfeb8))
- **html-spec:** add input switch attribute ([3f77351](https://github.com/markuplint/markuplint/commit/3f773515c12349b88524991ddbefc8bd7206a2c9))
- **html-spec:** add interestfor attribute (Interest Invokers API) ([1230b8b](https://github.com/markuplint/markuplint/commit/1230b8be720a78d615c1d5ca5873e6c725e6bb92))
- **html-spec:** add request-close to button command attribute ([46c6093](https://github.com/markuplint/markuplint/commit/46c60938ceb37f094ab58ff034d01d4489c1ffa6))
- **html-spec:** add svg:switch requiredExtensions and systemLanguage attributes ([481a836](https://github.com/markuplint/markuplint/commit/481a83693ccfc6b7147783c9d841ea2d96fadfef))
- **html-spec:** add template shadowrootreferencetarget attribute ([dd78b8a](https://github.com/markuplint/markuplint/commit/dd78b8a75e4a034555741b4595c95cb535370ad0))
- **html-spec:** deprecate attributionsrc attribute ([e12cf46](https://github.com/markuplint/markuplint/commit/e12cf4625e778e9e64ba6aef08b0e7c5b18b8c29))
- **html-spec:** deprecate browsingtopics attribute on iframe ([27f54cf](https://github.com/markuplint/markuplint/commit/27f54cf3d349089ef2a972d14a386bfd9b2909c9))
- **html-spec:** update scrollbar aria-controls from required to inherited ([14aeec5](https://github.com/markuplint/markuplint/commit/14aeec5e4e01ef32ba147a9ff49a5d5c44558901))

## [4.16.1](https://github.com/markuplint/markuplint/compare/@markuplint/html-spec@4.16.0...@markuplint/html-spec@4.16.1) (2025-11-05)

**Note:** Version bump only for package @markuplint/html-spec

# [4.16.0](https://github.com/markuplint/markuplint/compare/@markuplint/html-spec@4.15.0...@markuplint/html-spec@4.16.0) (2025-08-24)

### Features

- **html-spec:** implement link type definitions for rel attributes ([0bfa05f](https://github.com/markuplint/markuplint/commit/0bfa05fa39fbcff99e237eb628e89ea2090abd92))
- **html-spec:** update element references for new MDN URL structure ([452eebb](https://github.com/markuplint/markuplint/commit/452eebb9a4e7d75aca9ff15ee023935206ae237e))

# [4.15.0](https://github.com/markuplint/markuplint/compare/@markuplint/html-spec@4.14.2...@markuplint/html-spec@4.15.0) (2025-08-13)

### Bug Fixes

- **html-spec:** format attribute value types with proper spacing ([b726ab9](https://github.com/markuplint/markuplint/commit/b726ab97faeee186e0f05f6690de338d7182a060))
- **html-spec:** update img src/srcset attributes to be mutually required ([1a9a611](https://github.com/markuplint/markuplint/commit/1a9a61102468407ef254e970c2903a69d9ec6465))

### Features

- **html-spec:** add compact attribute to dl element ([936aa24](https://github.com/markuplint/markuplint/commit/936aa24ebc4f1e6122a167466ccd4c63025e8ca2))
- **html-spec:** add compact attribute to menu element ([d4c16f8](https://github.com/markuplint/markuplint/commit/d4c16f89fe1f3a8acb08e3e83cb23e260c017ec6))
- **html-spec:** add compact attribute to ol element ([a19785b](https://github.com/markuplint/markuplint/commit/a19785b2af45b6ceb65a66b8ef1162b385b15684))
- **html-spec:** add fetchpriority attribute to SVG script element ([2669d23](https://github.com/markuplint/markuplint/commit/2669d238e0496c5c57b2ca9182685db420312103))
- **html-spec:** add mask-type attribute to SVG mask element ([9e27e27](https://github.com/markuplint/markuplint/commit/9e27e27eae2166e99cb124725a299c317a1736d9))
- **html-spec:** remove form attribute from meter element ([1cee2cb](https://github.com/markuplint/markuplint/commit/1cee2cb54f18e38c8ec652ddfd5f382e757eb1b4))
- **html-spec:** remove the `cursor` SVG element ([43d224f](https://github.com/markuplint/markuplint/commit/43d224f598a0735da95f5754bb1c5577eb091b2a))
- **html-spec:** remove the `khern` SVG element ([4c05a01](https://github.com/markuplint/markuplint/commit/4c05a010f33100d912d851731eb689b938b0be99))
- **html-spec:** remove the `missing` SVG element ([c66f316](https://github.com/markuplint/markuplint/commit/c66f316210e0fc185be8c1fe3d33798ed0492b4d))
- **html-spec:** remove the `tref` SVG element ([520c81f](https://github.com/markuplint/markuplint/commit/520c81f4e391486feea574e99e163faf3b129601))
- **html-spec:** remove the `vkern` SVG element ([aadd4cc](https://github.com/markuplint/markuplint/commit/aadd4cc91bb6622c64bcb1b1d5beff9759bdbbb6))
- **html-spec:** update accessibleNameRequired for specific roles ([4e79515](https://github.com/markuplint/markuplint/commit/4e79515a86bd488cb2a8156ad11fcb9a9967453e))
- **html-spec:** update descriptions for specific roles ([f018270](https://github.com/markuplint/markuplint/commit/f018270b0d3a301899a7a66c22d4c7ed9c1199fe))
- **html-spec:** update tree role required owned elements based on ARIA spec change ([0e681bb](https://github.com/markuplint/markuplint/commit/0e681bb686869c01e33a67dd65445ff4dc0c1b1c))

## [4.14.2](https://github.com/markuplint/markuplint/compare/@markuplint/html-spec@4.14.1...@markuplint/html-spec@4.14.2) (2025-04-13)

**Note:** Version bump only for package @markuplint/html-spec

## [4.14.1](https://github.com/markuplint/markuplint/compare/@markuplint/html-spec@4.14.0...@markuplint/html-spec@4.14.1) (2025-03-09)

**Note:** Version bump only for package @markuplint/html-spec

# [4.14.0](https://github.com/markuplint/markuplint/compare/@markuplint/html-spec@4.13.0...@markuplint/html-spec@4.14.0) (2025-02-27)

### Bug Fixes

- **html-spec:** apply missing flag removal for Invoker Commands API ([98a196d](https://github.com/markuplint/markuplint/commit/98a196d99b6b9e84f46716c760523040b657e98b))
- **html-spec:** fix required attrs and conditional attrs of the `picture` element ([60f9089](https://github.com/markuplint/markuplint/commit/60f908979238d98950a7141cf74b6925f829283e))

### Features

- **html-spec:** remove experimental flag for Invoker Commands API ([8df79ab](https://github.com/markuplint/markuplint/commit/8df79ab42d2c0a6eb6708ac8a50786aad6f630b6))

# [4.13.0](https://github.com/markuplint/markuplint/compare/@markuplint/html-spec@4.12.0...@markuplint/html-spec@4.13.0) (2025-02-11)

### Features

- **html-spec:** add the ARIA roles `sectionheader` and `sectionfooter` ([53bdf8e](https://github.com/markuplint/markuplint/commit/53bdf8e77642b352af5d05a476c9a32e7d2fcce0))
- **html-spec:** remove the `portal` HTML element https://github.com/mdn/content/pull/37880 ([0711113](https://github.com/markuplint/markuplint/commit/0711113d5ec5dc0a66374c364ed071c53a212150))
- **html-spec:** remove the SVG elements `font`, `glyph`, and `glyphRef` ([d6e69bd](https://github.com/markuplint/markuplint/commit/d6e69bd9755d195a008b0ccd34d3c28f59b17f69))

# [4.12.0](https://github.com/markuplint/markuplint/compare/@markuplint/html-spec@4.11.1...@markuplint/html-spec@4.12.0) (2025-02-04)

### Features

- **html-spec:** add the `closedby` attr to the `dialog` element ([6f4812f](https://github.com/markuplint/markuplint/commit/6f4812f50829d21d6c1ffdcebdd2595b74180728))
- **html-spec:** add the `hint` enum value to the `popover` attribute ([1de0000](https://github.com/markuplint/markuplint/commit/1de00003160c9271ab9805bb4c6d0253b3d1f515))

## [4.11.1](https://github.com/markuplint/markuplint/compare/@markuplint/html-spec@4.11.0...@markuplint/html-spec@4.11.1) (2024-12-04)

**Note:** Version bump only for package @markuplint/html-spec

# [4.11.0](https://github.com/markuplint/markuplint/compare/@markuplint/html-spec@4.10.2...@markuplint/html-spec@4.11.0) (2024-11-17)

### Features

- **html-spec:** add `command` and `commandfor` attributes with the `command` event ([19142ab](https://github.com/markuplint/markuplint/commit/19142abe2dbefdf9b333ea43001f7492793cf93e))
- **html-spec:** remove `nonStandard` flag from the deprecated `type` attr of the `li` element ([a28cd02](https://github.com/markuplint/markuplint/commit/a28cd02fc870f155eaad6240a310aeb410b55e30))

## [4.10.2](https://github.com/markuplint/markuplint/compare/@markuplint/html-spec@4.10.1...@markuplint/html-spec@4.10.2) (2024-10-31)

**Note:** Version bump only for package @markuplint/html-spec

## [4.10.1](https://github.com/markuplint/markuplint/compare/@markuplint/html-spec@4.10.0...@markuplint/html-spec@4.10.1) (2024-10-28)

**Note:** Version bump only for package @markuplint/html-spec

# [4.10.0](https://github.com/markuplint/markuplint/compare/@markuplint/html-spec@4.9.3...@markuplint/html-spec@4.10.0) (2024-10-27)

### Features

- **html-spec:** add the `alpha` attr to `<input type=color>` ([fd877fc](https://github.com/markuplint/markuplint/commit/fd877fc5213212e266068488bdf6d18d6d356574))
- **html-spec:** add the `autocorrect` global attribute ([8035fbd](https://github.com/markuplint/markuplint/commit/8035fbd183c3eb1ab722eb7093a8e5916cf4ba25))
- **html-spec:** add the `colorspace` attr to `<input type=color>` ([93b8c2b](https://github.com/markuplint/markuplint/commit/93b8c2b53d59f27bb608e31e49ae3c4b315579ae))

## [4.9.3](https://github.com/markuplint/markuplint/compare/@markuplint/html-spec@4.9.2...@markuplint/html-spec@4.9.3) (2024-10-15)

**Note:** Version bump only for package @markuplint/html-spec

## [4.9.2](https://github.com/markuplint/markuplint/compare/@markuplint/html-spec@4.9.1...@markuplint/html-spec@4.9.2) (2024-10-14)

**Note:** Version bump only for package @markuplint/html-spec

## [4.9.1](https://github.com/markuplint/markuplint/compare/@markuplint/html-spec@4.9.0...@markuplint/html-spec@4.9.1) (2024-09-23)

**Note:** Version bump only for package @markuplint/html-spec

# [4.9.0](https://github.com/markuplint/markuplint/compare/@markuplint/html-spec@4.8.2...@markuplint/html-spec@4.9.0) (2024-09-02)

### Features

- **html-spec:** add the `attributionsrc` attr as experimental to `a`, `img`, and `script` elements ([2f44802](https://github.com/markuplint/markuplint/commit/2f44802264e3b51fa8f264536637bf419c86ca05))
- **html-spec:** remove `onredo` and `onundo` attributes from the `body` element ([b428fb5](https://github.com/markuplint/markuplint/commit/b428fb5fcd3e0e28d9ed85eb93cf6aad7f081942))
- **html-spec:** remove attributes from the obsolete `menuitem` element ([32d8c41](https://github.com/markuplint/markuplint/commit/32d8c415b03fbe68d5513d16fcaebf7318d289bf))
- **html-spec:** remove the `cols` attribute from the `pre` element ([7605d7d](https://github.com/markuplint/markuplint/commit/7605d7db3c9dd40e190b37580d6fb53c75cff692))
- **html-spec:** remove the `manifest` attribute from the `html` element ([5954a44](https://github.com/markuplint/markuplint/commit/5954a4490018d178ae71324badfcf1a352d9b07f))
- **html-spec:** remove the `methods` attribute from the `link` element ([481a9b4](https://github.com/markuplint/markuplint/commit/481a9b49bef3f5b5546f569c24dd956b5a3dcd54))

## [4.8.2](https://github.com/markuplint/markuplint/compare/@markuplint/html-spec@4.8.1...@markuplint/html-spec@4.8.2) (2024-06-25)

### Bug Fixes

- **html-spec:** update content model for div element within dl element ([9d5ba90](https://github.com/markuplint/markuplint/commit/9d5ba90f0704748513bd257aab74584ff3cdaef3))

## [4.8.1](https://github.com/markuplint/markuplint/compare/@markuplint/html-spec@4.8.0...@markuplint/html-spec@4.8.1) (2024-06-09)

**Note:** Version bump only for package @markuplint/html-spec

# [4.8.0](https://github.com/markuplint/markuplint/compare/@markuplint/html-spec@4.7.2...@markuplint/html-spec@4.8.0) (2024-05-28)

### Features

- **html-spec:** add the new `shadowrootserializable` attribute to the `template` element ([0ffbace](https://github.com/markuplint/markuplint/commit/0ffbace70332dfc7394bdb79c58abf1695c7fe5b))
- **html-spec:** exports JSON directly ([38489bb](https://github.com/markuplint/markuplint/commit/38489bbac006ecdfd5af6a4a55db5fb46c281202))

## [4.7.2](https://github.com/markuplint/markuplint/compare/@markuplint/html-spec@4.7.1...@markuplint/html-spec@4.7.2) (2024-05-12)

**Note:** Version bump only for package @markuplint/html-spec

## [4.7.1](https://github.com/markuplint/markuplint/compare/@markuplint/html-spec@4.7.1-alpha.0...@markuplint/html-spec@4.7.1) (2024-05-04)

**Note:** Version bump only for package @markuplint/html-spec

## [4.7.1-alpha.0](https://github.com/markuplint/markuplint/compare/@markuplint/html-spec@4.7.0...@markuplint/html-spec@4.7.1-alpha.0) (2024-05-04)

**Note:** Version bump only for package @markuplint/html-spec
