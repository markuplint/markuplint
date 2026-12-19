# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

# [5.11.0](https://github.com/markuplint/markuplint/compare/v5.10.0...v5.11.0) (2026-12-19)

### Bug Fixes

* **astro-parser:** render autolocate and watch literals as Astro does ([8d45241](https://github.com/markuplint/markuplint/commit/8d45241604e7fc5c0aebd7633f7d2cd5b17b839a))
* correct the missing value default of button[type] and track[kind], and of link ([03f99db](https://github.com/markuplint/markuplint/commit/03f99db614bf177cd0e9d33970b2e2ecfa0463eb))
* **html-spec:** allow `base[target]` without `href`, and `imagesrcset` without `imagesizes` ([4c65181](https://github.com/markuplint/markuplint/commit/4c651817508f70ab425cc462baf2ea858a5a201f)), closes [#5280](https://github.com/markuplint/markuplint/issues/5280)
* **html-spec:** decide the experimental keywords per element, and guard families of attribute names ([414ebf8](https://github.com/markuplint/markuplint/commit/414ebf811fdbe9362975fd301ecf7038276a8be4)), closes [#5161](https://github.com/markuplint/markuplint/issues/5161)
* **html-spec:** forbid aria-expanded beside commandfor only for a popover command ([d58e509](https://github.com/markuplint/markuplint/commit/d58e509fde460b966a4f523a67a005cbddcd12ef))
* **html-spec:** leave the keywords of an attribute with `deprecatedWhen` to BCD ([b43d25f](https://github.com/markuplint/markuplint/commit/b43d25f7b8632d73962fce0352c2e241f03c8a80))
* **html-spec:** read the flags of a specification apart from those of BCD when deciding keywords ([7f54b02](https://github.com/markuplint/markuplint/commit/7f54b02238e86e1341e9d4160c2cfec2289ad9a5))
* **ml-core:** forward a reference only to the element the shadow root finds ([07b2c11](https://github.com/markuplint/markuplint/commit/07b2c11b3d16e7cf12b99963bdc15dcd1f61ddb0)), closes [#5172](https://github.com/markuplint/markuplint/issues/5172)
* **ml-spec:** expose the HTML attribute over its aria-* attribute where HTML-AAM says so ([874af8b](https://github.com/markuplint/markuplint/commit/874af8bb46158cd3b84de2542464192bd0939a6f))
* **ml-spec:** read an ARIA condition the markup leaves undecided only where it can apply ([a0acada](https://github.com/markuplint/markuplint/commit/a0acadaacae297e905e706f77e8994781eefefc4))
* **ml-spec:** read each undecided ARIA condition on its own for required states ([8c42bbd](https://github.com/markuplint/markuplint/commit/8c42bbd09f6deedb2829abbf7c46defa3940385e))
* **ml-spec:** require the role name where the required state reads a native state ([70c02e0](https://github.com/markuplint/markuplint/commit/70c02e02b81dc2e12cc3b3f73f4b17aefaadc983))
* **rules:** accept `*` in the attribute name of an `ignoreFeatures` key again ([aa55370](https://github.com/markuplint/markuplint/commit/aa55370e8d3f0050559b9fb5aa64eea686fbd5db))
* **rules:** ask for imagesizes beside a width-descriptor imagesrcset only ([0a1f756](https://github.com/markuplint/markuplint/commit/0a1f756652fae0c83351d6ecacead74d2f8b8cd9)), closes [#5280](https://github.com/markuplint/markuplint/issues/5280)
* **rules:** count the legend of a toolbar as an accessible name source ([c145107](https://github.com/markuplint/markuplint/commit/c145107a6412288aaa4b0e33e5d82a128397164b)), closes [#5163](https://github.com/markuplint/markuplint/issues/5163)
* **rules:** judge a reference to a host by the element its reference target names ([26dc9a6](https://github.com/markuplint/markuplint/commit/26dc9a61f07abb4c33e4a57eb29741d5531c7590)), closes [whatwg/html#10995](https://github.com/whatwg/html/issues/10995) [#5172](https://github.com/markuplint/markuplint/issues/5172)
* **rules:** keep the checks that hold where the labeled control is not known ([3d8fa94](https://github.com/markuplint/markuplint/commit/3d8fa947463bb65a32fb3314afd991708cff9867)), closes [#5172](https://github.com/markuplint/markuplint/issues/5172)
* **rules:** read only the first legend in no-redundant-accessible-name ([4a1cc13](https://github.com/markuplint/markuplint/commit/4a1cc1312dbd73ffc8f1b5f489a6083a45893573)), closes [#5168](https://github.com/markuplint/markuplint/issues/5168)
* **rules:** read the condition and the openness of the values in no-default-value ([3361fe5](https://github.com/markuplint/markuplint/commit/3361fe59c782f866ede283d2687a11d7882ec420)), closes [#5309](https://github.com/markuplint/markuplint/issues/5309) [#5308](https://github.com/markuplint/markuplint/issues/5308)
* **rules:** test aria-expanded beside a command with no popover mapping ([37e6c1e](https://github.com/markuplint/markuplint/commit/37e6c1e1bb9015d54f40b5ed437cd0d4ced38552))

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
* **ml-core:** add the reference target of a declarative shadow root ([bfb39c2](https://github.com/markuplint/markuplint/commit/bfb39c2a732cdc0bc3c14a9452f2120118ebb80f)), closes [whatwg/html#10995](https://github.com/whatwg/html/issues/10995) [#5172](https://github.com/markuplint/markuplint/issues/5172)
* **ml-core:** export mayBeAbsentWith ([5a26ccd](https://github.com/markuplint/markuplint/commit/5a26ccd5031e4b36c84ed5ad29ef41cd28c4915b)), closes [#5168](https://github.com/markuplint/markuplint/issues/5168)
* **ml-spec:** accept a family of attribute names and an empty keyword list in the attribute schema ([2f9f97e](https://github.com/markuplint/markuplint/commit/2f9f97e534418fc18be0c4f4de4802332ef82f34)), closes [#5161](https://github.com/markuplint/markuplint/issues/5161)
* **ml-spec:** add `msg` and `msg-*` of DOM Localization to the HTML global attributes ([b786462](https://github.com/markuplint/markuplint/commit/b786462f4be3ae5ece502bbf07a46f242da1b68b))
* **ml-spec:** add drawable to the global attributes ([e27bbb6](https://github.com/markuplint/markuplint/commit/e27bbb6ee89ebba6801b0815f2d6e2122aaff1a9)), closes [#5173](https://github.com/markuplint/markuplint/issues/5173)
* **ml-spec:** add experimentalValues and experimentalTokens to the attribute spec ([42129ac](https://github.com/markuplint/markuplint/commit/42129ac2dabbc50d18a1f60d4171f68fb89077c5)), closes [#5161](https://github.com/markuplint/markuplint/issues/5161) [#5162](https://github.com/markuplint/markuplint/issues/5162)
* **ml-spec:** add overscrollcontainer and overscrollarea to the global attributes ([bd58c70](https://github.com/markuplint/markuplint/commit/bd58c70005f897ef29e89714393a4bc89cf889c5)), closes [#5162](https://github.com/markuplint/markuplint/issues/5162)
* **ml-spec:** give a checkbox with defaultindeterminate aria-checked="mixed" ([4be2b91](https://github.com/markuplint/markuplint/commit/4be2b9162750902b81c48de5740cff022b423e4b)), closes [#5008](https://github.com/markuplint/markuplint/issues/5008) [whatwg/html#13224](https://github.com/whatwg/html/issues/13224)
* **ml-spec:** name a toolbar from its first child legend ([d0694cd](https://github.com/markuplint/markuplint/commit/d0694cd29deb7b8aebdf08e369ce6501c4f252f0)), closes [#5163](https://github.com/markuplint/markuplint/issues/5163)
* render a defaultchecked literal as each framework does ([4fd12e2](https://github.com/markuplint/markuplint/commit/4fd12e2d4f5845caa75fab67a92e887cf7a32ce9)), closes [#5171](https://github.com/markuplint/markuplint/issues/5171)
* render a defaultindeterminate literal as each framework does ([b8fce9c](https://github.com/markuplint/markuplint/commit/b8fce9c879352ca2241a7717a4b0a9681fcff489))
* render a drawable literal as each framework does ([4dff3d7](https://github.com/markuplint/markuplint/commit/4dff3d7f5d8e55cecfa94602a9714f3b3f8c81d5))
* **rules:** match families of attribute names (`msg-*`) in the attribute lookup and ignoreFeatures ([172f3fa](https://github.com/markuplint/markuplint/commit/172f3fab5acf177ddb90de9b4846f2aed309e242)), closes [#5161](https://github.com/markuplint/markuplint/issues/5161)
* **rules:** read DOM Localization, and only the requiredEither alternatives that apply ([bef44ee](https://github.com/markuplint/markuplint/commit/bef44ee5e8ed50976e49c4a78e69a00c24b0053e))
* **rules:** report experimental keywords in no-experimental-features ([3899c0a](https://github.com/markuplint/markuplint/commit/3899c0a2d4e5e08e29e106d0ba5fbb396480841c)), closes [#5161](https://github.com/markuplint/markuplint/issues/5161) [#5162](https://github.com/markuplint/markuplint/issues/5162)
* **rules:** report the keyword of an enumerated attribute's missing value default ([1c5476e](https://github.com/markuplint/markuplint/commit/1c5476e0552c71ef8b494b2a2bef71165cddd8f5)), closes [#5285](https://github.com/markuplint/markuplint/issues/5285)
* **types:** accept the link type `messages` of DOM Localization on `link` ([d8d1a31](https://github.com/markuplint/markuplint/commit/d8d1a31e9d14333ae3edaa461c1eb543b9828753)), closes [#5161](https://github.com/markuplint/markuplint/issues/5161)


# [5.10.0](https://github.com/markuplint/markuplint/compare/v5.9.0...v5.10.0) (2026-12-17)

### Bug Fixes

* **alpine-spec:** render autolocate and watch as Alpine does ([9354bc7](https://github.com/markuplint/markuplint/commit/9354bc76854775c9c6696f312ce21df748d57ad4))
* **github:** close a nothing-model element that the parser does not treat as void ([5232b95](https://github.com/markuplint/markuplint/commit/5232b95b829f03ac9f23483fac9987d428dbf307))
* **html-parser:** read the content of <template for> in the namespace it patches into ([8542de7](https://github.com/markuplint/markuplint/commit/8542de73b439ee1e1f26bb7d861eed8a3a5f4e57))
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
* **ml-core:** do not take the props of a component with `as` for attributes of its element ([a4ce691](https://github.com/markuplint/markuplint/commit/a4ce69199bf5613f498fe687b8c8bbddbb67013f)), closes [#5238](https://github.com/markuplint/markuplint/issues/5238)
* **ml-core:** keep `as` out of the attributes and answer a selector that the markup does not decide ([a1cf2f0](https://github.com/markuplint/markuplint/commit/a1cf2f06a251802e100e9ee5682c5e78e5c45a87)), closes [#5248](https://github.com/markuplint/markuplint/issues/5248)
* **ml-core:** read the literal of an attribute that is the value of its potential name ([5421a47](https://github.com/markuplint/markuplint/commit/5421a47a2e2161193b506825c5cb27d595262527))
* **ml-spec:** give install the accessible name of the user agent ([98b1f92](https://github.com/markuplint/markuplint/commit/98b1f9232a387152e462c1c2019ea10cbb6170e6))
* **ml-spec:** treat fencedframe as an element with the nothing content model ([2327cf8](https://github.com/markuplint/markuplint/commit/2327cf8313f47162935c57f2b3c57c661e9c5640))
* **parser-utils:** parse each document from a clean state and read an unreadable tag as text ([63c0c81](https://github.com/markuplint/markuplint/commit/63c0c81096324e88e54cdea0c900c72c904c4f5a))
* **pug-parser:** read a quoted attribute name and an unescaped value as the attribute they are ([a2f9421](https://github.com/markuplint/markuplint/commit/a2f9421bc5cba51c1956bd871500b5705a16862a))
* **react-spec:** render autolocate and watch as React does ([7d9f961](https://github.com/markuplint/markuplint/commit/7d9f9618f85174755b631e2bd9c19b9775f54c03))
* **rules:** capitalize the following sentences of a value message and skip selectedcontent ([8aa722e](https://github.com/markuplint/markuplint/commit/8aa722e12be0682b1407cdfb808b27b27ccac306)), closes [#5189](https://github.com/markuplint/markuplint/issues/5189) [#5177](https://github.com/markuplint/markuplint/issues/5177)
* **rules:** compare a value with the default in its type's letter case ([ff897e3](https://github.com/markuplint/markuplint/commit/ff897e3ddabd4a0892d7c227a20ce9910f733962))
* **rules:** do not count the content of install as a name in no-redundant-accessible-name ([76fe18b](https://github.com/markuplint/markuplint/commit/76fe18b6287bd70088900565fa9d7d4ff1143c13))
* **rules:** do not judge the props of a component with `as` against the element ([12f0b4a](https://github.com/markuplint/markuplint/commit/12f0b4aec70c5deaf305d56848bde5728a61ef06))
* **rules:** do not report on what the markup does not decide ([37db283](https://github.com/markuplint/markuplint/commit/37db2832236436806291be451036c5b891b1147f)), closes [#5239](https://github.com/markuplint/markuplint/issues/5239)
* **rules:** let install be empty in no-empty-palpable-content ([63f3590](https://github.com/markuplint/markuplint/commit/63f3590cd2cbe5319c9864ed41388e3ff9c87322))
* **rules:** let model be empty in no-empty-palpable-content ([e08fe55](https://github.com/markuplint/markuplint/commit/e08fe5511f298585130aa69bf65861723420f867))
* **rules:** let the capability elements be empty in no-empty-palpable-content ([36e0347](https://github.com/markuplint/markuplint/commit/36e0347a8b5ba6c01b268d985ae295d2f27163d3))
* satisfy oxlint 1.97 no-unreadable-array-destructuring rule ([815d2c1](https://github.com/markuplint/markuplint/commit/815d2c13ba22066ad4a46c282c43e0853bfbeaa1))
* **selector:** do not read the code of a dynamic attribute value as its value ([069d16f](https://github.com/markuplint/markuplint/commit/069d16f84a8fe7d00b05ce717c01fe3a903debca))
* **svelte-spec:** render autolocate and watch as Svelte does ([e20de29](https://github.com/markuplint/markuplint/commit/e20de29cace2d7850a13b812edcd414aa3471743))
* **types:** check a meta CSP as one policy without the directives HTML disallows ([3c6d206](https://github.com/markuplint/markuplint/commit/3c6d206e7268f85bf09ae0eea59f6d9160bb8ef1))
* **types:** report an empty NonEmptyURL as empty ([f124ced](https://github.com/markuplint/markuplint/commit/f124ced5f596071be8f1cfb253d1ab4d5c432a65))
* **vue-spec:** render autolocate and watch as Vue does ([1df22d8](https://github.com/markuplint/markuplint/commit/1df22d8d8b6aa42d33f201d8c24e7a16646ca54a))

### Features

* add the onfencedtreeclick event handler attribute ([757bb3c](https://github.com/markuplint/markuplint/commit/757bb3cf9d8b882f2b5b7798e4e0d2e5e0042331))
* **github:** leave the HTML elements that another specification defines out of the index comparison ([4c95a4d](https://github.com/markuplint/markuplint/commit/4c95a4d3423e1a467246ed227d750c32edd39569))
* **github:** read a ReSpec source that is served unrendered through the W3C spec generator ([f5b7f95](https://github.com/markuplint/markuplint/commit/f5b7f95ed4f2073c356c80a55109efaee5840331))
* **github:** report catalog gaps and untracked proposals in the spec watch ([d60d1de](https://github.com/markuplint/markuplint/commit/d60d1de4a791d4e446d20fcec87d0e752eb1a0f5))
* **github:** report the spec watch in one Issue instead of bot pull requests ([c07cd6a](https://github.com/markuplint/markuplint/commit/c07cd6ae8a08627f91736e736b9c8289c3a4089e))
* **github:** watch the Immersive Web CG drafts and the W3C document kinds ([f810c39](https://github.com/markuplint/markuplint/commit/f810c39610eff68a001683b80bd1c99a7acb6d27))
* **html-spec:** add no-composite to feBlend ([a981f8c](https://github.com/markuplint/markuplint/commit/a981f8c1549b2bf81befbd6e2263e85a849aec10)), closes [#5154](https://github.com/markuplint/markuplint/issues/5154)
* **html-spec:** add the connectionallowlist attribute of iframe ([82d3180](https://github.com/markuplint/markuplint/commit/82d3180beb362d429f5f40d4558b0010e114ed29)), closes [#5155](https://github.com/markuplint/markuplint/issues/5155)
* **html-spec:** add the csp attribute of iframe ([ba79459](https://github.com/markuplint/markuplint/commit/ba79459ab9a4cfe9f3bc7d5b0d820f662d3810cd)), closes [#5157](https://github.com/markuplint/markuplint/issues/5157)
* **html-spec:** add the fencedframe element ([283fe91](https://github.com/markuplint/markuplint/commit/283fe91d13a108a85252d74dd8bb741a2d7e7a48)), closes [#5151](https://github.com/markuplint/markuplint/issues/5151)
* **html-spec:** add the geolocation, camera, microphone and usermedia elements ([2518b80](https://github.com/markuplint/markuplint/commit/2518b806ca842fad692c5a3ae7717c73ad884bad)), closes [#5148](https://github.com/markuplint/markuplint/issues/5148)
* **html-spec:** add the install element ([160959d](https://github.com/markuplint/markuplint/commit/160959d56fd1d355218ac53adce692a7c5356cd7)), closes [#5149](https://github.com/markuplint/markuplint/issues/5149)
* **html-spec:** add the model element ([965d918](https://github.com/markuplint/markuplint/commit/965d9181a6894b1a3ce027b8b6a73dd80e919afc)), closes [#5150](https://github.com/markuplint/markuplint/issues/5150)
* **html-spec:** add the SVG 1.1 elements that SVG 2 removed, flagged obsolete ([140928a](https://github.com/markuplint/markuplint/commit/140928ac850cc658e648aeb63b42ec3eddd74601)), closes [#5152](https://github.com/markuplint/markuplint/issues/5152)
* **ml-ast:** add isValueOfPotentialName and isUnescapedValue to the attribute ([763afd3](https://github.com/markuplint/markuplint/commit/763afd3ae457e5f3f407f6990b06ec33cda5d925))
* **ml-config:** add elementFromAttr and omitInheritedAttrs to a pretender ([ae2c656](https://github.com/markuplint/markuplint/commit/ae2c656056cea50d7a6597c9f86dcec80bf1dbc3))
* **ml-spec:** add the clockValueNotGreaterThan attribute property ([c202f87](https://github.com/markuplint/markuplint/commit/c202f87708f96bfdc98e8ab5a5d691b0f0abf972))
* **ml-spec:** read a condition that the markup does not decide as unknown ([cff341c](https://github.com/markuplint/markuplint/commit/cff341cce29dd49266b406be2d0ee6c929d9b4ff))
* **parser-utils:** let updateAttr set isValueOfPotentialName and isUnescapedValue ([423bfbd](https://github.com/markuplint/markuplint/commit/423bfbdbc3fd75d61dd75cb7ca0a538cd14efdbd))
* **pretenders:** record the props a component takes for itself and the prop that tells its element ([8b1273c](https://github.com/markuplint/markuplint/commit/8b1273c8407ae205a843609a89fc095b5f47ec99))
* **rules:** report a min greater than max and media on SVG animations ([211f6cd](https://github.com/markuplint/markuplint/commit/211f6cd999c173020ef8a805700776869335f9ba)), closes [#5239](https://github.com/markuplint/markuplint/issues/5239)
* **types:** add ConnectionAllowlist for the connectionallowlist attribute of iframe ([adf941c](https://github.com/markuplint/markuplint/commit/adf941cd27555b39654d93b15832c14fc006fb46))
* **types:** add RequiredCSP for the csp attribute of iframe ([a1f2ea0](https://github.com/markuplint/markuplint/commit/a1f2ea041ae1a73a5ea7f21867eb30feb1955252))
* **types:** add the conflicts option to the list type ([7b81aff](https://github.com/markuplint/markuplint/commit/7b81aff9b9147051677705fe0e42b92cb8cfd4ff))
* **types:** check the values of the SVG animation timing attributes ([35c514b](https://github.com/markuplint/markuplint/commit/35c514b1066bb9d3b53b826bf03c551e40ae1a2c)), closes [#5210](https://github.com/markuplint/markuplint/issues/5210)
* **types:** compare two SMIL clock values ([936fa95](https://github.com/markuplint/markuplint/commit/936fa9532a58ed03a62c046584afbe31dfa39b5d))


# [5.9.0](https://github.com/markuplint/markuplint/compare/v5.8.0...v5.9.0) (2026-12-07)

### Bug Fixes

* build the Docker image on Node.js 26 ([98d02d1](https://github.com/markuplint/markuplint/commit/98d02d1a96dcf976351111d5fbf4073a3a64dc93))
* **file-resolver:** read the keys of parser and specs with regexParser ([18e01ec](https://github.com/markuplint/markuplint/commit/18e01eccaecc14ae2a1da7c9ff25b9633daf8ced))
* **html-spec:** cite the maintained SVG drafts at w3c.github.io/svgwg ([7a363da](https://github.com/markuplint/markuplint/commit/7a363dab9c0a870b678dcb26b49e5b9b18df19ea)), closes [#5056](https://github.com/markuplint/markuplint/issues/5056)
* **html-spec:** flag the SVG presentation attributes and leave fill of animate to its animation ([ee8d559](https://github.com/markuplint/markuplint/commit/ee8d5598cf16d7c0eea2d9f2c2b02eaf8a613e0e)), closes [#5094](https://github.com/markuplint/markuplint/issues/5094)
* **html-spec:** follow SVG 2 where the 60 sections of the moved citations differ from the data ([beb9088](https://github.com/markuplint/markuplint/commit/beb90885c8a53e14bd9e32445878fcf56362329c)), closes [#5067](https://github.com/markuplint/markuplint/issues/5067)
* **markuplint:** report an invalid regular expression literal as an error of the file ([3dcfcf5](https://github.com/markuplint/markuplint/commit/3dcfcf5294ca225c21e8c8fb5edd9154a613af05))
* **ml-spec:** apply framework #extends on every namespace ([455bed3](https://github.com/markuplint/markuplint/commit/455bed317a5601284067324b0e51c99827fcc89d))
* **ml-spec:** cite the maintained SVG 2 draft at w3c.github.io/svgwg ([9e8de75](https://github.com/markuplint/markuplint/commit/9e8de7552051f146f1f1e2b2381681b63d734a0d)), closes [#5056](https://github.com/markuplint/markuplint/issues/5056)
* **ml-spec:** do not take a key of the object prototype for a heading rank ([92d77d4](https://github.com/markuplint/markuplint/commit/92d77d45ec964660ba23e02042ac38c01389ed20))
* **ml-spec:** read an offset the markup does not tell as unknown in the heading level ([d3fcdac](https://github.com/markuplint/markuplint/commit/d3fcdac827785e6933339d5d5b8c6f654546972c))
* **parser-utils:** read authoredElementName with regexParser and compile each pattern once ([f5d76d3](https://github.com/markuplint/markuplint/commit/f5d76d3a3bb64084f62f402a8cc4c4da5ba341ec))
* **pretenders:** do not name a dynamic import after an exported variable a .then assigns ([f7def63](https://github.com/markuplint/markuplint/commit/f7def63642c51c75b324d2c3c27e3fd2a5a8ba40))
* **pretenders:** read patterns with regexParser and reset lastIndex of every reused RegExp ([f424665](https://github.com/markuplint/markuplint/commit/f424665dcd9454eebae48bfaf3cd06deb95c784e))
* **pretenders:** read the implementation of an overloaded render and the own this of a class ([1aff798](https://github.com/markuplint/markuplint/commit/1aff7981149b5c653368c388d57133cf3c62aeb6))
* **pretenders:** treat every export of a variable as a prop and share the import walker ([190d1cb](https://github.com/markuplint/markuplint/commit/190d1cbe0fea80b3e825100900db30015553c89d))
* **pretenders:** trust a prop of a class only inside the scope that declares it ([156524a](https://github.com/markuplint/markuplint/commit/156524a6b9db9ffc5ea420c270e266ddd2ed2f33))
* **rules:** accept /pattern/flags in attr-order, reject non-feature ignoreFeatures keys ([9931973](https://github.com/markuplint/markuplint/commit/993197325e87c4c15c0a572b93f85d6febd70fe0))
* **rules:** accept the CSS-wide keywords on the SVG presentation attributes ([52e2b72](https://github.com/markuplint/markuplint/commit/52e2b7248d34742d4420ca76fbbb960272a20e69)), closes [#5093](https://github.com/markuplint/markuplint/issues/5093)
* **rules:** do not report the value of an inherited SVG presentation attribute as the default ([6b894a6](https://github.com/markuplint/markuplint/commit/6b894a669b0ca375b3a610b84c95a53fc5c94ad4))
* **rules:** read an offset the markup does not tell in the heading rules ([3a529f6](https://github.com/markuplint/markuplint/commit/3a529f67c9778702338371e9320e4bdb8bc6fa8f)), closes [#5085](https://github.com/markuplint/markuplint/issues/5085) [#5086](https://github.com/markuplint/markuplint/issues/5086)
* **rules:** read the heading levels a run-time offset may give in the heading rules ([30d3480](https://github.com/markuplint/markuplint/commit/30d34804c0dacada6a7ec84e4021295f588f22fe)), closes [#5073](https://github.com/markuplint/markuplint/issues/5073) [#5073](https://github.com/markuplint/markuplint/issues/5073)
* **selector:** read a regexSelector with regexParser and keep the flags that are written ([b8a85f1](https://github.com/markuplint/markuplint/commit/b8a85f15a448b3fb6379207640c210fdb464facb))
* **selector:** reject arguments that pseudo-classes do not accept, and read unknown heading levels ([93d5c3a](https://github.com/markuplint/markuplint/commit/93d5c3a5b6274745a0abde7a7def3a14f1f60add)), closes [#5071](https://github.com/markuplint/markuplint/issues/5071) [#5072](https://github.com/markuplint/markuplint/issues/5072) [#5074](https://github.com/markuplint/markuplint/issues/5074) [#5073](https://github.com/markuplint/markuplint/issues/5073) [#5071](https://github.com/markuplint/markuplint/issues/5071) [#5072](https://github.com/markuplint/markuplint/issues/5072) [#5073](https://github.com/markuplint/markuplint/issues/5073) [#5074](https://github.com/markuplint/markuplint/issues/5074)
* **types:** cite the maintained SVG drafts and the keySplines section ([e727c7f](https://github.com/markuplint/markuplint/commit/e727c7fbbdc742b884d6ff81557f754f48ffff2e)), closes [#5056](https://github.com/markuplint/markuplint/issues/5056)
* **types:** read the flags of a pattern literal as regexParser does ([1a439e1](https://github.com/markuplint/markuplint/commit/1a439e1ee26696ffbceb1e3102a38c27e82e9977))
* watch the csstree syntax reference and the maintained SVG drafts ([1cd41f9](https://github.com/markuplint/markuplint/commit/1cd41f90404670846a62354eea5e7171751be9e0)), closes [#4565](https://github.com/markuplint/markuplint/issues/4565) [#5056](https://github.com/markuplint/markuplint/issues/5056)

### Features

* **github:** follow moved citations, upstream proposals and property definitions in the spec watch ([442f674](https://github.com/markuplint/markuplint/commit/442f674d12cb815c639f9614a49f6bd177424156)), closes [#5067](https://github.com/markuplint/markuplint/issues/5067) [#5008](https://github.com/markuplint/markuplint/issues/5008) [#5009](https://github.com/markuplint/markuplint/issues/5009) [#5010](https://github.com/markuplint/markuplint/issues/5010) [#5011](https://github.com/markuplint/markuplint/issues/5011) [#2069](https://github.com/markuplint/markuplint/issues/2069) [#5014](https://github.com/markuplint/markuplint/issues/5014)
* **html-spec:** add referrerpolicy to the SVG image and script elements ([35aa52c](https://github.com/markuplint/markuplint/commit/35aa52c300d8dca038505ffd0dcaaa9465dc9bce)), closes [#5045](https://github.com/markuplint/markuplint/issues/5045) [#4788](https://github.com/markuplint/markuplint/issues/4788)
* **html-spec:** align customizable select content models with HTML LS ([d9e574a](https://github.com/markuplint/markuplint/commit/d9e574a8e6739f0fc783a66574203472e093bc53))
* **ml-core:** add MLElement#mayHaveUnknownAttribute and mark the content of a template element ([1cac9ae](https://github.com/markuplint/markuplint/commit/1cac9ae7e4085e9f8d4ff44bb43c6fcfefa4e6e2))
* **ml-spec:** add getPossibleHeadingLevels for a heading offset known only at run time ([b0e4635](https://github.com/markuplint/markuplint/commit/b0e4635cf16b8e1c7747e4648bd40ed2170bfcb5)), closes [#5085](https://github.com/markuplint/markuplint/issues/5085) [#5086](https://github.com/markuplint/markuplint/issues/5086) [#5073](https://github.com/markuplint/markuplint/issues/5073)
* **ml-spec:** add the inherited flag to the attribute spec ([bc94b13](https://github.com/markuplint/markuplint/commit/bc94b13194e9db894fe6d195426733009d3eac55))
* **ml-spec:** add the presentationAttribute flag to the attribute data ([42d6166](https://github.com/markuplint/markuplint/commit/42d616678beb223408721eb1b8ab5574db5038bc))
* **pretenders:** name a dynamic import after the variable a `.then` callback assigns it to ([1eeca5c](https://github.com/markuplint/markuplint/commit/1eeca5cae0d249a03cbaebc020d74e8a9caa828b))
* **pretenders:** read the render of a React class component as the element it pretends to be ([5a364c0](https://github.com/markuplint/markuplint/commit/5a364c0e86b65fface5019b73f5ce8e2b9cccbd3)), closes [#4290](https://github.com/markuplint/markuplint/issues/4290)
* **selector:** read each pseudo-class once and support :heading and :heading() ([041bfec](https://github.com/markuplint/markuplint/commit/041bfec1e76dcf9aff44575dec39309a5f07fbf9)), closes [#4573](https://github.com/markuplint/markuplint/issues/4573) [#5012](https://github.com/markuplint/markuplint/issues/5012)
* **shared:** make regexParser the one reader of /pattern/flags and reject an invalid literal ([8f748c3](https://github.com/markuplint/markuplint/commit/8f748c308646f9493eebbbfc314ea43fa09798e3))
* **types:** add types that refuse the negative values SVG 2 does not allow ([cda0f1b](https://github.com/markuplint/markuplint/commit/cda0f1baaeabc78a17cbd9af6e0129b4406c8015))


# [5.8.0](https://github.com/markuplint/markuplint/compare/v5.7.0...v5.8.0) (2026-12-02)

### Bug Fixes

* **pretenders:** resolve path aliases for templates and match by binding ([eebd036](https://github.com/markuplint/markuplint/commit/eebd036df8b9109f83eef79e0df7278091d78331)), closes [#4988](https://github.com/markuplint/markuplint/issues/4988) [#4989](https://github.com/markuplint/markuplint/issues/4989)
* **rules:** use HTML computed heading level in no-skipped-heading-level ([e9cf6c8](https://github.com/markuplint/markuplint/commit/e9cf6c830c80973b108c5767a0a2c38f8ac92b0c))

### Features

* **config-presets:** enable heading-levels-match-aria in a11y ([2440492](https://github.com/markuplint/markuplint/commit/24404921f9f9916fd25ea9bbedc0d58cd3306084))
* **i18n:** add sentences for level-1 heading diagnostics ([6b23c22](https://github.com/markuplint/markuplint/commit/6b23c22d5e23c18c986038ffcfc258334dab7470))
* **ml-spec:** add HTML computed heading level and offset ([8e99be4](https://github.com/markuplint/markuplint/commit/8e99be460bcfa9754803b6c4c6607dd7fbcf20b3))
* **rules:** compare heading levels with aria-level and top headings ([6e28213](https://github.com/markuplint/markuplint/commit/6e282133bb8c9d9567c0e73d56046784da5e7cc5)), closes [#5015](https://github.com/markuplint/markuplint/issues/5015) [#5016](https://github.com/markuplint/markuplint/issues/5016) [#5017](https://github.com/markuplint/markuplint/issues/5017) [#5018](https://github.com/markuplint/markuplint/issues/5018)


# [5.7.0](https://github.com/markuplint/markuplint/compare/v5.6.1...v5.7.0) (2026-11-30)

### Bug Fixes

* **alpine-spec:** read `x-bind="obj"` as a spread and `x-html` as an inner HTML attribute ([f41b355](https://github.com/markuplint/markuplint/commit/f41b355edfc16d2b78cfee373a6ba9a560610e83))
* **alpine-spec:** render the new boolean names as strings ([3f78475](https://github.com/markuplint/markuplint/commit/3f78475c4d3ad30bafcd46825b29e7b0fa735ee0)), closes [#4678](https://github.com/markuplint/markuplint/issues/4678) [#4678](https://github.com/markuplint/markuplint/issues/4678)
* **astro-parser:** declare set:html as an attribute that replaces the children with markup ([c95f8f5](https://github.com/markuplint/markuplint/commit/c95f8f587a7553e719373a0a13107038d8f138dc)), closes [#4847](https://github.com/markuplint/markuplint/issues/4847)
* **astro-parser:** give a component the last of two attributes as written, and merge class:list ([8b95b9f](https://github.com/markuplint/markuplint/commit/8b95b9f0aca3674189f0433147482799a7b259b0)), closes [#4929](https://github.com/markuplint/markuplint/issues/4929)
* **astro-parser:** render webkitdirectory as a string ([b08db41](https://github.com/markuplint/markuplint/commit/b08db41c2874dd31df89f64cdbc7c2b59bfbd94d)), closes [#4678](https://github.com/markuplint/markuplint/issues/4678) [#4678](https://github.com/markuplint/markuplint/issues/4678)
* compare keywords ASCII case-insensitively in the types and the selector ([c8fd929](https://github.com/markuplint/markuplint/commit/c8fd929cd03b5f72dc6aa817e774621802444969))
* **create-rule:** name the behavior test of a new core rule by its first ID ([d6444ef](https://github.com/markuplint/markuplint/commit/d6444ef8183f65a2ea3d9d875fd8e5e3cff62a26))
* decode a string attribute of JSX and of MDX by their own rules ([36c2e8c](https://github.com/markuplint/markuplint/commit/36c2e8ca630ffab380b2ae881b56af0ee53e28a2))
* follow foreignObject only in JSX, MDX and Svelte ([81531d7](https://github.com/markuplint/markuplint/commit/81531d72b56e5d3db8d14be8989ae6e02e77acc5))
* give the component scanners the encoding of an annotation-xml ([064d75e](https://github.com/markuplint/markuplint/commit/064d75e24c42119cc83d78a4acca7c89c31d1ec9))
* **html-parser:** close body and html at their first end tag ([bfd1626](https://github.com/markuplint/markuplint/commit/bfd1626429a7307ebb1368ad0487df447691ad52)), closes [#4862](https://github.com/markuplint/markuplint/issues/4862)
* **html-parser:** do not report an end tag that the parser processed as an orphaned one ([3135370](https://github.com/markuplint/markuplint/commit/3135370591481644fe3d3c960f1271e90ca3b09e)), closes [#4832](https://github.com/markuplint/markuplint/issues/4832) [#4835](https://github.com/markuplint/markuplint/issues/4835)
* **html-parser:** make the element that the parser makes again a ghost element ([b3fd8a2](https://github.com/markuplint/markuplint/commit/b3fd8a22f12ab4c4557143d731df8a6b8bbb55bd))
* **html-parser:** own the end tags that parse5 records, and pair one of a remade element ([54c822d](https://github.com/markuplint/markuplint/commit/54c822db14af9cc7313347b88cfe2b643aae31d8)), closes [#4923](https://github.com/markuplint/markuplint/issues/4923)
* **html-parser:** pair `</html>` with html in a frameset document ([284df5d](https://github.com/markuplint/markuplint/commit/284df5dae0935fb76b11337ab3cb6fbf88df3766)), closes [#4755](https://github.com/markuplint/markuplint/issues/4755)
* **html-spec:** cite the section that defines each element on the first line of its source ([56022c1](https://github.com/markuplint/markuplint/commit/56022c1e92b6ec23ef6de086f4b20d8f5557b475))
* **html-spec:** do not require aria-valuemin / aria-valuemax of separator in ARIA 1.1 ([1091f14](https://github.com/markuplint/markuplint/commit/1091f14c1641f721c27db563277bc1beae780521)), closes [#4946](https://github.com/markuplint/markuplint/issues/4946)
* **html-spec:** extract the contenteditable row of ARIA in HTML ([912988b](https://github.com/markuplint/markuplint/commit/912988b69afa31cb92b50c823e39d032269d4fa0)), closes [#3896](https://github.com/markuplint/markuplint/issues/3896)
* **html-spec:** flag async and defer of the SVG script element as non-standard ([0beb553](https://github.com/markuplint/markuplint/commit/0beb5535bf215482c1148d1f3cd5ff93ba91346d)), closes [#3961](https://github.com/markuplint/markuplint/issues/3961) [#4678](https://github.com/markuplint/markuplint/issues/4678)
* **html-spec:** follow the HTML Standard for switch, for, fetchpriority and privateToken ([ce4bfb8](https://github.com/markuplint/markuplint/commit/ce4bfb8708ede1b3d6cc1657155a4605b688675c))
* **html-spec:** give SVG and MathML elements the attributes of any element, not those of HTML ([96af7d8](https://github.com/markuplint/markuplint/commit/96af7d8ad8b67d6d03f7b155542003f31a9bf3eb))
* **html-spec:** leave an attributes value that is not an object as it is ([2c4eee6](https://github.com/markuplint/markuplint/commit/2c4eee6987dead742d913bb57792b4de5fd897a7))
* **html-spec:** make the content model of svg:script the character data that SVG 2 says ([151c032](https://github.com/markuplint/markuplint/commit/151c032acfda55c8877f3de028f5f70c654ed7dd))
* **jsx-parser:** hand over the text as JSX decodes it ([faf110e](https://github.com/markuplint/markuplint/commit/faf110e0a20643dca8c9a8599f025935a419a872))
* **jsx-parser:** pass the options of parseCodeFragment through ([17d1107](https://github.com/markuplint/markuplint/commit/17d110744559c7314e095027ee19783a2deec99e))
* **language-server:** mark a required ARIA property in the hover when the author has to write it ([dad787a](https://github.com/markuplint/markuplint/commit/dad787a62239698e622997233403dfc6210a7da6))
* **markdown-parser:** hand over the text as Markdown reads it ([33a3224](https://github.com/markuplint/markuplint/commit/33a32241454426d9a78c63a1a183ac9a21078eaf))
* **mdx-parser:** hand over the text as Markdown reads it ([5e0b0e1](https://github.com/markuplint/markuplint/commit/5e0b0e19cb93ae55007207a29656a345a92b584c))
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
* **parser-utils:** build the tree of foreign content and of a text as the HTML parser does ([4aa969c](https://github.com/markuplint/markuplint/commit/4aa969c7c49289ea8215ff4486b664ba78caf177)), closes [#4934](https://github.com/markuplint/markuplint/issues/4934) [#4935](https://github.com/markuplint/markuplint/issues/4935) [#4921](https://github.com/markuplint/markuplint/issues/4921)
* **parser-utils:** drop the offset spaces of an embedded parse from MLASTText#data too ([2196d47](https://github.com/markuplint/markuplint/commit/2196d4721b094a0c44ce29bb8cf47551f5184232))
* **parser-utils:** follow the integration points of the language, and close a foreign element by /> ([e073e89](https://github.com/markuplint/markuplint/commit/e073e89ee10fc8819cd222844a624aa343da722a))
* **parser-utils:** keep MLASTText#data the data of raw when joining or trimming text ([73a1c2f](https://github.com/markuplint/markuplint/commit/73a1c2fa6871fe4641106adb6475bf9440706817))
* **parser-utils:** keep the node that has a pair when a parser reports a tag twice ([cb2864a](https://github.com/markuplint/markuplint/commit/cb2864aa4d08270e79587593666ea37b02f7c33a))
* **parser-utils:** pair a ghost element with the end tag that the parser finds ([5e28f58](https://github.com/markuplint/markuplint/commit/5e28f582cbef595eb4518e9491535766ca7cb4fa))
* **parser-utils:** read a block of a template language in a start tag as a spread attribute ([62849b8](https://github.com/markuplint/markuplint/commit/62849b8209f14d8f60db2d3d3bfcca7bf6d336cc)), closes [#4846](https://github.com/markuplint/markuplint/issues/4846)
* **parser-utils:** take no component for an integration point, and read encoding in braces ([8a7e9d2](https://github.com/markuplint/markuplint/commit/8a7e9d260c1be0cdf65032c62342b73f6557023e))
* **pretenders:** follow foreignObject only in the JSX scanner, as React does ([e5a9be2](https://github.com/markuplint/markuplint/commit/e5a9be20a2feed440159e089f52b4a2873dcdc57))
* **pretenders:** give the JSX scanner the encoding of an annotation-xml ([908eaa2](https://github.com/markuplint/markuplint/commit/908eaa2481a67a4deec12e25e467baf34b5b5ce9))
* **react-spec:** read `dangerouslySetInnerHTML` as an attribute that replaces the children ([f248db9](https://github.com/markuplint/markuplint/commit/f248db9f63e0bdd4e91d4b13d95be07ff1747e05))
* **react-spec:** render webkitdirectory as React does ([f2e6dfb](https://github.com/markuplint/markuplint/commit/f2e6dfb484df4a7a5216b81091814fb5d433e4e8)), closes [#4678](https://github.com/markuplint/markuplint/issues/4678) [#4678](https://github.com/markuplint/markuplint/issues/4678)
* resolve spec JSON with Node require ([549b7a4](https://github.com/markuplint/markuplint/commit/549b7a458d970ff0082458af49908f7b6aa2ec3f))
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
* **selector:** match has name for an element whose name may be in a branch ([d56f12d](https://github.com/markuplint/markuplint/commit/d56f12d8f41589bfeda076234547faf8f00000cc))
* **selector:** match no attribute that another of its name overrides ([769e0af](https://github.com/markuplint/markuplint/commit/769e0af082c5783a7598dc3ac701fb0356d930d2)), closes [#4933](https://github.com/markuplint/markuplint/issues/4933)
* **selector:** split the value of [att~=val] on ASCII white space only ([0ba00dc](https://github.com/markuplint/markuplint/commit/0ba00dc920865cf964fc79f1cd87bdfaa6065510))
* **selector:** take the data of a text as given in isInterElementWhitespace ([8d6ccbb](https://github.com/markuplint/markuplint/commit/8d6ccbb5181e46c5b6e5573ab4852707bfbe0fe2)), closes [#32](https://github.com/markuplint/markuplint/issues/32) [#32](https://github.com/markuplint/markuplint/issues/32) [#x20](https://github.com/markuplint/markuplint/issues/x20)
* **selector:** treat an aria-labelledby that may refer to an unknown id as a name in :aria() ([3796d4a](https://github.com/markuplint/markuplint/commit/3796d4af22920c434517a3e990b41c58e8719f98)), closes [#4893](https://github.com/markuplint/markuplint/issues/4893)
* **shared:** add isValidInteger and isValidFloatingPointNumber ([b1d3d11](https://github.com/markuplint/markuplint/commit/b1d3d114acfa5154c7b436bed79c1c12ef4ed102))
* **shared:** decode a numeric reference of an MDX attribute as parse-entities does ([94ce9ec](https://github.com/markuplint/markuplint/commit/94ce9ec4dc2e03f476b5c4821f9ce8a04f3ab3b2)), closes [#128](https://github.com/markuplint/markuplint/issues/128) [#1](https://github.com/markuplint/markuplint/issues/1)
* **shared:** decode a numeric reference of MDX as micromark does ([fb784c8](https://github.com/markuplint/markuplint/commit/fb784c811640093fa85904396c1452d44859ec4d))
* **shared:** decode a reference to a surrogate to U+FFFD ([357b1db](https://github.com/markuplint/markuplint/commit/357b1db66bb0bf56f4f05074c9d2573825da1cba)), closes [#xD800](https://github.com/markuplint/markuplint/issues/xD800)
* **svelte-parser:** follow the integration points of the HTML parser ([f1a8215](https://github.com/markuplint/markuplint/commit/f1a8215370e9c893f105c28f6f638b0a4c4ba862))
* **svelte-parser:** hand over the text as the compiler of Svelte reads it ([6179f3a](https://github.com/markuplint/markuplint/commit/6179f3a0f77daa6c01863470e3c6f3fb4e13e436))
* **types:** check the paths of URLs with an authority and the lone surrogates in check-url ([d1cc282](https://github.com/markuplint/markuplint/commit/d1cc282c2fb70b779cefd142bca369fdd639346c))
* **types:** compile the pattern value with the v flag, alone and wrapped ([61932a4](https://github.com/markuplint/markuplint/commit/61932a4732f44b252e7518e075030b1061d3f6c0))
* **types:** decode escaped auto in sizes and add a sizes type without auto ([4ffec12](https://github.com/markuplint/markuplint/commit/4ffec124212edf4faa909ddcfad298d820d15647))
* **types:** follow the new source-size-list grammar of sizes attributes ([ae22c0a](https://github.com/markuplint/markuplint/commit/ae22c0aac64e237a36c604101c793a1f78a9c133))
* **types:** report a Windows drive letter only as the host of a file URL ([d368090](https://github.com/markuplint/markuplint/commit/d3680902b6a414a6e32af3cbd580031c77f8d2c9))
* **types:** report the code points that are not URL code points, and a drive letter as a file host ([53466d2](https://github.com/markuplint/markuplint/commit/53466d2ac8eb330cf8fca6a67332bcbe3d199f8e))
* **types:** split an SRI hash on ASCII white space only ([135c465](https://github.com/markuplint/markuplint/commit/135c46541d437333588ebe3a42948b780febee97))
* **vscode:** update vscode-languageclient to v11 and require VS Code 1.123 ([de6a269](https://github.com/markuplint/markuplint/commit/de6a269066524c2a3b6b0caf93588223fd791391)), closes [#4669](https://github.com/markuplint/markuplint/issues/4669)
* **vue-parser:** declare templateContent and the behavior of v-if and v-for ([da41d7e](https://github.com/markuplint/markuplint/commit/da41d7ed496541a18d09a9104b7a98d13a2d86cf))
* **vue-parser:** hand over the text as the compiler of Vue reads it ([3816ec3](https://github.com/markuplint/markuplint/commit/3816ec35b0fe581145e3ebd5f318bfd49783d1a4))
* **vue-spec:** read `v-bind="obj"` as a spread attribute ([7f75094](https://github.com/markuplint/markuplint/commit/7f75094bb7d742176ee130a783fba10350b244bd))
* **vue-spec:** read `v-html` as an attribute that replaces the children ([df630b3](https://github.com/markuplint/markuplint/commit/df630b33ed3f94b2807cea4975d95d00579425d5))
* **vue-spec:** read a binding of a dynamic name as a spread and a modifier as its argument ([a968a3f](https://github.com/markuplint/markuplint/commit/a968a3fe4d2efc95fd0af5cc83896113d4b73bfb)), closes [#4825](https://github.com/markuplint/markuplint/issues/4825)
* **vue-spec:** render the boolean attributes of the spec that Vue does not know as strings ([5f0a2bc](https://github.com/markuplint/markuplint/commit/5f0a2bc4f358163ed7a2eb5222d61227942cc7ae)), closes [#4678](https://github.com/markuplint/markuplint/issues/4678)

### Features

* add yarn spec-baseline to measure the spec data and to record what every rule says ([d259dd7](https://github.com/markuplint/markuplint/commit/d259dd7dd52d0ad17833436f41667789e62bd7a8))
* **alpine-spec:** render customelementregistry with its value as Alpine does ([094e4b8](https://github.com/markuplint/markuplint/commit/094e4b8893a8e326c00024a82d5bddb3b20c979e))
* **astro-parser:** render customelementregistry as a string as Astro does ([fe9eb85](https://github.com/markuplint/markuplint/commit/fe9eb853a34c21a28b3f13deb68561158a039dac))
* compare the index of the HTML Standard with the data in the spec citation watch ([5bc33ce](https://github.com/markuplint/markuplint/commit/5bc33ce591cd25817cba68be2a711bbc153f5587)), closes [#4817](https://github.com/markuplint/markuplint/issues/4817)
* **config-presets:** enable the aria-owns rules in the a11y preset ([3433f5f](https://github.com/markuplint/markuplint/commit/3433f5fd9c9bc6e695332c5f16b7a8f2b4efac72))
* **github:** watch every element and ARIA definition in the spec citation watch ([424d3c9](https://github.com/markuplint/markuplint/commit/424d3c9bce3f282d30f6274bfcf14a2daedb1352))
* **html-spec:** add the customelementregistry global attribute ([032fcbe](https://github.com/markuplint/markuplint/commit/032fcbe9b24df6ac013109f8288f083f9df48f85))
* **html-spec:** add the MathML a element ([a87d565](https://github.com/markuplint/markuplint/commit/a87d5653369d9160c90d3bafdb8dda0209846fc8)), closes [#4726](https://github.com/markuplint/markuplint/issues/4726)
* **html-spec:** write the attribute names in the sources instead of taking them from MDN ([22fd97f](https://github.com/markuplint/markuplint/commit/22fd97fb2af2d928749aaa0c0770c6c175371fed)), closes [#4678](https://github.com/markuplint/markuplint/issues/4678)
* **html-spec:** write the flags of the specifications, read the others from BCD ([3d60fe2](https://github.com/markuplint/markuplint/commit/3d60fe2987c533b1051c597d1f7db6c44cd9f210))
* **i18n:** add the messages of the aria-owns rules ([e9a31f7](https://github.com/markuplint/markuplint/commit/e9a31f717fb692227ba76c108692aedcf5c3199d))
* **jsx-parser:** keep the last of two attributes of one name ([d502b89](https://github.com/markuplint/markuplint/commit/d502b89782a402bb7423a4d9b1a0b59540f3ece6))
* **mdx-parser:** keep the last of two attributes of one name ([c4e21f1](https://github.com/markuplint/markuplint/commit/c4e21f16b30c968d1cfb6515229ba0aa8a562261))
* **ml-ast:** add DuplicateAttrPrecedence, which of two attributes of one name a language keeps ([4343605](https://github.com/markuplint/markuplint/commit/43436057936035849141b68bdcb46bc9570030f9))
* **ml-ast:** add MLASTText#data, the characters of a text as its language reads it ([568cb13](https://github.com/markuplint/markuplint/commit/568cb130ed4c55cf931e3cf1dd55c09b08adc8d4))
* **ml-ast:** add renderedAway and slotTarget to MLASTElement ([d5d32a8](https://github.com/markuplint/markuplint/commit/d5d32a87c79eef1cc01a19c11759520fd181cb22))
* **ml-ast:** add templateContent to MLParser and say what an element's blockBehavior is ([931bdee](https://github.com/markuplint/markuplint/commit/931bdee140b04eb7968444b9973e59a0e9aa9d04))
* **ml-ast:** declare how a language decodes an attribute value and treats a component's ([9eaf6b9](https://github.com/markuplint/markuplint/commit/9eaf6b94c4ebe54742265ff4fd348b6b531860e5))
* **ml-ast:** declare which integration points a language follows ([35d866a](https://github.com/markuplint/markuplint/commit/35d866afb04090bf30ed6a442d42d0128a9213ec))
* **ml-ast:** let a parser declare an attribute that replaces the children with markup ([af3b9cb](https://github.com/markuplint/markuplint/commit/af3b9cbf2bc0c22ff11619a7de1f5ced4ea65e94))
* **ml-ast:** let a parser say which components render what they are given ([e28ec84](https://github.com/markuplint/markuplint/commit/e28ec84ee1174423d5cf229dafe1bbd7a050505b))
* **ml-core:** add `MLAttr#isSpread` and read it in `MLElement#hasSpreadAttr` ([9f96703](https://github.com/markuplint/markuplint/commit/9f96703088cd600f35654450f812482b1eff4085))
* **ml-core:** add `MLElement#treeMayHoldUnknownId` for the tree that may hold an unknown id ([cbaa409](https://github.com/markuplint/markuplint/commit/cbaa409d8353e8dbd52af8339a8313e0ea8dcffa))
* **ml-core:** implement MLElement#isContentEditable ([d842983](https://github.com/markuplint/markuplint/commit/d842983cd29f7aa386d2796c28c26191e3fa608f))
* **ml-core:** tell the elements a component renders, and whether a referenced text is known ([e24cd47](https://github.com/markuplint/markuplint/commit/e24cd47d13fdcb3bea79488fb4882441a94a7fd0))
* **ml-core:** tell whether the element satisfies a required ARIA property ([d5e1226](https://github.com/markuplint/markuplint/commit/d5e12262e9a3ababcebe6290b02e0a97579bcf96))
* **ml-spec:** allow nonStandard on an attribute of the sources ([dd2819a](https://github.com/markuplint/markuplint/commit/dd2819aa2a00e0ae695f81cb42e59595d6b80d19)), closes [#4678](https://github.com/markuplint/markuplint/issues/4678)
* **ml-spec:** describe an obsolete attribute, a conditional deprecation and a same value ([ad8bf3c](https://github.com/markuplint/markuplint/commit/ad8bf3c18bd2f2f1faec18ab6450d2d1907e22ff))
* **ml-spec:** let a directive pattern declare an attribute as a spread ([e5e17f4](https://github.com/markuplint/markuplint/commit/e5e17f499c04944f29db313aca87a547188ce658))
* **ml-spec:** let a directive pattern declare an inner HTML attribute and a winning spread ([1dea4cd](https://github.com/markuplint/markuplint/commit/1dea4cd44759493c429d273c7309ad7bb2061090))
* **ml-spec:** list customelementregistry in the global attributes of HTML ([ddbf8fe](https://github.com/markuplint/markuplint/commit/ddbf8fe825e3d8c65750cdd3a4993261afc9994d))
* **ml-spec:** read an ARIA value with one validator ([82fc9ed](https://github.com/markuplint/markuplint/commit/82fc9ed3c16951351c4b73c1a667b4adfcc6814f)), closes [#4908](https://github.com/markuplint/markuplint/issues/4908)
* **ml-spec:** resolve the required state of ARIA properties in one place ([b0e6a25](https://github.com/markuplint/markuplint/commit/b0e6a2566cb5ee5ba5100ba52fde42feb5b02485)), closes [#4946](https://github.com/markuplint/markuplint/issues/4946)
* **parser-utils:** carry how a language decodes and keeps the attributes of a component ([b2c5a3a](https://github.com/markuplint/markuplint/commit/b2c5a3a38f84d1f31353f3e5822d38492a2e2e9e))
* **parser-utils:** let a parser declare templateContent ([cdc4eee](https://github.com/markuplint/markuplint/commit/cdc4eee70b611bbe41af4d99683912ab32b1826e))
* **parser-utils:** take the duplicateAttrPrecedence option of a parser ([9ebddd1](https://github.com/markuplint/markuplint/commit/9ebddd11dc31bdec03f65aff34a78e1e1ae1bf4c))
* **react-spec:** drop a boolean on customelementregistry as React does ([a51c7a3](https://github.com/markuplint/markuplint/commit/a51c7a32407a06ff646268dab8adcda098840061))
* **rules:** add three rules for the author requirements of aria-owns ([984bde3](https://github.com/markuplint/markuplint/commit/984bde3f06d8d16c23b32a6ca6cf860f94a05bf7))
* **rules:** report a deprecation that depends on the element and a value that differs ([c118bb5](https://github.com/markuplint/markuplint/commit/c118bb5eeff3ca04b1235bcf2e7cbbf797248d3c))
* **rules:** report the status flags of SVG and MathML elements and attributes ([94187f1](https://github.com/markuplint/markuplint/commit/94187f1615b914ded8797e6a6ac50f595a6f3b25))
* **shared:** add hasText and trim ASCII white space in linear time ([3d89a4c](https://github.com/markuplint/markuplint/commit/3d89a4c45b5f3cf8efe7abb90505f88c75e1aa92))
* **shared:** add splitOnAsciiWhitespace and trimAsciiWhitespace ([feba16d](https://github.com/markuplint/markuplint/commit/feba16d4521204a00c1fee30f00ccb413320e4fa))
* **shared:** decode an attribute value with where each character is written ([bb62c9e](https://github.com/markuplint/markuplint/commit/bb62c9e43de9700732767e549409da274860d29d))
* **shared:** read a number as a browser reads a floating-point or a dimension value ([c49ec94](https://github.com/markuplint/markuplint/commit/c49ec94f5b0a1457b2f037e9f96facfbf45b7731))
* **svelte-spec:** render customelementregistry with its value as Svelte does ([5a98929](https://github.com/markuplint/markuplint/commit/5a98929ddaec0a89fc83ae2ba70953f3671922f0))
* **vue-parser:** keep the first of two attributes of one key ([bfde66c](https://github.com/markuplint/markuplint/commit/bfde66cea48b99c7cae112b1a6c21b1dd055b7d5))
* **vue-parser:** say that the built-in components render what they are given ([59e1209](https://github.com/markuplint/markuplint/commit/59e12093dac00e2412b7e7976e756baf8abee7e2))
* **vue-parser:** say whether a template is rendered away and which slot it passes to ([e2d2040](https://github.com/markuplint/markuplint/commit/e2d2040233c37304a659684faeaffa8214349d76))
* **vue-spec:** render customelementregistry with its value as Vue does ([0f4df16](https://github.com/markuplint/markuplint/commit/0f4df168f102fbc15179af59655928bb667c36ca))

### Performance Improvements

* **github:** index the lines of the ARIA entries in one pass ([994a4b2](https://github.com/markuplint/markuplint/commit/994a4b284cc61eba8f02b8ed1b61164130a8b658))
* **html-spec:** stop shipping the descriptions copied from MDN and the W3C ([a08a10c](https://github.com/markuplint/markuplint/commit/a08a10ce36d8052b6eada034233293de251f9b27))

### Reverts

* **types:** restore the drive-letter check of file URLs ([1a36a3d](https://github.com/markuplint/markuplint/commit/1a36a3d559a53e6193f406eedd7c6905baf1bfd6))


## [5.6.1](https://github.com/markuplint/markuplint/compare/v5.6.0...v5.6.1) (2026-11-13)

### Bug Fixes

* **ml-core:** add MLAttr#duplicateKey for the repeat of a directive ([0ea2d1e](https://github.com/markuplint/markuplint/commit/0ea2d1ea122437e35823c41e917dd26d0c7f3567))
* **ml-spec:** let a directive pattern declare the key of its repeat ([df95b4c](https://github.com/markuplint/markuplint/commit/df95b4cd56753fa4c665991f6bc091e4c0620225))
* **rules:** report in no-duplicate-attr what the framework counts as a repeat ([5164c08](https://github.com/markuplint/markuplint/commit/5164c08ceca6f74f6e71544080d5b58fb2d8cbfd))
* **svelte-spec:** take any number of on:, use: and bind:this ([590bca9](https://github.com/markuplint/markuplint/commit/590bca9d4bace09bd7f5916d34a7e0bd0c48a6fb))
* **vue-spec:** key the repeat of a directive by what Vue keeps of the name ([e27a546](https://github.com/markuplint/markuplint/commit/e27a5461578df9a8b8992ce7bba185e63ec7653d))


# [5.6.0](https://github.com/markuplint/markuplint/compare/v5.5.0...v5.6.0) (2026-11-12)

### Bug Fixes

* **alpine-parser:** read a template that has x-if as an if block ([b9ba5b3](https://github.com/markuplint/markuplint/commit/b9ba5b34d67d679908f4fdcf56e66edefa7dd634))
* **astro-parser:** treat Fragment and slot as fragments ([7084830](https://github.com/markuplint/markuplint/commit/7084830c0f96cfb79be9cd9d7e177c5bc6b0a010))
* do not report an area element that has no parent node in the file ([916a166](https://github.com/markuplint/markuplint/commit/916a166916e4efd5292402abcd293927605ff799)), closes [#4528](https://github.com/markuplint/markuplint/issues/4528)
* **file-resolver:** validate every selector of every configuration before they are merged ([be2611c](https://github.com/markuplint/markuplint/commit/be2611ca18243bee59676c81e409a070ce9af7ab))
* **i18n:** add the Japanese sentences that the rule messages lack ([2091c2b](https://github.com/markuplint/markuplint/commit/2091c2ba0544e0abcc62a375777e6cc21073abd9))
* **i18n:** start the sentence that follows another one with a capital in English ([f0834d7](https://github.com/markuplint/markuplint/commit/f0834d74811f42e29d2e777676c530884c1889d3))
* **i18n:** translate "week" into Japanese ([0a189e2](https://github.com/markuplint/markuplint/commit/0a189e207f21d1ca65b541e5763feaa877fe60ab)), closes [#4586](https://github.com/markuplint/markuplint/issues/4586)
* **jsx-parser:** treat Fragment and React.Fragment as fragments ([05383b2](https://github.com/markuplint/markuplint/commit/05383b2da1801453260fe864d14394d38b8e0c0e))
* **language-server:** hover the element under the cursor ([91ebb1a](https://github.com/markuplint/markuplint/commit/91ebb1ae4e35a1484793267d74dcca9bcea3bc5d))
* **language-server:** join the sentences of a notice with the Japanese full stop ([95bc29f](https://github.com/markuplint/markuplint/commit/95bc29f2bd3d0ad4ee7929161e5c66b99d7cb854))
* **markuplint:** keep the scope of the suppressions ([4f2409d](https://github.com/markuplint/markuplint/commit/4f2409d1d9c98cefbbe91f7c0f084f5855fafeb5)), closes [#4592](https://github.com/markuplint/markuplint/issues/4592)
* **ml-core:** compute the slot assignment of a declarative shadow root ([381ce83](https://github.com/markuplint/markuplint/commit/381ce8308c9f3e5602654bbbdec6a5a3f8597941))
* **ml-core:** do not take a spread attribute for a directive of a template element ([9af419e](https://github.com/markuplint/markuplint/commit/9af419ec690df40448f4afa3a5c37933f35e4830))
* **ml-core:** find the innermost node whose range holds a location ([d45b662](https://github.com/markuplint/markuplint/commit/d45b6623a7fe85b675263a74ad85e3d86fa7a422))
* **ml-core:** read the declarative shadow root of a pretended host first ([905cbf6](https://github.com/markuplint/markuplint/commit/905cbf6f541c2dd8475ec4c4a3d2383b2a95341c)), closes [#4527](https://github.com/markuplint/markuplint/issues/4527)
* **ml-core:** report an invalid selector of a pretender as an error of the configuration ([3af8221](https://github.com/markuplint/markuplint/commit/3af8221583b0d16805c250cfa0a84baa8733fdc4))
* **ml-spec:** follow a light child to the slot that takes it ([5269f1f](https://github.com/markuplint/markuplint/commit/5269f1f3892df6e383a9f08de6ccb07f71b5cfb9))
* **parser-utils:** map the IDL attribute acceptCharset to accept-charset ([6f78de8](https://github.com/markuplint/markuplint/commit/6f78de8f503cb88f4e3e433989318fdff83e18f5)), closes [#4571](https://github.com/markuplint/markuplint/issues/4571)
* **rules:** do not report an area that a component of unknown output may enclose in a map ([91f796a](https://github.com/markuplint/markuplint/commit/91f796acd865c4815c66bf733a80c838b6f43be3)), closes [#4575](https://github.com/markuplint/markuplint/issues/4575)
* **rules:** do not report what a component that no pretender resolved may render ([ecf810c](https://github.com/markuplint/markuplint/commit/ecf810c021b8fde9a6053b43293c5261f3911a46)), closes [#4572](https://github.com/markuplint/markuplint/issues/4572) [#4064](https://github.com/markuplint/markuplint/issues/4064)
* **rules:** read the declarative shadow root as owned by its host ([2324117](https://github.com/markuplint/markuplint/commit/2324117dc83627db98f1f2f2b2f6d26d6886708f)), closes [#4527](https://github.com/markuplint/markuplint/issues/4527)
* **rules:** read what a slot of a shadow root renders ([d3a5c76](https://github.com/markuplint/markuplint/commit/d3a5c76f5293322986ad0a122f13884f971735c5))
* **rules:** show every message in Japanese and the names in it as written ([9145904](https://github.com/markuplint/markuplint/commit/9145904e5b43fbeb51b5d5efa6e4735eddef7921))
* **rules:** write "an ambiguous" in the message of no-ambiguous-navigable-target-names ([9be22b3](https://github.com/markuplint/markuplint/commit/9be22b3949e114f08308d068c238666206384a45)), closes [#4585](https://github.com/markuplint/markuplint/issues/4585)
* **selector:** reject unsupported syntax and invalid arguments when a selector is created ([becf262](https://github.com/markuplint/markuplint/commit/becf262f84aecc9b4978962168666aefcdd3d556))
* **types:** count the weeks of a week-year by the spec, in any time zone ([c07d7f5](https://github.com/markuplint/markuplint/commit/c07d7f52c70641244c4a7c9b1c1dac08354649f6)), closes [#4586](https://github.com/markuplint/markuplint/issues/4586)
* **vue-parser:** treat slot as a fragment ([0f5e7b2](https://github.com/markuplint/markuplint/commit/0f5e7b2748ddac50bbb276febfcd20bdccf51c5d))

### Features

* **astro-parser:** declare that slot is the placeholder of the framework ([700448b](https://github.com/markuplint/markuplint/commit/700448b32d6704af5e14f24d3da613ad98ee7a12))
* **ml-ast:** add MLParser#slotElement ([e395c8d](https://github.com/markuplint/markuplint/commit/e395c8dd80472f8a1583d33e6459457673b5f208))
* **ml-core:** add MLElement#isUnresolvedComponent ([9da55f2](https://github.com/markuplint/markuplint/commit/9da55f206aeeed4285cf094f9f033b3e92650365))
* **parser-utils:** let a parser declare slotElement ([c6f97c5](https://github.com/markuplint/markuplint/commit/c6f97c5cd4f190843c00d1d8e89fbff4ca9097db))
* **svelte-parser:** declare that slot is the placeholder of the framework ([47d05dc](https://github.com/markuplint/markuplint/commit/47d05dc73500c2b2e8a60f65a708acf252504678))
* **vue-parser:** declare that slot is the placeholder of the framework ([cb12dd5](https://github.com/markuplint/markuplint/commit/cb12dd5016d48525905ab3fca578cb1da2bad369))


# [5.5.0](https://github.com/markuplint/markuplint/compare/v5.4.0...v5.5.0) (2026-11-10)

### Bug Fixes

* **astro-parser:** render popover on a custom element as a boolean attribute ([7c0ba29](https://github.com/markuplint/markuplint/commit/7c0ba29da70a7e90fff84164867317d28e9ff3ea))
* **file-resolver:** do not report a config shared by two extends paths as circular ([8594a37](https://github.com/markuplint/markuplint/commit/8594a373feda1a2f869702b6b16d619d156814c4)), closes [#4552](https://github.com/markuplint/markuplint/issues/4552)
* **file-resolver:** do not swallow errors other than InvalidSelectorError in validation ([821a661](https://github.com/markuplint/markuplint/commit/821a66170e84537c57d826133bdf486c6276f524))
* **file-resolver:** load @markuplint/pretenders only when a configuration needs it ([32ee579](https://github.com/markuplint/markuplint/commit/32ee579e4b43cf18ba9787f173796c44966c3b40))
* **file-resolver:** read the report of a JSON module before the code of a missing one ([95e4869](https://github.com/markuplint/markuplint/commit/95e4869c9be3bd53f853e5a99830514bfec5a51b))
* **file-resolver:** resolve a value spelled as a path from the configuration's directory ([3fbfeca](https://github.com/markuplint/markuplint/commit/3fbfeca83b29ba852709c50667d60ca28f1dfce6)), closes [#4459](https://github.com/markuplint/markuplint/issues/4459)
* **file-resolver:** take a JSON module through require() when import() refuses it ([15303ba](https://github.com/markuplint/markuplint/commit/15303baae4e56ac26d1e3eb4522230bae1d93efe))
* **html-parser:** mask a leading BOM ([0b7a829](https://github.com/markuplint/markuplint/commit/0b7a829d6eb31023fcdbda444b026c783d48a5f0)), closes [#4488](https://github.com/markuplint/markuplint/issues/4488)
* **html-spec:** accept as="text" on a modulepreload link ([7bf13ab](https://github.com/markuplint/markuplint/commit/7bf13ab3770c9e8579d758ab105fbad090734c2d)), closes [#4495](https://github.com/markuplint/markuplint/issues/4495) [#4483](https://github.com/markuplint/markuplint/issues/4483)
* **html-spec:** accept the empty string and a comma-separated email list as attribute values ([858c9a9](https://github.com/markuplint/markuplint/commit/858c9a9897ea7bb52af11a98e1735c4973674612)), closes [#4490](https://github.com/markuplint/markuplint/issues/4490)
* **html-spec:** allow script-supporting elements in table sections, colgroup and dl ([197176a](https://github.com/markuplint/markuplint/commit/197176a7aae805e2949f9b96c6a27f39d478d261)), closes [#3591](https://github.com/markuplint/markuplint/issues/3591) [#4492](https://github.com/markuplint/markuplint/issues/4492)
* **html-spec:** allow sizes="auto" on a lazily loaded img without srcset ([dd583ed](https://github.com/markuplint/markuplint/commit/dd583edf138b8940b6bcb059d48073355c636d78)), closes [#4481](https://github.com/markuplint/markuplint/issues/4481)
* **html-spec:** allow style as the first child where flow content is expected ([7e89da2](https://github.com/markuplint/markuplint/commit/7e89da2ee4d29404c165323124fdcba767dc30f6)), closes [#4475](https://github.com/markuplint/markuplint/issues/4475)
* **html-spec:** follow the canvas content model and the display size of select ([56c607a](https://github.com/markuplint/markuplint/commit/56c607aa3a87d7c6ba9d79347df4d1d005b83831))
* **html-spec:** make the content of the svg discard element zero or more ([5c2d36b](https://github.com/markuplint/markuplint/commit/5c2d36be381f01c9bfa100667375fd8d4173cd95))
* **html-spec:** scrape deprecated roles and properties regardless of the marker wording ([4d0acc2](https://github.com/markuplint/markuplint/commit/4d0acc2e233982db006c44deaad572724010dde8)), closes [#4385](https://github.com/markuplint/markuplint/issues/4385)
* **html-spec:** stop citing MDN pages that do not exist and report fetch problems ([0b8298f](https://github.com/markuplint/markuplint/commit/0b8298f6a188afa0ea660ad2d0fba01e39248c02))
* **i18n:** translate a sentence that has no placeholder ([6050d7b](https://github.com/markuplint/markuplint/commit/6050d7b2a2de345f186ef93f332aef271ad680f5)), closes [#4488](https://github.com/markuplint/markuplint/issues/4488)
* **language-server:** tell how to install pretenders when the bundled markuplint needs it ([b15315a](https://github.com/markuplint/markuplint/commit/b15315a2e6c06cd9628927bf0729d0ed81da27f0))
* **markdown-parser:** count a leading BOM in the positions ([fec416d](https://github.com/markuplint/markuplint/commit/fec416d407504f78df194526b8b32f61205f8afc)), closes [#4488](https://github.com/markuplint/markuplint/issues/4488)
* **markuplint:** exit with the lint verdict under --format json ([3c02102](https://github.com/markuplint/markuplint/commit/3c02102e939565e628447b7c25490e4346db0f20)), closes [#4551](https://github.com/markuplint/markuplint/issues/4551)
* **markuplint:** keep the whole report on a pipe by not calling process.exit() ([6d98027](https://github.com/markuplint/markuplint/commit/6d98027684cdcd0a3f30d45bebac81813a5a9fc7)), closes [#4554](https://github.com/markuplint/markuplint/issues/4554)
* **markuplint:** reject the options that act on a file when the source is stdin ([f980686](https://github.com/markuplint/markuplint/commit/f9806863a1e12c3a4d78ef30b739a65ce0318ee6)), closes [#4560](https://github.com/markuplint/markuplint/issues/4560)
* **markuplint:** report a failure to resolve pretenders as a config-error of the file ([6178627](https://github.com/markuplint/markuplint/commit/61786271a4be989a91e8757c455dbeec9ffe4e9e))
* **markuplint:** search every tree with --search ([a2e8955](https://github.com/markuplint/markuplint/commit/a2e89552b430e3473c6e7c00c273d05de9b9cdec))
* **markuplint:** stop --max-count from changing the exit decision ([8dd1b8a](https://github.com/markuplint/markuplint/commit/8dd1b8a86e86c3b0e1410fc22d708baa0282e853)), closes [#4556](https://github.com/markuplint/markuplint/issues/4556)
* **markuplint:** take configFile as a value of extends is ([789a487](https://github.com/markuplint/markuplint/commit/789a487d3efd257e9e13969674aed9f002b7ee93))
* **mdx-parser:** count a leading BOM in the positions ([f80c08d](https://github.com/markuplint/markuplint/commit/f80c08d470c5a4c49435279f5f1847349ee6a91d)), closes [#4488](https://github.com/markuplint/markuplint/issues/4488)
* **ml-core:** cite the DOM, CSSOM View and DOM Parsing members at their current anchors ([809f9f0](https://github.com/markuplint/markuplint/commit/809f9f0ae61adca02c9b51beaf7660706f1eaf02))
* **ml-core:** omit unrendered template content from accessible names ([55688bc](https://github.com/markuplint/markuplint/commit/55688bc6a7b5860de775760fae1fdf9ba6bd94e6))
* **ml-core:** return the last element child from lastElementChild ([f58cc9f](https://github.com/markuplint/markuplint/commit/f58cc9f2ae9d438ae2235ff6745c00d8a4be517f)), closes [#4503](https://github.com/markuplint/markuplint/issues/4503)
* **ml-spec:** skip aria-label on a slot element and cite the current accname and ARIA text ([57fe6a6](https://github.com/markuplint/markuplint/commit/57fe6a6f9ac2cdc7afda7595b67c4c9392a1c073))
* **ml-spec:** stop the ancestor walks at the boundary of template content ([37d66d9](https://github.com/markuplint/markuplint/commit/37d66d99ac4b6b85f12df6a0cd32aa39cf27d901))
* **parser-utils:** skip a leading BOM before tokenization ([9fa8c85](https://github.com/markuplint/markuplint/commit/9fa8c8584b765667530e1d7224530ff7ce37474d)), closes [#4488](https://github.com/markuplint/markuplint/issues/4488)
* **pretenders:** take the parsers as optional peers instead of optional dependencies ([f151a89](https://github.com/markuplint/markuplint/commit/f151a89a6677d0a1bad14288df7f5d3bfb1f6fc4))
* **pug-parser:** count a leading BOM in the positions ([6d47ba9](https://github.com/markuplint/markuplint/commit/6d47ba911af99c3c4c7cc5848ef1b168f0719e33)), closes [#4488](https://github.com/markuplint/markuplint/issues/4488)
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
* **selector:** do not treat descendant specificity fallback as a match ([0d28a0d](https://github.com/markuplint/markuplint/commit/0d28a0de58c3c524201071249547e5987e2778ea))
* **selector:** key the createSelector cache by specs ([c3c75ca](https://github.com/markuplint/markuplint/commit/c3c75caf0dd8cd827751672a7ee14a2c507d4181)), closes [#4513](https://github.com/markuplint/markuplint/issues/4513)
* **selector:** match :scope to the scoping root only ([fc54167](https://github.com/markuplint/markuplint/commit/fc54167f41d6558c575e8b4a47b2e7bd48ee4ba0)), closes [#4504](https://github.com/markuplint/markuplint/issues/4504)
* **selector:** match pseudo-class names ASCII case-insensitively ([a50d084](https://github.com/markuplint/markuplint/commit/a50d084171bd74c61762ea0759a8fc5165081ac5)), closes [#4514](https://github.com/markuplint/markuplint/issues/4514)
* **shared:** read the message that Deno raises for a package that is not a dependency ([9ec5386](https://github.com/markuplint/markuplint/commit/9ec538678076bfd6bbf9b74bf716071798b08107))
* **svelte-parser:** keep only the top-level style out of the markup ([26a2761](https://github.com/markuplint/markuplint/commit/26a276177f659f70cc9d585cbede21b60a390cd9))
* **svelte-parser:** mask a leading BOM ([0e712ab](https://github.com/markuplint/markuplint/commit/0e712abecdc27b89fa1206e98f91a1baf7dd070f)), closes [#4488](https://github.com/markuplint/markuplint/issues/4488)
* **svelte-parser:** parse `<style` in attributes and expressions as text ([285bed7](https://github.com/markuplint/markuplint/commit/285bed7fd8a501a20c9b76746ed46421ec97d562)), closes [#4498](https://github.com/markuplint/markuplint/issues/4498)
* **types:** follow the current Permissions Policy definition for iframe[allow] ([1af1d31](https://github.com/markuplint/markuplint/commit/1af1d318ea0c46086bb40a901f6e3249f71bffe8))
* **types:** follow the current text of the HTML and Media Queries standards ([75f92d4](https://github.com/markuplint/markuplint/commit/75f92d4a3eda659c761439b2a386a7d44fadab35)), closes [#f00](https://github.com/markuplint/markuplint/issues/f00) [#ff000080](https://github.com/markuplint/markuplint/issues/ff000080)
* **types:** report the authored text of an invalid enum ([6664b07](https://github.com/markuplint/markuplint/commit/6664b071dfe9627cae725c43932c1eb4ada1493f))
* **vue-parser:** treat a style and a script of the template as code that the compiler removes ([44315f6](https://github.com/markuplint/markuplint/commit/44315f692b852ec85f282d2632cf71e09f830594))

### Features

* **alpine-spec:** declare how Alpine.js renders a literal in a binding ([5f05825](https://github.com/markuplint/markuplint/commit/5f05825989a9caacbd4dd890a2fa6d871a3aa69e))
* **astro-parser:** declare how Astro renders a literal written as code ([8989d17](https://github.com/markuplint/markuplint/commit/8989d179527a8d94e29ff4ed8bece36aafaa6315))
* **github:** list what the spec citation lock PR adds, removes and changes ([c455560](https://github.com/markuplint/markuplint/commit/c455560915fb1a35b73f9611303fe4fdfbd24d24)), closes [#4558](https://github.com/markuplint/markuplint/issues/4558)
* **github:** read the declarations of how a framework renders in the citation monitor ([7592581](https://github.com/markuplint/markuplint/commit/7592581d6380535091c57d8ab20e501972d5fc40))
* **github:** read the sources of every package in the spec citation watch ([7f46b79](https://github.com/markuplint/markuplint/commit/7f46b795fce20ce91b4421f9f1417b5d663634c6)), closes [#4558](https://github.com/markuplint/markuplint/issues/4558) [#4495](https://github.com/markuplint/markuplint/issues/4495)
* **github:** watch the documentation and the sources that the framework tables cite ([#4454](https://github.com/markuplint/markuplint/issues/4454)) ([6a15672](https://github.com/markuplint/markuplint/commit/6a156728baf5b88ccf075e44a0a5a551af282cdb))
* **github:** watch the JSX specification in the spec citation watch ([ccbc7ec](https://github.com/markuplint/markuplint/commit/ccbc7ec74c95efd4427df5cc8a920fbd5ea0b19a))
* **jsx-parser:** say that an attribute value in braces is JavaScript ([1882a60](https://github.com/markuplint/markuplint/commit/1882a6021fffa1cb18e207711aa9f7ff90903785))
* **markuplint:** describe the parse errors of framework parsers in the parseError option ([095b21a](https://github.com/markuplint/markuplint/commit/095b21af53ec0cc03a7e87a9dd9a26669978b74d))
* **mdx-parser:** say that an attribute value in braces is JavaScript ([0617ced](https://github.com/markuplint/markuplint/commit/0617ced5ef17d6a7b3fe012cb4ea4d5ca954fb90))
* **ml-ast:** declare the language of attribute code and how a framework renders a literal ([06961a5](https://github.com/markuplint/markuplint/commit/06961a541de7821d56dc12609bd2d28796707d48))
* **ml-ast:** split the parse error code into parse5's and a framework parser's ([0bef7e8](https://github.com/markuplint/markuplint/commit/0bef7e890bb76e8500d59b5bbc4f868d76d2ef55))
* **ml-config:** add an expression to the value of a pretender attribute ([f66f14c](https://github.com/markuplint/markuplint/commit/f66f14c0ad737f2ce1c732dc675c1f8cee0623c1))
* **ml-core:** make the DOM tree-aware: template content and declarative shadow roots are trees ([651852d](https://github.com/markuplint/markuplint/commit/651852da83052f7a51aab5f2dd06a4f18d19d36a))
* **ml-core:** render a literal in an attribute value as the framework renders it ([f6ff61d](https://github.com/markuplint/markuplint/commit/f6ff61d91d180937db972f908e81d796ca9a4774))
* **ml-spec:** add getSelectDisplaySize ([9788707](https://github.com/markuplint/markuplint/commit/9788707dbefa096d15be09e6baf0657e940400eb))
* **ml-spec:** add movedToHead to the spec for elements a framework places in the head ([c78991c](https://github.com/markuplint/markuplint/commit/c78991c612ed038f6e597a3cc3c06e80d31c47f6))
* **ml-spec:** declare where a template keeps its children, and resolve aria-labelledby per token ([5534b91](https://github.com/markuplint/markuplint/commit/5534b9149db8f7297e50bb4afadab0749c46ff33)), closes [#104](https://github.com/markuplint/markuplint/issues/104)
* **ml-spec:** merge how a framework renders a literal, and skip attributes not output ([1f6b61c](https://github.com/markuplint/markuplint/commit/1f6b61cb5137f4409bd10522c44cd5bff7c6f688))
* **parser-utils:** read a literal in the code of an attribute value ([d83b4a0](https://github.com/markuplint/markuplint/commit/d83b4a091b1e78975ab12b81be7096356a95e9c0))
* **pretenders:** report an attribute written as code as the code ([d4ac594](https://github.com/markuplint/markuplint/commit/d4ac59457e3d992cc32906bfd359c4d4ec8a58ed))
* **pug-parser:** record every value after `=` as the code that it is ([58ae2d8](https://github.com/markuplint/markuplint/commit/58ae2d8a7866aee37a1932d51a05e4feead02435))
* **react-spec:** declare how React renders a literal written as code ([03e3c45](https://github.com/markuplint/markuplint/commit/03e3c45e6a1a372834afe3e52245a749fd87444a))
* **react-spec:** declare that react-dom appends the children of a template to the element ([f439f54](https://github.com/markuplint/markuplint/commit/f439f549dab4a952e43f4838f1bb59bad1524fee))
* **react-spec:** declare the elements that React moves to the head, and add the react-18 spec ([c317c08](https://github.com/markuplint/markuplint/commit/c317c089e3cb202670181ac538acec95b47ae109))
* **rules:** judge an attribute by what the framework renders ([3beee5a](https://github.com/markuplint/markuplint/commit/3beee5ad51e96fc3033b7930fec2889ea5bf18e6))
* **selector:** add the :display-size() pseudo-class ([896349c](https://github.com/markuplint/markuplint/commit/896349c70c7e4c5dc287ff1515b524bcc6921fba))
* **selector:** do not match an attribute that the host does not output ([6f75265](https://github.com/markuplint/markuplint/commit/6f75265fa320ff755015fdc9361c64c89586d076))
* **selector:** stop the combinators, :has() and :closest at the boundary of a tree ([bf459b3](https://github.com/markuplint/markuplint/commit/bf459b3cac8c3681ef5d5ecbcf1e43ad8e53319e))
* **selector:** support :first-child and the first child of a content model category ([2cd992a](https://github.com/markuplint/markuplint/commit/2cd992abe4c0e8895173abb2b62090d766343193))
* **shared:** add missingPackageOf to tell a missing package from a missing dependency ([f1fa430](https://github.com/markuplint/markuplint/commit/f1fa430fbfd2e099a8668879c83d6a334447e653))
* **svelte-parser:** read a quoted expression and an attachment as Svelte does ([c274bef](https://github.com/markuplint/markuplint/commit/c274bef110ebf2df85efe58c18274503821a9fdb))
* **svelte-spec:** declare how Svelte renders a literal written as code ([0211b07](https://github.com/markuplint/markuplint/commit/0211b07f55e1bd80d4614f97274ab9632b5c1088))
* **vue-spec:** declare how Vue renders a literal written as code ([aaff283](https://github.com/markuplint/markuplint/commit/aaff283dceed86bd9e8fde1ffe8d3b37055a826c))
* **vue-spec:** declare that Vue appends the children of a template without a directive to it ([370f2d5](https://github.com/markuplint/markuplint/commit/370f2d5848d693ef8f01c7d3bacaad02a123dfc8))


# [5.4.0](https://github.com/markuplint/markuplint/compare/v5.3.0...v5.4.0) (2026-10-29)

### Bug Fixes

* **file-resolver:** do not run a throwing config file again through require() ([21b2e87](https://github.com/markuplint/markuplint/commit/21b2e87d836baa3e0747dee623845ddfc077c091)), closes [#4413](https://github.com/markuplint/markuplint/issues/4413)
* **file-resolver:** find a Windows path written with forward slashes in the stack ([ea7336c](https://github.com/markuplint/markuplint/commit/ea7336c839365d67a3b0d6427d8d1c2b864769f1)), closes [#4413](https://github.com/markuplint/markuplint/issues/4413)
* **file-resolver:** find the configuration above a nested package.json ([de7c887](https://github.com/markuplint/markuplint/commit/de7c887aebc5ce59bfdad08802ae23554abbda27)), closes [#4405](https://github.com/markuplint/markuplint/issues/4405)
* **file-resolver:** report a config file that fails to load by its own path ([0fafeca](https://github.com/markuplint/markuplint/commit/0fafeca63d28164bcbbd7fecdaeefcb593a2ae7f)), closes [#4413](https://github.com/markuplint/markuplint/issues/4413)
* **file-resolver:** resolve the paths of a configuration from the file that declares it ([b819519](https://github.com/markuplint/markuplint/commit/b819519236e3640b65965376ba2e78ea336e9593)), closes [#4406](https://github.com/markuplint/markuplint/issues/4406)
* **file-resolver:** search the ancestors of a target whose directory does not exist ([75bdf1c](https://github.com/markuplint/markuplint/commit/75bdf1c7affce5eab88c091ca6a031c89ae29840)), closes [#4412](https://github.com/markuplint/markuplint/issues/4412)
* **markuplint:** skip the config search when it is disabled ([e2e8da9](https://github.com/markuplint/markuplint/commit/e2e8da9a81fb113b726fc30877b16cfab4d53736)), closes [#4409](https://github.com/markuplint/markuplint/issues/4409)
* **markuplint:** watch a config file the search found broken ([1a51145](https://github.com/markuplint/markuplint/commit/1a51145b3eb34c18c0475205466b608787352b66)), closes [#4413](https://github.com/markuplint/markuplint/issues/4413)
* **ml-config:** rebase a hand-written pretender filePath that has no line and column ([dcb49ac](https://github.com/markuplint/markuplint/commit/dcb49acfd3546cc3e7f4bb2951e4e43a28b0f5bd)), closes [#4406](https://github.com/markuplint/markuplint/issues/4406)
* **ml-spec:** keep roles that are not permitted and align the accessible name with AccName ([6c38c60](https://github.com/markuplint/markuplint/commit/6c38c60971690edec8b6453e50c76146eb10deb2)), closes [#4408](https://github.com/markuplint/markuplint/issues/4408)
* **rules:** do not report descendant attributes that take part in a text alternative ([46002a7](https://github.com/markuplint/markuplint/commit/46002a75e06f877938d134ce0958a625e5d989d3)), closes [#4408](https://github.com/markuplint/markuplint/issues/4408)
* **website:** make the website type-check pass ([e2746cc](https://github.com/markuplint/markuplint/commit/e2746cceebb18daa728888c009f07a6d85b68bd1))

### Features

* **ml-core:** expose what the accessible name computation reaches ([2a29d84](https://github.com/markuplint/markuplint/commit/2a29d84ca196ad1808ede49e75796df7c599d2e8)), closes [#4408](https://github.com/markuplint/markuplint/issues/4408)
* **shared:** keep the cause of a ConfigLoadError ([bc4da29](https://github.com/markuplint/markuplint/commit/bc4da2968f1fc0df094302196f652d1d22235659)), closes [#4413](https://github.com/markuplint/markuplint/issues/4413)


# [5.3.0](https://github.com/markuplint/markuplint/compare/v5.2.0...v5.3.0) (2026-10-21)

### Bug Fixes

* **astro-parser:** detect a frontmatter fence with trailing spaces and pin the guard boundaries ([23e6e0c](https://github.com/markuplint/markuplint/commit/23e6e0c3628ed3c9b3bad20d9381a505919146b1))
* **astro-parser:** do not report a root that is neither a component nor an element ([fdf141b](https://github.com/markuplint/markuplint/commit/fdf141b02eb0c9bb26812c4be748feac1c1584d6))
* **astro-parser:** migrate to astro-eslint-parser v3 ([f76792a](https://github.com/markuplint/markuplint/commit/f76792a01f823bb4e29103d1b4ce7ef6e33c8bda))
* **file-resolver:** cache the auto-load promise so a mid-load cache clear is not undone ([1f1b40e](https://github.com/markuplint/markuplint/commit/1f1b40e4020dfe51310f73e7c89bc887a4ad04d4))
* **file-resolver:** pass the working directory to the lint-time disambiguation ([542cc62](https://github.com/markuplint/markuplint/commit/542cc6272ab8922116bda7d87bb4c9ccb984c3f1)), closes [#4269](https://github.com/markuplint/markuplint/issues/4269)
* **file-resolver:** resolve a lone scanned component against the file's imports ([c37e922](https://github.com/markuplint/markuplint/commit/c37e922eed92876dd963dd74e9990a4a0da68ccc))
* **github:** report a removed page, and match a text fragment the way a browser does ([e707259](https://github.com/markuplint/markuplint/commit/e70725940d3722d1e871d522b1652621dd9c5ca6))
* **github:** retry unreachable spec pages before failing the check ([02c7d35](https://github.com/markuplint/markuplint/commit/02c7d353037f9cf0c04bb11aa3c5827c129a7231))
* **html-parser:** treat xmp content as RAWTEXT ([cbf0d18](https://github.com/markuplint/markuplint/commit/cbf0d181dc64b44a885fbe32e961304548fe708b)), closes [#4180](https://github.com/markuplint/markuplint/issues/4180)
* **html-spec:** disallow the value attribute where input must omit it ([8c9a41d](https://github.com/markuplint/markuplint/commit/8c9a41d45785fe3911d6cb9fc7a81ee64e1c8c1d))
* **jsx-parser:** read a tag whose name starts with `$`, `_` or a non-ASCII letter ([ff9f42e](https://github.com/markuplint/markuplint/commit/ff9f42e7b601ac49a82caee56dbfbc0305f26ef9))
* make lint-check pass under oxfmt 0.72.0 ([7b7144f](https://github.com/markuplint/markuplint/commit/7b7144fdee46c522e54bc2af1700580f966e6121))
* make published packages loadable from require() and put types first ([723106f](https://github.com/markuplint/markuplint/commit/723106f51aac4e60dc02db2c1a894617368b0253)), closes [#4198](https://github.com/markuplint/markuplint/issues/4198)
* **markuplint:** build the lint AST mapping only when debug is on ([abdbfeb](https://github.com/markuplint/markuplint/commit/abdbfeb9f88ca11e07b47c279a9d793cc46c47c2))
* **markuplint:** honor the debug option in the MLEngine constructor ([d33d3c8](https://github.com/markuplint/markuplint/commit/d33d3c87a1c8e0c04ee921945ed7488a51ab79c4)), closes [this.#options](https://github.com/this./issues/options)
* **markuplint:** match a suppression scope of the form tag[attr] with a capital or a digit ([372f313](https://github.com/markuplint/markuplint/commit/372f3138addfbd700b076871e38e1b4fd64e4430))
* **markuplint:** write and read a scope of a suppression for a name with a `.` ([62c0f3c](https://github.com/markuplint/markuplint/commit/62c0f3c451b45a74491b46be5dc645cbe8b60f18))
* **markuplint:** write and read the names of a scope as identifiers of CSS ([447fee3](https://github.com/markuplint/markuplint/commit/447fee3362774f273b045fa7996846aa4294360a))
* **mdx-parser:** read a tag whose name starts with `$`, `_` or a non-ASCII letter ([4ecfe45](https://github.com/markuplint/markuplint/commit/4ecfe455a83cb4f0c9ef496964d91c817e03e5c1))
* **ml-core:** add MLElement.isCustomElement so :model() matches #custom ([befdf3b](https://github.com/markuplint/markuplint/commit/befdf3be6623331b4fc5dca773df6ba745ea10ee)), closes [#custom](https://github.com/markuplint/markuplint/issues/custom)
* **ml-core:** decide by the name that the DOM gives an attribute ([68f732c](https://github.com/markuplint/markuplint/commit/68f732ce3eec1203fbed479af1f1488e5f272a47))
* **ml-core:** make the type selector and the pretender guard read `isNativeTag` of the parser ([9f7877f](https://github.com/markuplint/markuplint/commit/9f7877f10a02d86e5efe5254b414ef232f08c2a6))
* **ml-core:** match attribute names case-insensitively in getAttributeToken ([418e627](https://github.com/markuplint/markuplint/commit/418e627d6f7402136654ed6f1007b06ad6da3d86)), closes [#4180](https://github.com/markuplint/markuplint/issues/4180)
* **ml-core:** read a prefixed name as the HTML parser does and match Vue props by either spelling ([fe6cd8f](https://github.com/markuplint/markuplint/commit/fe6cd8f949fd28212e2123e4129c8dc3d7b0404f))
* **ml-core:** tell the selector whether the document tells the case of a tag name apart ([f0a9c17](https://github.com/markuplint/markuplint/commit/f0a9c1783bd237f307647f0b3cb978edeb814037))
* **ml-core:** treat a pretender target that is a component name as a component ([f20dc1b](https://github.com/markuplint/markuplint/commit/f20dc1be225e2f2e90f2c721bc2c10e8847b9809))
* **ml-spec:** ask the element whether a name is the attribute, and keep the spelling of a directive ([e414513](https://github.com/markuplint/markuplint/commit/e414513598bf068c323dc335b4177c63941d5775))
* **ml-spec:** keep the results of getSpecByTagName for each list of specs ([3322329](https://github.com/markuplint/markuplint/commit/33223295d7990561a8686a80029706c096e65666))
* **parser-utils:** map an IDL name by its exact spelling ([3eac033](https://github.com/markuplint/markuplint/commit/3eac033da5d20884bf00f4defeccb3be9c7d44bf))
* **pretenders:** count the nested namespaces the same for the alias and the member tag ([73dcd4a](https://github.com/markuplint/markuplint/commit/73dcd4ae3b02f0e0dedd932debfc796a5c914e52))
* **pretenders:** do not resolve a name imported from a package to a same-named component ([bf78213](https://github.com/markuplint/markuplint/commit/bf782137eff6acc4602518dd084dba5f3fa65781))
* **pretenders:** do not take a missing dependency of a parser for the parser not installed ([b631323](https://github.com/markuplint/markuplint/commit/b631323e9fb9ad04b2d26bfe3ae9298d80b5bd92)), closes [#4352](https://github.com/markuplint/markuplint/issues/4352)
* **pretenders:** drop the scanned components of a name imported from a package ([4fd028c](https://github.com/markuplint/markuplint/commit/4fd028cc50d81580bf09b4926d02a3b0f305f14b))
* **pretenders:** end the chain at a package that is not installed ([7490215](https://github.com/markuplint/markuplint/commit/749021595b031b0dc05664d58e1bf95efbe48ee1)), closes [#4264](https://github.com/markuplint/markuplint/issues/4264)
* **pretenders:** escape every name of an alias as one tag name in its selector ([24f1f58](https://github.com/markuplint/markuplint/commit/24f1f587bdf49dbeefa18e304219c862a92b0a33)), closes [#4352](https://github.com/markuplint/markuplint/issues/4352)
* **pretenders:** follow dynamic import() in JSX/TSX during auto scan ([5a2e2e9](https://github.com/markuplint/markuplint/commit/5a2e2e98875451afebba21ab9e10b5a074edd47c))
* **pretenders:** follow star re-exports in a project under node_modules ([70df060](https://github.com/markuplint/markuplint/commit/70df060e90b7996ffef4d0ac1a14d4f72500f38e)), closes [#4269](https://github.com/markuplint/markuplint/issues/4269)
* **pretenders:** follow the symlink of a workspace package under node_modules ([5fece6b](https://github.com/markuplint/markuplint/commit/5fece6bdbf97363329c9187094b5afa74b376e69)), closes [#4265](https://github.com/markuplint/markuplint/issues/4265)
* **pretenders:** give a pretender to a lazy variable and a namespace member tag ([ff47d09](https://github.com/markuplint/markuplint/commit/ff47d097f4fc699cc38024ff9a019e3b82fef95b)), closes [#4315](https://github.com/markuplint/markuplint/issues/4315)
* **pretenders:** judge a package file only by the path below the project root ([c472c01](https://github.com/markuplint/markuplint/commit/c472c01dd5fc22771e33dcb753f75e6ede86fb6d))
* **pretenders:** match a lazily loaded component to the file it loads ([5f1a358](https://github.com/markuplint/markuplint/commit/5f1a3584923ea187eca81076dcbbc556b29273d6)), closes [#4292](https://github.com/markuplint/markuplint/issues/4292)
* **pretenders:** migrate parse-imports to the es-module-lexer v3 API ([7f445f3](https://github.com/markuplint/markuplint/commit/7f445f30b83a0f869e4b984db12edba6e8bdab78))
* **pretenders:** name a dynamic import by its loader's name and by the awaited import it is read in ([1322d31](https://github.com/markuplint/markuplint/commit/1322d31ccc646585983205a361ef9c80761240b7)), closes [#4323](https://github.com/markuplint/markuplint/issues/4323) [#4324](https://github.com/markuplint/markuplint/issues/4324) [#4325](https://github.com/markuplint/markuplint/issues/4325) [#4328](https://github.com/markuplint/markuplint/issues/4328) [#4330](https://github.com/markuplint/markuplint/issues/4330)
* **pretenders:** resolve `<m.default />` of a namespace to its component ([7b27881](https://github.com/markuplint/markuplint/commit/7b2788142e01480f867857498b4de5bff940caa3)), closes [#await](https://github.com/markuplint/markuplint/issues/await)
* **pretenders:** resolve a component under the name the linted file imports it as ([7b0a73c](https://github.com/markuplint/markuplint/commit/7b0a73cbd6fb56d3771d504c13f9147d0b8ee855))
* **pretenders:** resolve a dotted tag through an import that has the whole name first ([b4642f2](https://github.com/markuplint/markuplint/commit/b4642f2775b1146ba5cc956fcc653a35ca0dfaa3))
* **pretenders:** resolve a Vue tag to a component the way Vue does ([94c2cdb](https://github.com/markuplint/markuplint/commit/94c2cdbb212955071ed0580a583f16190f58afd0)), closes [VueParser#isNativeTag](https://github.com/VueParser/issues/isNativeTag)
* **pretenders:** resolve aliased loaders, awaited whole modules and exported lazy components ([20be254](https://github.com/markuplint/markuplint/commit/20be254356a92d5ae0c3b7eed85a45bb9da68484))
* **pretenders:** resolve the imports that a held loader, a Svelte await block and a tsx script make ([73f51a6](https://github.com/markuplint/markuplint/commit/73f51a663a12d4aaa9884db2936c80cbf5e77676)), closes [#await](https://github.com/markuplint/markuplint/issues/await) [#4322](https://github.com/markuplint/markuplint/issues/4322) [#4327](https://github.com/markuplint/markuplint/issues/4327) [#4359](https://github.com/markuplint/markuplint/issues/4359)
* **pretenders:** resolve the real path of a package link as TypeScript does ([d444b12](https://github.com/markuplint/markuplint/commit/d444b129c2585cd2570737830e599ee9950d20d7))
* **pretenders:** retry failed lexer init and rethrow fatal parse errors ([04f65ae](https://github.com/markuplint/markuplint/commit/04f65ae7732423647416bab831cd0818d86e2ada))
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
* **selector:** compare a type name with a Vue component by the spelling-free rule ([60ab690](https://github.com/markuplint/markuplint/commit/60ab69090c53daf42be95320705ce137bd84656e)), closes [SelectorElement#tagNameKind](https://github.com/SelectorElement/issues/tagNameKind)
* **selector:** compare tag names as written in documents that tell their case apart ([5c86cad](https://github.com/markuplint/markuplint/commit/5c86cada9b5a446500cfe446eff1ed7c64f367bc))
* **selector:** match a prefixed attribute by its local name as well ([a9beb11](https://github.com/markuplint/markuplint/commit/a9beb112b87bf9ade372ede0fe0d7958d05027fc))
* **selector:** match a Vue prop by either spelling in a regular expression selector ([5a5cf2d](https://github.com/markuplint/markuplint/commit/5a5cf2dad45d609d58cc689129544228dfdf7e38))
* **selector:** read #custom of :model() from SelectorElement.isCustomElement ([45b1e38](https://github.com/markuplint/markuplint/commit/45b1e38893d08206a7dcd52039781b1f0ba0cea5)), closes [#custom](https://github.com/markuplint/markuplint/issues/custom) [#custom](https://github.com/markuplint/markuplint/issues/custom)
* supersede no-input-file-value with no-disallowed-attr ([2450fa1](https://github.com/markuplint/markuplint/commit/2450fa11c6cd0c32271ccfaed237fbd3b4b31953))
* **svelte-parser:** do not report a root that is neither a component nor an element ([b8b78e5](https://github.com/markuplint/markuplint/commit/b8b78e52ebf8f0b4d22f72e4ae65b9cbe4026d5b))
* **svelte-parser:** read the content of the shorthand await block and cut the clauses in place ([481b3b4](https://github.com/markuplint/markuplint/commit/481b3b48a1867f1050540993988a3367aa58385a)), closes [#await](https://github.com/markuplint/markuplint/issues/await)
* **vue-parser:** do not report a root that is neither a component nor an element ([325825f](https://github.com/markuplint/markuplint/commit/325825ffa5a3e7d23f4b38fc1d5d80cf9fbeeacc))
* **vue-parser:** take every tag that Vue resolves to a component for one ([0e79724](https://github.com/markuplint/markuplint/commit/0e79724b292344c0cf2dc0ca82d173d0e0add462))

### Features

* **astro-parser:** answer what a component name is by the rule of Astro ([5399070](https://github.com/markuplint/markuplint/commit/5399070fa1797cbd502379e9c469aba51693b92b))
* **create-rule:** add the package entry point for the programmatic API ([1b2b1c0](https://github.com/markuplint/markuplint/commit/1b2b1c0fa7ccc959cc69787103e19e475544e621))
* **github:** watch the spec passages that rules cite ([c0203d1](https://github.com/markuplint/markuplint/commit/c0203d14d9db3168d9720375c08edaeed2691aa0))
* **jsx-parser:** answer what a component name is by the rule of JSX compilers ([a2d2b8e](https://github.com/markuplint/markuplint/commit/a2d2b8e07d1c049cebece7e276fbc7d19142f973))
* **jsx-parser:** declare attribute names as case-sensitive ([6aa2da0](https://github.com/markuplint/markuplint/commit/6aa2da0b93680b089ecaf0a36720ebb8b9f71e97)), closes [#4229](https://github.com/markuplint/markuplint/issues/4229)
* **mdx-parser:** answer what a component name is by the rule of JSX ([c29c5af](https://github.com/markuplint/markuplint/commit/c29c5af5455d3253bee0915075f09a49a68b2ebe))
* **mdx-parser:** declare attribute names as case-sensitive ([f5a6f21](https://github.com/markuplint/markuplint/commit/f5a6f214bb229cdb306f0bc49b394b1b32aea283)), closes [#4229](https://github.com/markuplint/markuplint/issues/4229)
* **ml-ast:** add `MLParser#isNativeTag` so a parser can say which tags are native ([5a03c92](https://github.com/markuplint/markuplint/commit/5a03c9249ccd504e041503b928ec674eb8ac5e1c))
* **ml-ast:** add attrNameCaseSensitive to the MLParser contract ([e2f00c7](https://github.com/markuplint/markuplint/commit/e2f00c742194759e524ea750ac35f4d10f804845)), closes [#4229](https://github.com/markuplint/markuplint/issues/4229)
* **ml-ast:** add componentNameVariants and isComponentName to MLParser ([7b8f09b](https://github.com/markuplint/markuplint/commit/7b8f09b4d07bc1e4414ccb138f604107ede3ba19))
* **ml-config:** add `localName` to `Pretender` ([0e8fd45](https://github.com/markuplint/markuplint/commit/0e8fd4579d1e56e3f4631bae69e88346414204bc)), closes [#4289](https://github.com/markuplint/markuplint/issues/4289)
* **ml-core:** ask whether a name is a prefix of an attribute, and keep suggesting the property ([bd195ef](https://github.com/markuplint/markuplint/commit/bd195ef6ededb80482c642a86360c5f932f8b91b))
* **ml-core:** expose attrNameCaseSensitive on MLDocument ([d73a2fd](https://github.com/markuplint/markuplint/commit/d73a2fdc337425e6203da696abe785172f7b277d)), closes [#4229](https://github.com/markuplint/markuplint/issues/4229)
* **ml-core:** read the parser's name rules through the document ([b4f03ea](https://github.com/markuplint/markuplint/commit/b4f03eaff13f52421993bbec490330a4039ee850)), closes [MLElement#tagNameKind](https://github.com/MLElement/issues/tagNameKind)
* **parser-utils:** add isComponentName to tell a component name from an element name ([3385e5b](https://github.com/markuplint/markuplint/commit/3385e5b874290ec6c9d23c769d50e8741a0ce8af))
* **parser-utils:** add the attrNameCaseSensitive parser option ([d494501](https://github.com/markuplint/markuplint/commit/d49450161f5de6dfcd8e035db5b39eeb3815d396)), closes [#4229](https://github.com/markuplint/markuplint/issues/4229)
* **parser-utils:** let a parser decide which character starts a tag name ([720022f](https://github.com/markuplint/markuplint/commit/720022ff33bd103c20827e232acb16a0da8230bc))
* **parser-utils:** let a parser own the rule of its component names ([92d5048](https://github.com/markuplint/markuplint/commit/92d5048a174bfa39e0624ece4ec71e0b00a2bae0)), closes [Parser#isComponentName](https://github.com/Parser/issues/isComponentName)
* **parser-utils:** let a parser say how an attribute name gets into the DOM ([abd81e5](https://github.com/markuplint/markuplint/commit/abd81e5d20f4ffeb0ba878e77fd4122c1a803a9f))
* **pretenders:** give a pretender to a default export without a name ([25ab448](https://github.com/markuplint/markuplint/commit/25ab44886e64bdd6dbd5dbeceaa65cd9d0210737)), closes [#4289](https://github.com/markuplint/markuplint/issues/4289)
* **selector:** match an attribute name as the host says the DOM does ([23cc921](https://github.com/markuplint/markuplint/commit/23cc921c364705b059f96b10ac836fac234dfbd3))
* **shared:** add asciiLowerCase ([c040680](https://github.com/markuplint/markuplint/commit/c040680b6818500f82657bfc2cea4dc169c1d27c))
* **shared:** add the name rules of a component in a Vue template ([fea50ef](https://github.com/markuplint/markuplint/commit/fea50ef09a4c66412603aa1e2bf2a3afc29566ed))
* **svelte-parser:** report the await blocks of the template from the component scanner ([4185f5f](https://github.com/markuplint/markuplint/commit/4185f5f4a62f399fb46d7045ccf965a311bc6555)), closes [#await](https://github.com/markuplint/markuplint/issues/await)
* **vue-parser:** report the lang of the script setup block from the component scanner ([45a8273](https://github.com/markuplint/markuplint/commit/45a827388329cc4beb8c245e23c500d267648412))

### Performance Improvements

* **file-resolver:** cache auto-load misses to skip repeated module resolution ([91931ca](https://github.com/markuplint/markuplint/commit/91931caf078c815c0e456dde51f0230b6d782c9d))
* **file-resolver:** group the config search debug calls under one guard ([0353e02](https://github.com/markuplint/markuplint/commit/0353e029f79471b8b5495a4ae83edea58ab8cfe3))
* **markuplint:** group the engine debug calls under one guard ([15c0888](https://github.com/markuplint/markuplint/commit/15c088879400cf1aa0355c260c63a8eb3af4e86a))
* **markuplint:** skip debug maps without lint listeners ([205bff7](https://github.com/markuplint/markuplint/commit/205bff712bb4a7d42d92b6927ebef5eeb7401dd5))
* **ml-core:** guard debug logging on the rule mapper and verify paths ([1a6249f](https://github.com/markuplint/markuplint/commit/1a6249f333e2dc75d65607b5059f9d8d647e7b3b))
* **parser-utils:** skip debug maps when logging is disabled ([47466b0](https://github.com/markuplint/markuplint/commit/47466b00d5d4c4fc121ed55d22e11540cd1ed0cd))
* **pretenders:** tokenize the source once to find the scanned components it names ([6f82630](https://github.com/markuplint/markuplint/commit/6f826306424c6bbb849b27c1f18f79a2dcd09e77))
* **rules:** guard debug logging in permitted-contents and attribute checks ([db3281e](https://github.com/markuplint/markuplint/commit/db3281e048cdecfae6a51cb50b3bfb2f19a73e5c))
* **selector:** read the debug flag once per match and pass it down ([1e99fc0](https://github.com/markuplint/markuplint/commit/1e99fc095aa57c9cadf08a55e109a1f75c0b31ca))
* **selector:** reuse the logger flags until debug is enabled or disabled ([2812ec0](https://github.com/markuplint/markuplint/commit/2812ec09b39006a66eca9702a242266cb951ae6d))
* **types:** guard debug logging so a disabled logger builds no arguments ([eb6d82a](https://github.com/markuplint/markuplint/commit/eb6d82a9d368e12015db8a1ae97e2655ce818f89))

### Reverts

* **ml-spec:** leave is-exposed as it was on dev ([ce4c5c8](https://github.com/markuplint/markuplint/commit/ce4c5c833ca542bcfef8460d1a8228c2a3144f87))


# [5.2.0](https://github.com/markuplint/markuplint/compare/v5.1.1...v5.2.0) (2026-10-13)

### Bug Fixes

- **ml-core:** resolve the namespace of a component and the children given to it ([00ecbba](https://github.com/markuplint/markuplint/commit/00ecbbae6095dd8eb7d10148633d6610bed7f1e2))
- **ml-core:** return the DOM values from MLAttr.namespaceURI ([05467ad](https://github.com/markuplint/markuplint/commit/05467ad28d61ae0a272c8335db9a0b2f614e5592))
- **parser-utils:** do not enter a namespace by the name of an authored element ([40e4d2d](https://github.com/markuplint/markuplint/commit/40e4d2d5065a7831721495d9ef2672fdddb51d93))
- **pretenders:** state the namespace of a slot wrapper ([defa163](https://github.com/markuplint/markuplint/commit/defa163dd16585e6b1be823a0a8afc64aba43c78))
- **pug-parser:** do not enter a namespace by the name of an authored element ([4d11916](https://github.com/markuplint/markuplint/commit/4d11916346c357b3a55d09b49cbd47e88c6dec70))
- **selector:** do not match a namespaced attribute selector against an attribute without a namespace ([8843348](https://github.com/markuplint/markuplint/commit/8843348c2f475b408718cbcc624de5a6b37a26e7))
- use caret ranges for third-party dependencies of published packages ([5fb5d2e](https://github.com/markuplint/markuplint/commit/5fb5d2ee81eaeea45fe7256a40dd41c95ff0d672))

### Features

- **astro-parser:** report the namespace of a slot wrapper ([798c429](https://github.com/markuplint/markuplint/commit/798c429eceecf7bc2b2498c568116d91bcc79178))
- **ml-config:** accept html and math as the namespace of a pretender ([ae92924](https://github.com/markuplint/markuplint/commit/ae929246e1095400d43512bca82502e068d02fa8))
- **parser-utils:** add getChildNamespace and getNamespaceBelow ([88cbab7](https://github.com/markuplint/markuplint/commit/88cbab7755d4efcdc6ac8a0f6d61d209f80802e6))
- **svelte-parser:** report the namespace of a slot wrapper ([557503d](https://github.com/markuplint/markuplint/commit/557503d1fd6ddccf5e2e9bf864b8ab07e7d3c7e6))
- **vue-parser:** report the namespace of a slot wrapper ([9baec0b](https://github.com/markuplint/markuplint/commit/9baec0b3611bd8f378933d1d8e82de2384627252))

## [5.1.1](https://github.com/markuplint/markuplint/compare/v5.1.0...v5.1.1) (2026-10-09)

### Bug Fixes

- **file-resolver:** import preset JSON with a type attribute ([92cf368](https://github.com/markuplint/markuplint/commit/92cf368fceaaf64a324b9d719d10b4fa37ac776e))
- **file-resolver:** throw ConfigLoadError when a preset cannot be loaded ([cf51090](https://github.com/markuplint/markuplint/commit/cf510906400b3150c2693a85cd75877227b85419))
- **markuplint:** fail a file whose config cannot be loaded instead of passing it ([4579d89](https://github.com/markuplint/markuplint/commit/4579d890e4b3e18f34fbe91f8b8d7f59ca886e92))
- **pretenders:** follow barrel re-exports in pretenders.auto ([521c110](https://github.com/markuplint/markuplint/commit/521c110a39a59abf691b481fc4d481718e4843c0)), closes [#4097](https://github.com/markuplint/markuplint/issues/4097)
- **rules:** check pretenders against content models that include #custom ([d70aa26](https://github.com/markuplint/markuplint/commit/d70aa2666c2318daaab4585aed62db00e5fd9a45))

# [5.1.0](https://github.com/markuplint/markuplint/compare/v5.0.1...v5.1.0) (2026-10-08)

### Bug Fixes

- **astro-parser:** keep XML-namespaced attributes as static attributes ([4cc4253](https://github.com/markuplint/markuplint/commit/4cc4253c18f0b190177a79290a170996d1db8d02)), closes [#4058](https://github.com/markuplint/markuplint/issues/4058)
- **language-server:** release the engine of a closed document ([35d584b](https://github.com/markuplint/markuplint/commit/35d584b00164648364dd5ad488cf8daff6529212)), closes [#4090](https://github.com/markuplint/markuplint/issues/4090)
- **language-server:** stop serving a document as soon as its close arrives ([0c4e729](https://github.com/markuplint/markuplint/commit/0c4e72904e69aa2d0d4450236af9d5c8321a79d6))
- **markuplint:** poll for file changes under Deno ([ccfeea1](https://github.com/markuplint/markuplint/commit/ccfeea1e1726fda526deff979cafac5093f179bb))
- **markuplint:** re-resolve the pretenders that depend on the source on setCode ([525404e](https://github.com/markuplint/markuplint/commit/525404e296b1936ef86e48d03f79479071c7e7d0)), closes [#4064](https://github.com/markuplint/markuplint/issues/4064)
- **ml-config:** accept omitIfMissing in the fromAttr value of the JSON Schema ([92f647a](https://github.com/markuplint/markuplint/commit/92f647a47ecc9c541db777f248df73e1135e0584))
- **ml-config:** add omitIfMissing to the fromAttr value of a pretender attribute ([2f1ba7a](https://github.com/markuplint/markuplint/commit/2f1ba7a6f388831a8b25dce453bb4cff7200fae4))
- **ml-core:** compute the accessible name of a pretender from what it renders ([22ea8f9](https://github.com/markuplint/markuplint/commit/22ea8f9da831a06084e5748ec5db44c6e1e66e24)), closes [#4056](https://github.com/markuplint/markuplint/issues/4056)
- **ml-core:** ignore the children of a component that never renders them in its name ([9867097](https://github.com/markuplint/markuplint/commit/986709732e69ed2bc63d7261efbaeb1567ab6505)), closes [#4056](https://github.com/markuplint/markuplint/issues/4056)
- **ml-core:** mark the slot content mutable when any of several slots has unknown content ([b657ab9](https://github.com/markuplint/markuplint/commit/b657ab97de39242ba3d26d5484693230d89400aa))
- **ml-core:** narrow getNodeStoreFor()'s parameter to MLDocument ([bbdbc44](https://github.com/markuplint/markuplint/commit/bbdbc444a2e5267418ef8adedb9e3e40aa42b6e6)), closes [#4081](https://github.com/markuplint/markuplint/issues/4081) [/github.com/markuplint/markuplint/pull/4081#discussion_r4162890932](https://github.com//github.com/markuplint/markuplint/pull/4081/issues/discussion_r4162890932)
- **ml-core:** omit a forwarded attribute the usage site does not write ([7be4d86](https://github.com/markuplint/markuplint/commit/7be4d867ed95f6e50f68a7bd267bf693a18e7c4c))
- **ml-core:** scope NodeStore per document instead of a process-wide singleton ([71e2042](https://github.com/markuplint/markuplint/commit/71e204262261ca4317bb1fbe8967e998dd24628f))
- **ml-spec:** read option, SVG title and control text through the accname resolver ([4c66d1f](https://github.com/markuplint/markuplint/commit/4c66d1fb960e746dc9f3c6cec0c8b3c9284a657e))
- **ml-spec:** read the SVG title and select options through the accname resolver ([0a7c162](https://github.com/markuplint/markuplint/commit/0a7c162a83a553d7872388184ea0020735def6fb)), closes [#4067](https://github.com/markuplint/markuplint/issues/4067)
- **pretenders:** compose attributes through a chain of components and resolve forwarded props ([d348cec](https://github.com/markuplint/markuplint/commit/d348cec5131d9eec41a0a4d994cfc9272f46dd6e))
- **pretenders:** compose slots and contents through a chain of components ([ac6147f](https://github.com/markuplint/markuplint/commit/ac6147f4caee1a61d40c7925321fb0cdb64a88b8)), closes [#4057](https://github.com/markuplint/markuplint/issues/4057)
- **pretenders:** do not compose again when a chain of components comes back to itself ([5fe0906](https://github.com/markuplint/markuplint/commit/5fe0906e6a791e1205eebe2f5ae3b7531049357f))
- **pretenders:** hold the `pretenders.auto` import depth cap for JSX/TSX ([bb41901](https://github.com/markuplint/markuplint/commit/bb41901a3144cee48e646144a03ae254b80d4ba0)), closes [#4066](https://github.com/markuplint/markuplint/issues/4066)
- **pretenders:** keep slots: null for a component with no attributes ([b786f18](https://github.com/markuplint/markuplint/commit/b786f18513315793c3c8dee0ea5c6e8b3fa7ef27)), closes [#4082](https://github.com/markuplint/markuplint/issues/4082)
- **pretenders:** stop pretender false positives in the JSX and template scanners ([6f3f589](https://github.com/markuplint/markuplint/commit/6f3f589f42d91748230e9ca7113103c6fbff7a55)), closes [#4054](https://github.com/markuplint/markuplint/issues/4054)
- **rules:** count owned elements rendered by a pretended component in require-owned-elements ([87ae63d](https://github.com/markuplint/markuplint/commit/87ae63d65196829c3908f4c3c74ceffb2fedc60d)), closes [#4068](https://github.com/markuplint/markuplint/issues/4068)
- **rules:** hold permitted-contents condition cache weakly by specs ([9b3200e](https://github.com/markuplint/markuplint/commit/9b3200e49cab314f978b8753c56463a2025d8bd0))
- **rules:** skip require-accessible-name when unknown pretender content may be the name ([f82b254](https://github.com/markuplint/markuplint/commit/f82b25451f4e1f1da67a568444fce9d51709378e)), closes [#4069](https://github.com/markuplint/markuplint/issues/4069)
- **svelte-parser:** treat only known prefixes as directives in the scanned attributes ([c75b999](https://github.com/markuplint/markuplint/commit/c75b999c4aa30aae73777eeec37f45a989c10c58)), closes [#4058](https://github.com/markuplint/markuplint/issues/4058)
- **vue-parser:** merge a static and a bound attribute of the same name ([4adc718](https://github.com/markuplint/markuplint/commit/4adc718e99768a06deee3dae2b1a92dd86d1f9fa)), closes [#4058](https://github.com/markuplint/markuplint/issues/4058)

### Features

- **astro-parser:** report an attribute with an expression value as dynamic ([18f0985](https://github.com/markuplint/markuplint/commit/18f0985d1877be0f9b2821ba555f1896a2379307)), closes [#4058](https://github.com/markuplint/markuplint/issues/4058)
- **astro-parser:** report the expression of a dynamic attribute and the spreads of the root ([994b3bb](https://github.com/markuplint/markuplint/commit/994b3bb8f8a83f8cf1596d63174d1b21257625d7))
- **astro-parser:** report the slot wrappers and the direct children of the root ([2572e32](https://github.com/markuplint/markuplint/commit/2572e328789631df2903b3d730210aff65502d42)), closes [#4054](https://github.com/markuplint/markuplint/issues/4054)
- describe pretender slots, contents, and dynamic attributes in the config schema ([b5d613f](https://github.com/markuplint/markuplint/commit/b5d613f32e2cf42118787fc46194e8b41a97a56d)), closes [#4054](https://github.com/markuplint/markuplint/issues/4054)
- **file-resolver:** add createPretenderResolver for one lint target across edits ([e8e2e55](https://github.com/markuplint/markuplint/commit/e8e2e55c523d38e0bacf54a8229bba6c1b91d6e4)), closes [#4064](https://github.com/markuplint/markuplint/issues/4064)
- **file-resolver:** pass `pretenders.auto.depth` on to `autoScan` ([dad6334](https://github.com/markuplint/markuplint/commit/dad63348db7336b47b0287246dd29a36de97ee3a)), closes [#4066](https://github.com/markuplint/markuplint/issues/4066)
- **file-resolver:** report the files a pretenders resolution depends on ([9257322](https://github.com/markuplint/markuplint/commit/92573229d0493387380adab6c7ecba1b902a2869)), closes [#4065](https://github.com/markuplint/markuplint/issues/4065)
- **language-server:** add a language server that runs on any LSP client ([ab03edc](https://github.com/markuplint/markuplint/commit/ab03edc35457b6502a9d55e176a8adca5427f796))
- **markuplint:** watch the files that pretenders.scan and auto read ([b4c63ef](https://github.com/markuplint/markuplint/commit/b4c63ef246cb42ecd1b943de46dca1f58738a701)), closes [#4065](https://github.com/markuplint/markuplint/issues/4065)
- **ml-config:** accept an object with `depth` for `pretenders.auto` ([42df9b5](https://github.com/markuplint/markuplint/commit/42df9b5a7d922c60bafc2c581e9e7c3a0230ac3b)), closes [#4066](https://github.com/markuplint/markuplint/issues/4066)
- **ml-config:** add a dependencies sink to the pretender scan options ([e6432c0](https://github.com/markuplint/markuplint/commit/e6432c01a7adb6de3cb788a43dcb1ca4555b706a)), closes [#4065](https://github.com/markuplint/markuplint/issues/4065)
- **ml-config:** add dynamic attribute values and slot contents to pretenders ([4f509b2](https://github.com/markuplint/markuplint/commit/4f509b246a0de3d1b598171833e084f390c7f192)), closes [#4054](https://github.com/markuplint/markuplint/issues/4054)
- **ml-core:** build slot wrappers and static contents for pretenders ([7770c19](https://github.com/markuplint/markuplint/commit/7770c197e76f6cc6f1f8380c4b8221d9e878e058)), closes [#4054](https://github.com/markuplint/markuplint/issues/4054)
- **ml-core:** let setCode swap in pretenders within the same re-parse ([0b8a3c5](https://github.com/markuplint/markuplint/commit/0b8a3c5e8b9ce048dedae43e8ba1cc91f9ec5e31)), closes [#4064](https://github.com/markuplint/markuplint/issues/4064)
- **ml-spec:** let the accname resolver supply the child nodes to traverse ([caa8263](https://github.com/markuplint/markuplint/commit/caa82633dcecb604b32e8e9438b1096c116f059c)), closes [#4056](https://github.com/markuplint/markuplint/issues/4056)
- **pretenders:** record the files a scan result depends on ([2961161](https://github.com/markuplint/markuplint/commit/29611611eaf63a9d3135c096467873e81ef419eb)), closes [#4065](https://github.com/markuplint/markuplint/issues/4065)
- **pretenders:** turn dynamic template attributes into dynamic pretender attrs ([f856283](https://github.com/markuplint/markuplint/commit/f856283b233d130c6b41d7e0da25d72c5790179b)), closes [#4058](https://github.com/markuplint/markuplint/issues/4058)
- **rules:** evaluate pretender slot content in permitted-contents ([1da4b30](https://github.com/markuplint/markuplint/commit/1da4b30d7997ee6e1e7500e3b6602c46ea576548)), closes [#4054](https://github.com/markuplint/markuplint/issues/4054)
- **svelte-parser:** report an attribute with an expression value as dynamic ([f30ffdd](https://github.com/markuplint/markuplint/commit/f30ffdd2771c2e21ff2791f6537646f015f5dcf8)), closes [#4058](https://github.com/markuplint/markuplint/issues/4058)
- **svelte-parser:** report the expression of a dynamic attribute and the spreads of the root ([8496c6e](https://github.com/markuplint/markuplint/commit/8496c6e8079ce8393caa658eef6aad7c5c93c521))
- **svelte-parser:** report the slot wrappers and the direct children of the root ([edfa78e](https://github.com/markuplint/markuplint/commit/edfa78eb90e3d3fc64020c32e38f479073760ebb)), closes [#4054](https://github.com/markuplint/markuplint/issues/4054)
- **vue-parser:** report a bound attribute as dynamic under its own name ([8246612](https://github.com/markuplint/markuplint/commit/824661259b3893971beb3acf0f2eb5581d56a5e6)), closes [#4058](https://github.com/markuplint/markuplint/issues/4058)
- **vue-parser:** report the expression, the spreads of the root, and whether it has siblings ([b811d81](https://github.com/markuplint/markuplint/commit/b811d81363bea86e57a2652086e13dbb5f5d90e0))
- **vue-parser:** report the slot wrappers and the direct children of the root ([7930ee7](https://github.com/markuplint/markuplint/commit/7930ee7b352292cbcc975e89c4976f101b19882b)), closes [#4054](https://github.com/markuplint/markuplint/issues/4054)

### Performance Improvements

- **markuplint:** retain parsed documents only when suppressions scope needs them ([1f5326a](https://github.com/markuplint/markuplint/commit/1f5326a14d8efbf1da441452b192bcfcd3892384))

## [5.0.1](https://github.com/markuplint/markuplint/compare/v5.0.0...v5.0.1) (2026-09-22)

### Bug Fixes

- revert incidental yarn.lock noise from local environment ([33b85c2](https://github.com/markuplint/markuplint/commit/33b85c28df5a10af1c0c4554569821110eeb0999))
- **rules:** skip framework directives in no-event-handler-attr ([1da97ed](https://github.com/markuplint/markuplint/commit/1da97ed5ff6a17aeabd9dbe7077ebe057a3b674d)), closes [#4044](https://github.com/markuplint/markuplint/issues/4044)
- **vscode:** rename displayName to avoid Marketplace collision ([dab64ea](https://github.com/markuplint/markuplint/commit/dab64ea065b409221842ab37a718d9fb4d0aca36))
- **vscode:** rename extension package to avoid Marketplace name collision ([63ef874](https://github.com/markuplint/markuplint/commit/63ef874652572e8dea72cbb1c4a8be785a76cad9))
- **vscode:** resolve the markuplint module per working directory ([0b15fbe](https://github.com/markuplint/markuplint/commit/0b15fbe6a72b3d886bc026e216beaf67fec37522)), closes [#4048](https://github.com/markuplint/markuplint/issues/4048)
- **vue-spec:** mark v-on/@ event directives as isDirective ([21635a3](https://github.com/markuplint/markuplint/commit/21635a3ac3f5e517eade96aa360c00aa74f7fac4))

# [5.0.0](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.7...v5.0.0) (2026-09-11)

### Bug Fixes

- **ml-config:** restore `oneOf` structure in `rules` definition of `config.schema.json` ([bd74130](https://github.com/markuplint/markuplint/commit/bd74130bbc9e17df06f4b6bfa4d37b66eae0d1c3)), closes [#3743](https://github.com/markuplint/markuplint/issues/3743)
- **rules:** add role predefined group to attr-order ([ed07019](https://github.com/markuplint/markuplint/commit/ed07019cafaf5dc85ce5c5e6f4ac56f908b93b54)), closes [#4033](https://github.com/markuplint/markuplint/issues/4033)

# [4.18.0](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.4...v4.18.0) (2026-04-22)

### Bug Fixes

- **deps:** adapt code to breaking changes from upgrade ([ced7fab](https://github.com/markuplint/markuplint/commit/ced7fab5b50ea3effd844e17b1f676fce790b53c))
- support TypeScript 6.0 ([0dcf708](https://github.com/markuplint/markuplint/commit/0dcf70835eb40b581589c4da824080c512ba198c)), closes [#3759](https://github.com/markuplint/markuplint/issues/3759) [#3759](https://github.com/markuplint/markuplint/issues/3759)
- **test:** force local file: resolution in isolated-env sandbox tests ([d8cfa32](https://github.com/markuplint/markuplint/commit/d8cfa32af8ab2fff9096556a2170e16425a46075)), closes [#ts6](https://github.com/markuplint/markuplint/issues/ts6)

### Reverts

- keep vitest 3 and plain markuplint ref for CI compat ([82ba2f9](https://github.com/markuplint/markuplint/commit/82ba2f948c33a145b90517033833e11b76f04bb3))
- pin jsdom to 26 for Node 18 support ([a82d280](https://github.com/markuplint/markuplint/commit/a82d280cce06b52746b6a7912b3eca9d22a4296d))
- pin meow and os-locale for Node 18 support ([ed61c88](https://github.com/markuplint/markuplint/commit/ed61c8829aca912b81fd6efb518b4518199db2ca))
- pin uuid to 13 for Node 18 support ([b2bae14](https://github.com/markuplint/markuplint/commit/b2bae1460a0810f6a17fefa2d042d44eab5f0641))

# [5.0.0-rc.7](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.6...v5.0.0-rc.7) (2026-08-31)

### Bug Fixes

- **ml-config:** track named rule groups disabled via top-level false ([ca67be4](https://github.com/markuplint/markuplint/commit/ca67be43b72a8a01727eaad0a9bb6811f1a2c1f2))
- **ml-core:** fix named rule group disable propagation and validation ([139f466](https://github.com/markuplint/markuplint/commit/139f4661a12ac10b15ade305c30bbd8234b07b0f))
- **rules:** exempt no-unclosed-element-at-eof for never-close-tag parsers ([4f426d9](https://github.com/markuplint/markuplint/commit/4f426d9dd7e29fc28b14873674069dcbd7424970)), closes [#4022](https://github.com/markuplint/markuplint/issues/4022)

### Features

- **file-resolver:** record which overrides globs matched a target file ([c4cba6d](https://github.com/markuplint/markuplint/commit/c4cba6d9444ecb19752204a1655caad0d27f3ff8)), closes [#4023](https://github.com/markuplint/markuplint/issues/4023)
- **markuplint:** surface appliedOverrides in --show-config=details ([10ed615](https://github.com/markuplint/markuplint/commit/10ed6157cf99786971ae90551ea0411cecdc8433))

# [5.0.0-rc.6](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.5...v5.0.0-rc.6) (2026-08-30)

### Bug Fixes

- add no-aria-hidden-on-hidden-until-found rule (closes [#3999](https://github.com/markuplint/markuplint/issues/3999)) ([#4017](https://github.com/markuplint/markuplint/issues/4017)) ([3dfb300](https://github.com/markuplint/markuplint/commit/3dfb3001dc66452918d5cebbb071244b68779b30))
- resolveConfig(false) crashes with inline config (not a file path) ([#4018](https://github.com/markuplint/markuplint/issues/4018)) ([7e38b64](https://github.com/markuplint/markuplint/commit/7e38b64caa8cca69009ee765e4aada37fc48c559)), closes [#4015](https://github.com/markuplint/markuplint/issues/4015) [#4015](https://github.com/markuplint/markuplint/issues/4015)

### Features

- split rule-deprecation notices out of config-error ([#4013](https://github.com/markuplint/markuplint/issues/4013)) ([812e6f3](https://github.com/markuplint/markuplint/commit/812e6f356839af8f257cfd91e6b16cfdfdd7cf33))

### Performance Improvements

- share ConfigProvider across a run's files, fix latent overrides caching bug ([#4016](https://github.com/markuplint/markuplint/issues/4016)) ([fcc1875](https://github.com/markuplint/markuplint/commit/fcc1875b1a984a5ef1bb36aa04e7b3522fefc58e)), closes [#3997](https://github.com/markuplint/markuplint/issues/3997) [#3997](https://github.com/markuplint/markuplint/issues/3997)

### BREAKING CHANGES

- `ConfigProvider#resolve(targetFile, names, false)` no longer
  clears the provider's store/cache/plugin-resolution caches by itself. Callers
  that relied on `cache: false` alone to force a fresh re-read must now call
  the new `ConfigProvider#invalidate()` first.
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

- **astro-parser:** discriminate astro-eslint-parser ParseError from Tier 1 SyntaxError ([f961bf8](https://github.com/markuplint/markuplint/commit/f961bf8a89e3713565b06ff51bd214e6d69dea3e))
- **astro-parser:** preserve spread attributes containing TypeScript and expression-child siblings ([0e4c64d](https://github.com/markuplint/markuplint/commit/0e4c64d90f77f9350a4895f24ba07ec90eda6546)), closes [#3856](https://github.com/markuplint/markuplint/issues/3856)
- **astro-parser:** stop surfacing non-fatal Astro diagnostics as parse errors ([3a2c262](https://github.com/markuplint/markuplint/commit/3a2c262316e58196838ab075d5a554751cd976ac)), closes [#3834](https://github.com/markuplint/markuplint/issues/3834) [#3823](https://github.com/markuplint/markuplint/issues/3823)
- drop the min/max ordering exclusion — HTML LS mandates the ordering ([9315931](https://github.com/markuplint/markuplint/commit/9315931c0764001e783a067fcfcbb29cabe46647))
- **file-resolver:** make generalImport() OS-independent for POSIX absolute paths ([23aa492](https://github.com/markuplint/markuplint/commit/23aa492202a4b305022651210d9fc413e9baef2d)), closes [#3841](https://github.com/markuplint/markuplint/issues/3841) [#3843](https://github.com/markuplint/markuplint/issues/3843) [#3840](https://github.com/markuplint/markuplint/issues/3840)
- **github:** derive sandbox Yarn version from root packageManager ([0a89270](https://github.com/markuplint/markuplint/commit/0a892703ccf67d5e118c7e14498aa9a60ba033ee)), closes [#3758](https://github.com/markuplint/markuplint/issues/3758)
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
- **markuplint:** report post-fix violations for exit code and suppressions ([03855d6](https://github.com/markuplint/markuplint/commit/03855d6641ae736b65994fa6123e91779d2eb41e)), closes [#3890](https://github.com/markuplint/markuplint/issues/3890)
- **markuplint:** stop repeating config-error messages once per file ([#4007](https://github.com/markuplint/markuplint/issues/4007)) ([466193d](https://github.com/markuplint/markuplint/commit/466193d286628f69e0d99fc8b2f66028523025aa)), closes [#4006](https://github.com/markuplint/markuplint/issues/4006)
- **ml-config:** restore `oneOf` in `rules`/`baseRules` of `config.schema.json` ([e9628e6](https://github.com/markuplint/markuplint/commit/e9628e60c0e67b76666a386112a4600d4d612c6a)), closes [#3786](https://github.com/markuplint/markuplint/issues/3786) [#3743](https://github.com/markuplint/markuplint/issues/3743)
- **ml-core:** look up dedupe contract under both alias and base rule names ([a5dde7e](https://github.com/markuplint/markuplint/commit/a5dde7e23a12a43d976fbfaa1cc3dec67265447e)), closes [#3844](https://github.com/markuplint/markuplint/issues/3844) [#3871](https://github.com/markuplint/markuplint/issues/3871)
- **ml-core:** re-verify fixed code and detect N-pass fix cycles ([8c96516](https://github.com/markuplint/markuplint/commit/8c96516d8057acdcf06dc279c2183390f0966e98)), closes [#3890](https://github.com/markuplint/markuplint/issues/3890) [#3891](https://github.com/markuplint/markuplint/issues/3891)
- **ml-core:** stop accumulating duplicate mapping errors across setCode ([2874d5b](https://github.com/markuplint/markuplint/commit/2874d5b60b24ccc501f7dae1f6ab25fb6e51e58b)), closes [#3900](https://github.com/markuplint/markuplint/issues/3900)
- **parser-utils:** handle raw-text element body in parseCodeFragment per HTML LS §13.2.5.1 ([4a1b0f7](https://github.com/markuplint/markuplint/commit/4a1b0f701c5c0eec91b325c4f3a9f9fb773766e8)), closes [#3825](https://github.com/markuplint/markuplint/issues/3825)
- **pretenders:** resolve same-named components via imports, not scan order ([#3957](https://github.com/markuplint/markuplint/issues/3957)) ([d46a514](https://github.com/markuplint/markuplint/commit/d46a5148c4d7afb156962f4ed795f40a9324e6c5)), closes [#3951](https://github.com/markuplint/markuplint/issues/3951) [#3951](https://github.com/markuplint/markuplint/issues/3951) [#3951](https://github.com/markuplint/markuplint/issues/3951)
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
- **selector:** match HTML attribute names ASCII case-insensitively ([b7fa271](https://github.com/markuplint/markuplint/commit/b7fa271b9a195f438afbd1d7e9fe3eeecc35665e))
- **types): strict charset=utf-8; feat(rules:** usemap-references-map ([#3969](https://github.com/markuplint/markuplint/issues/3969)) ([c63070e](https://github.com/markuplint/markuplint/commit/c63070e29ccb283da7468b2fc67db372ebfcf42a)), closes [#3945](https://github.com/markuplint/markuplint/issues/3945) [#3966](https://github.com/markuplint/markuplint/issues/3966) [#3966](https://github.com/markuplint/markuplint/issues/3966) [#3928](https://github.com/markuplint/markuplint/issues/3928)
- **types:** clarify MediaQueryList Stage A vs Stage B responsibility ([6cbb070](https://github.com/markuplint/markuplint/commit/6cbb070822576b2e56f1de5cdb37dbb675755f23))
- **types:** detect IPv4-non-decimal-part validation error in checkURL ([#3972](https://github.com/markuplint/markuplint/issues/3972)) ([c052c25](https://github.com/markuplint/markuplint/commit/c052c25b5a1c247dd9bf071db54c096d6033ed3f)), closes [#3966](https://github.com/markuplint/markuplint/issues/3966) [#3966](https://github.com/markuplint/markuplint/issues/3966) [#3966](https://github.com/markuplint/markuplint/issues/3966)
- **types:** extend URL forbidden code point detection and fix vtab trim bug ([dbc34be](https://github.com/markuplint/markuplint/commit/dbc34be3ac54ce2a713c7de3e34d62b133e857da)), closes [#3629](https://github.com/markuplint/markuplint/issues/3629)
- **types:** reject duplicate descriptors in Srcset checker ([5ff8641](https://github.com/markuplint/markuplint/commit/5ff8641c915cb0c5d0790c0908371156107ddbc6))
- **types:** reject standalone "webauthn" in checkAutoComplete ([84c8a3b](https://github.com/markuplint/markuplint/commit/84c8a3b7b71961636e0f0011edef5396b8cf5e2f))
- **types:** reject unterminated quoted-string in MIME type parameters ([741b41c](https://github.com/markuplint/markuplint/commit/741b41c275cb81eb51f88605f3fa4a297619ff80)), closes [#3851](https://github.com/markuplint/markuplint/issues/3851) [#3851](https://github.com/markuplint/markuplint/issues/3851)
- **types:** rename HashName test fixture "mymap" to "my-map" for cspell ([08d5796](https://github.com/markuplint/markuplint/commit/08d57965d726bc7d5bb8713da85c235ddcc9f475))
- **types:** require non-empty name in HashName type ([af494fb](https://github.com/markuplint/markuplint/commit/af494fb2092c4f7a9ebf3279a9239b4fe1bddbd9))
- **types:** spelling — unparseable → unparsable in AbsoluteURL comment ([7c7a7d7](https://github.com/markuplint/markuplint/commit/7c7a7d7873dbbfe60d8b4d98e0d6af7278fcb0d9))
- **types:** tighten MediaQueryList negative-value & fatal-error guards ([c185ea6](https://github.com/markuplint/markuplint/commit/c185ea60e7095b28338edca9652d78fe3dc2d33f)), closes [#3866](https://github.com/markuplint/markuplint/issues/3866)
- **types:** tighten Srcset URL and SourceSizeList numeric bounds ([3b122aa](https://github.com/markuplint/markuplint/commit/3b122aaf6ddbe3a8b797d02978108d842119030e))
- **vscode:** convert absolute paths to file:// URLs before import ([b684b2f](https://github.com/markuplint/markuplint/commit/b684b2fb25833163e812408e013c070f621fb695)), closes [#3795](https://github.com/markuplint/markuplint/issues/3795)
- **vscode:** make toImportSpecifier OS-independent for POSIX absolute paths ([61da724](https://github.com/markuplint/markuplint/commit/61da7244038b686f9f6ed7536948179ce45936e5)), closes [#3841](https://github.com/markuplint/markuplint/issues/3841) [#3836](https://github.com/markuplint/markuplint/issues/3836) [#3840](https://github.com/markuplint/markuplint/issues/3840) [#3840](https://github.com/markuplint/markuplint/issues/3840) [#3842](https://github.com/markuplint/markuplint/issues/3842)

### Code Refactoring

- **rules:** redesign v5 rule system — naming, splits, specConformance ([#3989](https://github.com/markuplint/markuplint/issues/3989)) ([e925565](https://github.com/markuplint/markuplint/commit/e925565ce537848d7d1573369723cbce724a841b)), closes [#4](https://github.com/markuplint/markuplint/issues/4) [#aside-conditional-role-mapping-aria-13](https://github.com/markuplint/markuplint/issues/aside-conditional-role-mapping-aria-13)

- feat(markuplint)!: stop forcing severity.parseError default in CLI ([79ff00b](https://github.com/markuplint/markuplint/commit/79ff00b5d068802f4d7e0d8d30ee63e55b8bc7f1)), closes [#3844](https://github.com/markuplint/markuplint/issues/3844)
- feat(rules)!: enforce ARIA naming prohibition on autonomous custom elements ([7e01a4b](https://github.com/markuplint/markuplint/commit/7e01a4b691df643255ad5b1e6542688198b01a01))
- fix(ml-core)!: reject pretender on standard HTML elements ([0576425](https://github.com/markuplint/markuplint/commit/0576425baf9b78141523bcd0e4a102062b96bc81)), closes [#3740](https://github.com/markuplint/markuplint/issues/3740)
- fix(rules)!: scope invalid-attr virtual rules to narrow checks (#3803) ([77acb1d](https://github.com/markuplint/markuplint/commit/77acb1d1ac7cadd35203fa209ca016f802775b59)), closes [#3803](https://github.com/markuplint/markuplint/issues/3803)
- fix(config-presets)!: enable invalid-attr in html-standard, simplify rdfa nodeRule (#3803) ([2114933](https://github.com/markuplint/markuplint/commit/2114933f90640110baf8dcc85f34cab73b412bdf)), closes [#3803](https://github.com/markuplint/markuplint/issues/3803)

### Features

- add --audit mode to bench xref CLI and tighten config invariants ([5d1d706](https://github.com/markuplint/markuplint/commit/5d1d7060fc7cab1d9a11a8e452f5d1865e9bc5f5)), closes [#3619](https://github.com/markuplint/markuplint/issues/3619) [#3637](https://github.com/markuplint/markuplint/issues/3637) [#3634](https://github.com/markuplint/markuplint/issues/3634) [#3634](https://github.com/markuplint/markuplint/issues/3634)
- add `pretenders.auto` for on-demand import-graph resolution ([#3962](https://github.com/markuplint/markuplint/issues/3962)) ([5870671](https://github.com/markuplint/markuplint/commit/58706711a20c12cff080d49359f3f6443345eca3)), closes [#3951](https://github.com/markuplint/markuplint/issues/3951) [#3957](https://github.com/markuplint/markuplint/issues/3957) [#3951](https://github.com/markuplint/markuplint/issues/3951) [#3957](https://github.com/markuplint/markuplint/issues/3957) [#3951](https://github.com/markuplint/markuplint/issues/3951) [#3957](https://github.com/markuplint/markuplint/issues/3957) [#3951](https://github.com/markuplint/markuplint/issues/3951) [#3957](https://github.com/markuplint/markuplint/issues/3957) [#3951](https://github.com/markuplint/markuplint/issues/3951) [#3957](https://github.com/markuplint/markuplint/issues/3957) [#3959](https://github.com/markuplint/markuplint/issues/3959) [#3951](https://github.com/markuplint/markuplint/issues/3951) [#3957](https://github.com/markuplint/markuplint/issues/3957) [#3951](https://github.com/markuplint/markuplint/issues/3951) [#3957](https://github.com/markuplint/markuplint/issues/3957) [#3959](https://github.com/markuplint/markuplint/issues/3959) [#3951](https://github.com/markuplint/markuplint/issues/3951) [#3951](https://github.com/markuplint/markuplint/issues/3951)
- add benchmark cross-reference CLI for related GitHub issues ([5ee6f22](https://github.com/markuplint/markuplint/commit/5ee6f22416e494c572aa76c9eafb3ca5462c09b5)), closes [#3684](https://github.com/markuplint/markuplint/issues/3684) [#3634](https://github.com/markuplint/markuplint/issues/3634)
- **config-presets:** add 6 new conformance rules to html-standard preset ([595e3b9](https://github.com/markuplint/markuplint/commit/595e3b91a2e4c8c33a8fd1c9d179b3a9dc8be054))
- **config-presets:** forbid <base> after <link> or <script> in <head> ([#3925](https://github.com/markuplint/markuplint/issues/3925)) ([ceb892d](https://github.com/markuplint/markuplint/commit/ceb892d64772d459a6bd9564684218e3afbdec2e))
- **config-presets:** wire form-attr-references-form + no-refer-to-non-existent-id ([8fad30f](https://github.com/markuplint/markuplint/commit/8fad30f79b679f5581f368de1f187cfad4870731))
- **html-parser:** honour parserOptions.documentMode ([36aa8b9](https://github.com/markuplint/markuplint/commit/36aa8b9eea2d28f7799a77164b20e635b4be947d)), closes [#3844](https://github.com/markuplint/markuplint/issues/3844)
- **html-parser:** wire parse5 onParseError into MLASTDocument.parseErrors ([e3d0927](https://github.com/markuplint/markuplint/commit/e3d09278015d59dd33753d3e64ab05d3d0814bc7)), closes [#3844](https://github.com/markuplint/markuplint/issues/3844)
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
- **markdown-parser,pug-parser:** force fragment parsing for embedded HTML ([57c4172](https://github.com/markuplint/markuplint/commit/57c4172d5a68adb7e20a4f4e4d8dbe802983e3ca)), closes [#3844](https://github.com/markuplint/markuplint/issues/3844)
- **markdown-parser,pug-parser:** forward embedded HTML parseErrors to outer document ([9ec7988](https://github.com/markuplint/markuplint/commit/9ec79882840cbedd76c5b8f774ff10c876d2c858)), closes [#3844](https://github.com/markuplint/markuplint/issues/3844)
- **ml-ast:** add documentMode to ParserOptions ([530493e](https://github.com/markuplint/markuplint/commit/530493e7f99eb27dd2f420666474e233db450c26)), closes [#3844](https://github.com/markuplint/markuplint/issues/3844)
- **ml-ast:** add MLASTParseError + MLASTParseErrorCode types and parseErrors field ([be34fbd](https://github.com/markuplint/markuplint/commit/be34fbd36ba7fb36b0a07cd6e865c8d81d8752ae)), closes [#3844](https://github.com/markuplint/markuplint/issues/3844)
- **ml-config:** accept per-code severity for severity.parseError ([7a0ef81](https://github.com/markuplint/markuplint/commit/7a0ef81443b9d9e004eff153369134bc6d812076)), closes [#3844](https://github.com/markuplint/markuplint/issues/3844)
- **ml-core:** hook-based dedupe for parse-error channel via mirrorsParseErrorCodes ([6a36f17](https://github.com/markuplint/markuplint/commit/6a36f17d292a2400494a3670c93cb2f02999b48b)), closes [#3844](https://github.com/markuplint/markuplint/issues/3844)
- **ml-core:** surface non-fatal parser errors via opt-in parse-error channel ([d715fbe](https://github.com/markuplint/markuplint/commit/d715fbe586c478b98472a570b3175873cf244aef)), closes [#3844](https://github.com/markuplint/markuplint/issues/3844)
- **ml-spec:** add requiredCondition field to ARIARoleOwnedProperties ([6867215](https://github.com/markuplint/markuplint/commit/686721537b3d9b141dac12666a2796635d320151)), closes [#3682](https://github.com/markuplint/markuplint/issues/3682)
- parallelise bench xref audit and gate it via a GitHub Action ([550c100](https://github.com/markuplint/markuplint/commit/550c1001f47bbc21fbe9eac056c5dc914337ec1d))
- **parser-utils:** introduce accumulateParseErrors() for embedded parser delegation ([49e15d6](https://github.com/markuplint/markuplint/commit/49e15d6f528282ca145e77baf03ae8f6561b2b09)), closes [#3844](https://github.com/markuplint/markuplint/issues/3844)
- **parser-utils:** propagate Tokenized.parseErrors onto MLASTDocument ([37c8430](https://github.com/markuplint/markuplint/commit/37c8430f454d24d691e093fda9e9fb71b658b4d2)), closes [#3844](https://github.com/markuplint/markuplint/issues/3844)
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
- **types:** add DateStringWithOptionalTime and tighten global date and time fraction separator ([95cf050](https://github.com/markuplint/markuplint/commit/95cf0504285ba04dbdb8bdf5addd03bac06396f7))
- **types:** add HTTPEquivRefresh and HTTPEquivContentType validators ([649a259](https://github.com/markuplint/markuplint/commit/649a2591825c87c7993fcd0f5b667cf6d8cafa92)), closes [#3734](https://github.com/markuplint/markuplint/issues/3734) [#3734](https://github.com/markuplint/markuplint/issues/3734)
- **types:** add MediaQueryList typed checker for media= attribute validation ([b5bc19a](https://github.com/markuplint/markuplint/commit/b5bc19a806d39099e0b62d2eacae882456bd3c3e)), closes [#3850](https://github.com/markuplint/markuplint/issues/3850)
- **types:** catch URL Living Standard validation errors in URL type checker ([289932d](https://github.com/markuplint/markuplint/commit/289932df8e5f11dc4c60116843e4c31bd8be6e63)), closes [#3848](https://github.com/markuplint/markuplint/issues/3848)
- **types:** enforce element-context autocomplete constraints (select webauthn, input[type=hidden] on/off) ([#3930](https://github.com/markuplint/markuplint/issues/3930)) ([dc51d46](https://github.com/markuplint/markuplint/commit/dc51d460731541c963c9aa8bdf407c20974dced4))
- **types:** expand URL Living Standard coverage and add per-attribute URL variants ([b577b2c](https://github.com/markuplint/markuplint/commit/b577b2c4aa8e3ee31a368f62c2108e63aa457628)), closes [#3868](https://github.com/markuplint/markuplint/issues/3868)
- **types:** reject general-enclosed matches in MediaQueryList and SourceSizeList ([#3934](https://github.com/markuplint/markuplint/issues/3934)) ([2fc8615](https://github.com/markuplint/markuplint/commit/2fc8615c475540d4e5b85661baa1491d791cb661))
- **types:** validate BCP 47 language tags against the IANA subtag registry ([#3973](https://github.com/markuplint/markuplint/issues/3973)) ([cb8ea69](https://github.com/markuplint/markuplint/commit/cb8ea69bd1b7eb35b4b5507183f8da01edb161c5)), closes [#3829](https://github.com/markuplint/markuplint/issues/3829) [#3829](https://github.com/markuplint/markuplint/issues/3829) [#3829](https://github.com/markuplint/markuplint/issues/3829)
- **types:** validate CSP3 grammar for meta[content][http-equiv=content-security-policy] ([#3982](https://github.com/markuplint/markuplint/issues/3982)) ([b2d1d84](https://github.com/markuplint/markuplint/commit/b2d1d84ea92c754fe2dbf54950ae8fdb74fe51eb)), closes [#3942](https://github.com/markuplint/markuplint/issues/3942) [#3942](https://github.com/markuplint/markuplint/issues/3942) [#3942](https://github.com/markuplint/markuplint/issues/3942) [#3946](https://github.com/markuplint/markuplint/issues/3946)
- **types:** validate media feature value types per Media Queries Level 5 §4 ([d231374](https://github.com/markuplint/markuplint/commit/d231374ad6ae2c77dc9dbb5b5b403581f5d3738c))
- wire script-content into preset, bench, and default-rules ([dd0507a](https://github.com/markuplint/markuplint/commit/dd0507a9f54fcff25dba666a1c8fbc082489bdc8))

### BREAKING CHANGES

- **rules:** with no alias coverage.
- CLI invocations that previously relied on the implicit
  \`severity.parseError: 'error'\` default for _fatal_ parser errors are
  unaffected — fatal errors continue to emit at \`'error'\` regardless. But
  projects that lint malformed HTML and expected non-fatal parse5 events to
  show up by default must now pass \`--severity-parse-error error\` (or set
  \`severity.parseError\` in their config).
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

- `pretenders` config entries whose selector matches a
  standard HTML element are now ignored. Configurations that previously
  relied on `<marquee as="div">` to suppress markuplint violations must
  remove the entry; the original element is now linted on its own merits.
- Named rules wrapping `invalid-attr` (e.g., `a11y/no-accesskey`)
  only perform their configured allow/disallow checks and no longer fall back to
  HTML-spec validation. To retain spec validation, extend `markuplint:html-standard`
  or set `"invalid-attr": true` in your config.

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>

- `markuplint:html-standard` now enables the base `invalid-attr` rule.
  `rdfa/meta-property` is no longer a named rule — override behavior is preserved by
  the unnamed nodeRule. Users who disabled this named rule via
  `rules: { "rdfa/meta-property": false }` should remove that entry.

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>

# [5.0.0-rc.4](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.3...v5.0.0-rc.4) (2026-04-19)

**Note:** Version bump only for package markuplint-packages

# [5.0.0-rc.3](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.2...v5.0.0-rc.3) (2026-04-19)

- feat(vscode)!: migrate publisher to markuplint namespace ([f46e4b1](https://github.com/markuplint/markuplint/commit/f46e4b159598f36cdcdb7a98025ff93147f04eb7))

### Features

- **vscode:** support prerelease extension packaging and publishing ([b7399c9](https://github.com/markuplint/markuplint/commit/b7399c90c5c407d9d859a96087d2dab53a9c8459)), closes [#3754](https://github.com/markuplint/markuplint/issues/3754)

### BREAKING CHANGES

- The VS Code extension is now published under the `markuplint`
  publisher (Marketplace ID: `markuplint.vscode-markuplint`). The legacy
  `yusukehirao.vscode-markuplint` ID is deprecated from `v5.0.0-rc.3` onwards
  and no longer receives updates; users must install the new extension.

# [5.0.0-rc.2](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.1...v5.0.0-rc.2) (2026-04-15)

### Bug Fixes

- add "alpinejs" to cspell dictionary ([96982f8](https://github.com/markuplint/markuplint/commit/96982f862b0951b55f37b4e48d3751e07fe1fc0f))
- **deps:** add eslint-plugin-regexp as devDependency for oxlint JS Plugins ([af14db6](https://github.com/markuplint/markuplint/commit/af14db68b98594172e29978a0d3a6f15f2c525f6))
- **deps:** pin oxlint and oxfmt versions without caret ([c37308a](https://github.com/markuplint/markuplint/commit/c37308ada661c859bc6bd04385cf43a7860a19a3))
- **deps:** update yarn.lock for pinned oxlint/oxfmt versions ([d95b57d](https://github.com/markuplint/markuplint/commit/d95b57d14c237c931f19a4f47b444b8f232268dc))
- **html-spec:** add dir as required attribute for bdo element ([81a6c1f](https://github.com/markuplint/markuplint/commit/81a6c1f40630b3b9a904d380aed47042dfb90972))
- **html-spec:** change dl content model from oneOrMore to zeroOrMore groups ([e29f6e4](https://github.com/markuplint/markuplint/commit/e29f6e4beb6cee1143d2aa4f53b770d97624dd0a)), closes [#3592](https://github.com/markuplint/markuplint/issues/3592)
- **html-spec:** change optgroup label type from Any to NoEmptyAny ([c6b0e88](https://github.com/markuplint/markuplint/commit/c6b0e887cbb7576e9139a269c98b8718bcaffb18))
- **html-spec:** correct permittedRoles for input[type=button/image/reset/submit] ([054e8e2](https://github.com/markuplint/markuplint/commit/054e8e2b1ca9c1b85fa5a0bcd18f72a22669f4a5)), closes [#3588](https://github.com/markuplint/markuplint/issues/3588)
- **html-spec:** override MDN incorrect experimental flag on audio loading attribute ([09d5898](https://github.com/markuplint/markuplint/commit/09d5898256ef0880bcdce9d8a514fbcae6b4d226))
- **html-spec:** override MDN incorrect experimental flag on video loading attribute ([52def75](https://github.com/markuplint/markuplint/commit/52def759157d046cacc0660422db188e4d8da753)), closes [#3697](https://github.com/markuplint/markuplint/issues/3697)
- **html-spec:** remove global attr overrides that drop type definitions ([6ff2f0d](https://github.com/markuplint/markuplint/commit/6ff2f0d2ac8c0410b90af5e9ccb6be126ec96c39))
- **html-spec:** restore ARIA 1.3 role name extraction ([01b9ce3](https://github.com/markuplint/markuplint/commit/01b9ce350b472e9f37f04238be446c3898e317a8))
- **lint:** add oxlint/oxfmt terms to cspell dictionary ([66d1702](https://github.com/markuplint/markuplint/commit/66d1702a55ac6906b6688cdb50170d1eb7fe9d30))
- **markuplint:** add default export condition and re-export isFatalError ([55a990a](https://github.com/markuplint/markuplint/commit/55a990affeec62c23a96cf15b42327fcb867e809))
- **markuplint:** add missing status property to github-reporter test data ([bb7ba62](https://github.com/markuplint/markuplint/commit/bb7ba62e9350c173987f76de2741aaeb3ba0997b))
- **ml-core:** propagate base rule disable to virtual rules in nodeRules/childNodeRules ([06fa269](https://github.com/markuplint/markuplint/commit/06fa2695d43671adc1ebcadf1304aca44fd10919)), closes [#3578](https://github.com/markuplint/markuplint/issues/3578)
- **ml-spec:** apply optimizePermittedRoles to condition-specific overrides ([f6ad782](https://github.com/markuplint/markuplint/commit/f6ad7823c298011fb690cd3360392bc2893c05f2)), closes [#3724](https://github.com/markuplint/markuplint/issues/3724)
- **ml-spec:** back-port content-model fields to schema source ([835d4d8](https://github.com/markuplint/markuplint/commit/835d4d8e4aa6bc2329b087194748159a8c1f86f6))
- **ml-spec:** treat permittedRoles:false as forbidding all explicit roles ([098cc41](https://github.com/markuplint/markuplint/commit/098cc4167297599e7721bf88119af7d8f3c2df08)), closes [#3641](https://github.com/markuplint/markuplint/issues/3641)
- restore "unexist" and "unsetuped" to cspell dictionary ([5f90e65](https://github.com/markuplint/markuplint/commit/5f90e65edfc56fb778e8f91dcb677dfa9edb18b8))
- **rules:** allow zeroOrMore to match zero times in countPattern ([f5da340](https://github.com/markuplint/markuplint/commit/f5da340ac264c831ba0c74adfd039a1d0b6ff3fb)), closes [#3592](https://github.com/markuplint/markuplint/issues/3592)
- **rules:** apply permitted-contents user rule on pretended elements ([04c42d1](https://github.com/markuplint/markuplint/commit/04c42d165aabde754d6544486ca5d39ef4a868bc)), closes [#3739](https://github.com/markuplint/markuplint/issues/3739)
- **rules:** enforce descendantOf constraint in permitted-contents rule ([5375207](https://github.com/markuplint/markuplint/commit/5375207f169d26c65be6510f28c904d39454d08e))
- **rules:** preserve role name in permitted-roles message, dedupe with implicit-role ([3123cd6](https://github.com/markuplint/markuplint/commit/3123cd690e140e142a94c09d6948bb9cf0dfd23e)), closes [#3641](https://github.com/markuplint/markuplint/issues/3641) [#3641](https://github.com/markuplint/markuplint/issues/3641) [#3641](https://github.com/markuplint/markuplint/issues/3641)
- **rules:** update nu-validator config and exclude spec leniency cases ([c9cb5f7](https://github.com/markuplint/markuplint/commit/c9cb5f768fb2d95c13674dc408b325fb2ee3c874))
- skip hasinfo files in nu-validator benchmark (same as haswarn) ([b7d7e0a](https://github.com/markuplint/markuplint/commit/b7d7e0a85cb32b468ef84c0e3997073098178cb3))
- **types:** allow empty string for BCP47 type (lang="" is valid per HTML LS) ([ceba672](https://github.com/markuplint/markuplint/commit/ceba6726be6f34200bf54a2808c3eb893f31a032))
- **types:** back-port Pattern type variant to specific-schema source ([6f7466f](https://github.com/markuplint/markuplint/commit/6f7466fc320fa69842f1f7e201a7b637baa58d1a))
- **types:** reject zero and negative srcset descriptors ([5584d20](https://github.com/markuplint/markuplint/commit/5584d2089fe1dfe508d43601fa14aeff4e08b265))
- **types:** use spec-verbatim regex for Email validator ([b517a49](https://github.com/markuplint/markuplint/commit/b517a4926ff213bbbc1eea27583c463b1917b760))
- **vscode:** fix git blame porcelain parsing for repeated commits ([b5bb18d](https://github.com/markuplint/markuplint/commit/b5bb18d68b64f35228c7e352fd944afb284a6fe5))
- **vscode:** import isFatalError via markuplint/suppressions ([17226e4](https://github.com/markuplint/markuplint/commit/17226e4bd01adf8b7df7f7682d33cd28564ea5cd))
- **website:** add explicit anchor IDs to JA guide headings ([c3f8421](https://github.com/markuplint/markuplint/commit/c3f8421ded35956bcc415dd93e0417e19a03e632))
- **website:** fix remaining broken anchor in JA properties page ([28367bf](https://github.com/markuplint/markuplint/commit/28367bfa095669d86450b6cfd7f7bdafcfef8798))

- fix(parser-utils)!: align unquoted attribute value tokenizer with HTML spec ([5168c04](https://github.com/markuplint/markuplint/commit/5168c041a1d37a7080f12e3c7569b5bbacd5a2f1))
- refactor(html-spec)!: migrate spec-generator into html-spec and run via native TypeScript ([8f928cc](https://github.com/markuplint/markuplint/commit/8f928ccf17a959447f477eb4c3d0db13ab2ba730))
- build!: remove Prettier and replace with oxfmt ([2d1cf2b](https://github.com/markuplint/markuplint/commit/2d1cf2b06aa8f517769ddd58704cddf54537a2f4))
- build!: remove ESLint and replace with oxlint ([1e0a337](https://github.com/markuplint/markuplint/commit/1e0a337707f76b903b16beeeb8c4d4fc0d8fc9e4))
- feat(markuplint)!: remove deprecated autoLoad option and MLResultInfo_v1 interface ([4eb1d05](https://github.com/markuplint/markuplint/commit/4eb1d05eb2829019cd4073afa153a512b1c4c8fa))
- feat(file-resolver)!: remove deprecated autoLoad parameter from resolveRules ([71cab2d](https://github.com/markuplint/markuplint/commit/71cab2d5fe5bedb3e28b162666cbad3d0a2773ff))
- feat(ml-core)!: remove deprecated getIndent function ([7ab1a2d](https://github.com/markuplint/markuplint/commit/7ab1a2dae8f36002f4e5f3108a400bb9095db319))
- feat(parser-utils)!: remove deprecated getLine and getCol functions ([51cd7a2](https://github.com/markuplint/markuplint/commit/51cd7a28b7fcdd4a9d52d57f35c55b97b3b196fe))
- feat(types)!: remove deprecated Token.getLine and Token.getCol static methods ([fad012c](https://github.com/markuplint/markuplint/commit/fad012c9f1f7e5bb48b79ef639d4cefa61123c1c))

### Features

- add /list-rule-test slash command for rule test ID listing ([206979c](https://github.com/markuplint/markuplint/commit/206979c88c600edd6d8343b942831a7d7a20ffe9))
- **config-presets:** add document uniqueness rules to html-standard preset ([6ed848b](https://github.com/markuplint/markuplint/commit/6ed848bd800416d1220b9de95ece7a3d752d881f))
- **config-presets:** split a11y/wai-aria into 16 namedRuleGroup entries ([7ab707b](https://github.com/markuplint/markuplint/commit/7ab707b4ae1c1843a0576d31bf3fb20f0f5f7686))
- enable TypeScript type-checking during test execution ([f956179](https://github.com/markuplint/markuplint/commit/f956179628e6313e6486821792a53fb9127d72fb))
- **html-spec:** add conditional attribute constraints for script element ([9abbf95](https://github.com/markuplint/markuplint/commit/9abbf95c43d8bcedbfa19d0c09223a322967bc3b))
- **html-spec:** add conditional value types for input element ([#3598](https://github.com/markuplint/markuplint/issues/3598)) ([290be1c](https://github.com/markuplint/markuplint/commit/290be1cde53165f1f6165731bf2ec184b0c46b54))
- **html-spec:** add forbiddenAncestors for main, header, footer, address ([e51b745](https://github.com/markuplint/markuplint/commit/e51b745c0fd7662946b267b67f94b1bfbf95b89c))
- **html-spec:** add loading attribute type for audio and video elements ([12a03f7](https://github.com/markuplint/markuplint/commit/12a03f7252bfb8bae2bd427dbb9a553e2038ecb3)), closes [#3542](https://github.com/markuplint/markuplint/issues/3542)
- **html-spec:** add speculationrules to script type attribute enum ([3568ee6](https://github.com/markuplint/markuplint/commit/3568ee6012b3f30e3f913f346e000519939c1448))
- **html-spec:** add touch event handler attributes (ontouchstart, etc.) ([9be2b57](https://github.com/markuplint/markuplint/commit/9be2b57ea39ec33c7d3f24bca530a40b6e4d7708))
- **html-spec:** add uniqueAttrs for track default attribute ([ccafb65](https://github.com/markuplint/markuplint/commit/ccafb65fbda86e42f509566eb95798cfac271c11))
- **html-spec:** split link[as] enum by rel condition ([#3189](https://github.com/markuplint/markuplint/issues/3189)) ([6aa1fe8](https://github.com/markuplint/markuplint/commit/6aa1fe896223a3b7437e38a3c2b5092edefcd240))
- **html-spec:** use #nonEmptyText for title and option elements ([ede5d4c](https://github.com/markuplint/markuplint/commit/ede5d4c87c72b7e2e95f17799f3632eb9108feef))
- **i18n:** add "prohibited" keyword for naming prohibition messages ([87b4fca](https://github.com/markuplint/markuplint/commit/87b4fcaa17552e08d1c8eeeeab015f64bf953232))
- **markuplint:** add CLI summary output ([4743ba0](https://github.com/markuplint/markuplint/commit/4743ba0be7311288ea2b28fb9345567cf97c1a23))
- **markuplint:** add suppressions subpath export and editor severity downgrade ([362adef](https://github.com/markuplint/markuplint/commit/362adef1a040c66fec36c01bd8d8fcbe9a66c453))
- **ml-core:** propagate option overrides to virtual rules in nodeRules/childNodeRules ([9cb9521](https://github.com/markuplint/markuplint/commit/9cb9521fc1303c132f547ffd1e8c82b3b9099bef))
- **ml-spec:** add #nonEmptyText to Category type ([d60be3f](https://github.com/markuplint/markuplint/commit/d60be3f43bff6cc5d9c1cfa9dcdbe5d69f8697b8))
- **ml-spec:** add ConditionalAttributeType to Attribute.type union ([#3685](https://github.com/markuplint/markuplint/issues/3685)) ([a619a07](https://github.com/markuplint/markuplint/commit/a619a071d93566dd8aa7ab8dee2ed751c2e8756c)), closes [#3598](https://github.com/markuplint/markuplint/issues/3598) [#3189](https://github.com/markuplint/markuplint/issues/3189)
- **ml-spec:** add forbiddenAncestors field to ContentModel type ([5b32af5](https://github.com/markuplint/markuplint/commit/5b32af5ee7041843b63ca1542cb811d3192e8527))
- **ml-spec:** add uniqueAttrs field to ContentModel type ([d9e6f16](https://github.com/markuplint/markuplint/commit/d9e6f169888e92c9e8c85de884775cf026c2d1bf))
- **rules:** add #nonEmptyText matching to permitted-contents engine ([4b91cf3](https://github.com/markuplint/markuplint/commit/4b91cf37cb8d54b86e8bfe125276251f2d8cb97b))
- **rules:** add document uniqueness rules (autofocus, visible-main, charset) ([1befb20](https://github.com/markuplint/markuplint/commit/1befb2051015df7669fbd07da3fea3a0b6542a90))
- **rules:** check forbiddenAncestors in permitted-contents rule ([0633c05](https://github.com/markuplint/markuplint/commit/0633c05df91a2f51361a72efe8ebb2e604a53918))
- **rules:** check uniqueAttrs constraint in permitted-contents rule ([6b2cf6b](https://github.com/markuplint/markuplint/commit/6b2cf6b9fc7d5320543acdc9271de12e46677b9f))
- **rules:** disallow is attribute on autonomous custom elements ([ed7ec78](https://github.com/markuplint/markuplint/commit/ed7ec78c058030caacc8bd23c90c489c77c40b27))
- **rules:** enforce ARIA naming prohibition on elements without role ([f67bd5d](https://github.com/markuplint/markuplint/commit/f67bd5dcb33f28ef3daf3ecd3b5d30ad4ced7814)), closes [#3630](https://github.com/markuplint/markuplint/issues/3630)
- **rules:** implement conditional type resolution for input value ([#3598](https://github.com/markuplint/markuplint/issues/3598)) ([d478ce6](https://github.com/markuplint/markuplint/commit/d478ce669387c868dd2e4b81cad32bcccddef7f2))
- **rules:** split wai-aria into 16 granular sub-rules ([1aded91](https://github.com/markuplint/markuplint/commit/1aded912ca839a75b89d14f3ae6ba30c2701a61b)), closes [#3645](https://github.com/markuplint/markuplint/issues/3645)
- **types:** add SimpleColor, Email, and DateTime subtype validators ([1687931](https://github.com/markuplint/markuplint/commit/1687931df058d334797135a925fdf738970ac25a)), closes [#3598](https://github.com/markuplint/markuplint/issues/3598)
- **types:** add SRIHash type for integrity attribute validation ([7672999](https://github.com/markuplint/markuplint/commit/7672999a17f7d96dc286aabfcea5cc0861b73be5))
- **types:** add SRIHash type for integrity attribute validation ([ea30c84](https://github.com/markuplint/markuplint/commit/ea30c84a87025ca5d7284ce5eaad89cc3c802d92))
- **types:** add URL validation with strict checks ([3e64e86](https://github.com/markuplint/markuplint/commit/3e64e86331f92b5914a4107407f9b25233188083))
- **vscode:** add suppressed message prefix and blame parser tests ([cd80a80](https://github.com/markuplint/markuplint/commit/cd80a802c3bad29a8a1d510d2160a21a6f0a2682))
- **vscode:** add v5 handler with bulk suppression severity downgrade ([f31c0c9](https://github.com/markuplint/markuplint/commit/f31c0c93810a312aba948906f7f80e8814fc4078)), closes [#3536](https://github.com/markuplint/markuplint/issues/3536)

### BREAKING CHANGES

- The default `endOfUnquotedValueChars` no longer includes `/`.
  Unquoted attribute values preserve `/` as part of the value, matching the
  WHATWG HTML "attribute value (unquoted) state". Consumers that relied on `/`
  as a terminator must pass `endOfUnquotedValueChars: ['\t', '\n', '\f', '\r',
' ', '/', '>']` explicitly to `visitAttr()` / `attrTokenizer()`.

Co-Authored-By: Claude Opus 4.6 (1M context) <noreply@anthropic.com>

- @markuplint/spec-generator package is removed.
  Its functionality is now internal to @markuplint/html-spec.
- Prettier is no longer used. Use oxfmt instead.
- ESLint is no longer used. Use oxlint instead.
- The autoLoad option has been removed from APIOptions.
  Rules are now always auto-loaded unconditionally.
  The MLResultInfo_v1 interface has also been removed.
- The autoLoad parameter has been removed from resolveRules().
  Rules are now always auto-loaded unconditionally.
- getIndent() has been removed from the public API.
- getLine() and getCol() have been removed.
  Use getPosition() instead.
- Token.getLine() and Token.getCol() have been removed.
  Use Token.getPosition() instead.

# [5.0.0-rc.1](https://github.com/markuplint/markuplint/compare/v5.0.0-rc.0...v5.0.0-rc.1) (2026-03-27)

### Bug Fixes

- add isFatalError guard to MLEngine.exec and fix accname Deno crash ([c4b20de](https://github.com/markuplint/markuplint/commit/c4b20de128b2cfee582b3588e5004cb90065825b))
- address QA review findings for error consolidation ([ac994ee](https://github.com/markuplint/markuplint/commit/ac994ee4b4150dbcb18b30d412853df086627f87))
- **file-resolver:** handle ERR_PACKAGE_PATH_NOT_EXPORTED in generalImport ([d563d60](https://github.com/markuplint/markuplint/commit/d563d6000c4c38be54c17ea015b0f26c80c5229c)), closes [#3516](https://github.com/markuplint/markuplint/issues/3516)
- **file-resolver:** resolve package subpaths before import to avoid runtime-specific errors ([cb2b641](https://github.com/markuplint/markuplint/commit/cb2b641e25cd9de487d395b6f219dd8b60ecd306))
- fix CI failures for TS 6 compat ([8da30bf](https://github.com/markuplint/markuplint/commit/8da30bf4de34838eef895563f0e0e64006bfc8f8))
- **markuplint:** use platform-native paths in suppressions round-trip test ([df4b6a5](https://github.com/markuplint/markuplint/commit/df4b6a5f83b0fed3f74afba72cccd7bc2dbf8606))
- **ml-core:** add DOM stubs for TS 6 lib.dom.d.ts updates ([837a2ba](https://github.com/markuplint/markuplint/commit/837a2bad5afe967d4d309b91d056b46fc91c7512))
- **spec-generator:** add fetch retry, status check, and output validation ([ca047b2](https://github.com/markuplint/markuplint/commit/ca047b212dcb5acf7b5d370c9713983306d50e2d)), closes [#3456](https://github.com/markuplint/markuplint/issues/3456)
- **test-tools:** adapt matches() stub to TS 6 overloaded signature ([8338282](https://github.com/markuplint/markuplint/commit/83382824f71d2759a00592f56b74f492b743f767))

- feat(ml-core)!: resolve node references via UUID instead of object refs ([e9b6f4e](https://github.com/markuplint/markuplint/commit/e9b6f4e68bda2f60c9fa69699bf251b51874a4ac))
- feat!: adapt framework parsers to UUID-based node references ([6d543b8](https://github.com/markuplint/markuplint/commit/6d543b8c11506fe113d0ceeae3526f552f4ee26d))
- feat(ml-ast)!: replace parentNode/pairNode with UUID string references ([9d56f45](https://github.com/markuplint/markuplint/commit/9d56f4545e7e6b2378043c3c578130bb4ddd72cd))

### Features

- **astro-parser:** add component-scanner subpath export for pretenders auto scan ([3d85bc5](https://github.com/markuplint/markuplint/commit/3d85bc5f5904c0157415de175227eedf89539cda))
- **markuplint:** add experimental bulk suppressions ([bd3ab72](https://github.com/markuplint/markuplint/commit/bd3ab7204870dd6061e8e4ccbeaacd751d069a73)), closes [#3503](https://github.com/markuplint/markuplint/issues/3503)
- **markuplint:** add selector scope (LCA) to bulk suppressions ([84cf73d](https://github.com/markuplint/markuplint/commit/84cf73dd92db49f1f93ff6a5c9b71c7807ce31e9)), closes [#3509](https://github.com/markuplint/markuplint/issues/3509)
- **svelte-parser:** add component-scanner subpath export for pretenders auto scan ([fc8db17](https://github.com/markuplint/markuplint/commit/fc8db17ec40af73911d52ec9b03ca9143b115315))
- **vue-parser:** add component-scanner subpath export for pretenders auto scan ([ac8e0f5](https://github.com/markuplint/markuplint/commit/ac8e0f52be19cc0714593e26066f2f8cef9c96cd))

### BREAKING CHANGES

- MLDOM now resolves parent and pair nodes via UUID
  strings from the AST instead of direct object references.

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>

- Parser output no longer contains parentNode/pairNode
  object references. Use parentNodeUuid/pairNodeUuid string fields instead.

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>

- `parentNode` and `pairNode` properties on AST nodes
  are replaced by `parentNodeUuid` and `pairNodeUuid` (UUID strings).
  The old object reference properties are removed from the parse output
  by post-processing.

# [5.0.0-rc.0](https://github.com/markuplint/markuplint/compare/v5.0.0-alpha.3...v5.0.0-rc.0) (2026-03-12)

### Bug Fixes

- **/issue:** align template with repo issue templates and update CLAUDE.md ([6d82962](https://github.com/markuplint/markuplint/commit/6d8296203a319410c142c142f3badbfca5fc3f16))
- **file-resolver:** resolve glob results to absolute paths for Windows compatibility ([79a7844](https://github.com/markuplint/markuplint/commit/79a7844823755d886466297f960c3b21f1feec8f))
- **markuplint:** guard Error.stack access for Deno source map compat ([40508a3](https://github.com/markuplint/markuplint/commit/40508a3e25a9ed84f84f63adc95cc524628b9468))
- **pretenders,ml-config:** add scan field to JSON schema and narrow getParser error handling ([e5fda17](https://github.com/markuplint/markuplint/commit/e5fda171f886c1b65d6f0e536c182cebb279ea07))
- **pretenders:** add error handling to parseComponent and resolveBarrelExport ([c203c4b](https://github.com/markuplint/markuplint/commit/c203c4be341c89abfd0ba7991f09d8322d17728e))
- **pretenders:** address QA review findings for import resolver phase 2 ([d8fd73f](https://github.com/markuplint/markuplint/commit/d8fd73f533e9b1febec05d93f144f2d5122cffc9))
- **pretenders:** align import-resolver with [#3335](https://github.com/markuplint/markuplint/issues/3335) design spec ([448181a](https://github.com/markuplint/markuplint/commit/448181ac819e279c925e68c8f5577c7a7cd8ae61)), closes [#3339](https://github.com/markuplint/markuplint/issues/3339) [#3340](https://github.com/markuplint/markuplint/issues/3340)
- **pretenders:** fix ensureInit TOCTOU race condition ([d9643d8](https://github.com/markuplint/markuplint/commit/d9643d8b679e888b143d9d47f243e35fbeeb6752))
- **pretenders:** fix false positives in children detection and harden tests ([96f7af3](https://github.com/markuplint/markuplint/commit/96f7af3adf4d6a3b8c65a9e9464cf1bf34c48613))
- **pretenders:** guard dynamic parser imports and improve test coverage ([9667aa1](https://github.com/markuplint/markuplint/commit/9667aa1278a3ac737fa8c6cfc2df5c1ffd9834c9))
- **pretenders:** handle empty path edge case in deriveName ([0613743](https://github.com/markuplint/markuplint/commit/0613743c3a83c124b90a5e3f54c62e23b2a7b3bd))
- **pretenders:** pass importPath in both scanners to prevent name collision ([8644b21](https://github.com/markuplint/markuplint/commit/8644b21b99f1a5a13ab58a4d6d042d2e1aa2a446))
- **pretenders:** rename createIndentity to createIdentity ([e8f37e5](https://github.com/markuplint/markuplint/commit/e8f37e52f32107e7cc9a9415d2edb6b3bb442fe5))
- **pretenders:** warn when parser package is not found ([03d567e](https://github.com/markuplint/markuplint/commit/03d567e937228ecfd5b3d9d7811814efd9dd2d09))
- **rules:** update ARIA version default from 1.2 to 1.3 in schema.json ([f25185f](https://github.com/markuplint/markuplint/commit/f25185f124815a2a51666e8b326ba59baf2c8c93))
- **rules:** use forLegacyNode import for BCD to fix ERR_IMPORT_ATTRIBUTE_MISSING ([53f236e](https://github.com/markuplint/markuplint/commit/53f236e1e73d6dca569d7602a1d3e31e42bd0461)), closes [#3328](https://github.com/markuplint/markuplint/issues/3328)
- use visited set for cycle detection in dependencyMapper ([8821f4f](https://github.com/markuplint/markuplint/commit/8821f4fab9cb900582ae0f991e5efe7be413d584)), closes [#3336](https://github.com/markuplint/markuplint/issues/3336)

### Features

- add migrate4-5 skill for vercel-labs/skills ([297d0cf](https://github.com/markuplint/markuplint/commit/297d0cf8343f17893fa47d727e16aac262bbd714))
- **html-spec:** add experimental focusgroup and focusgroupstart global attributes ([ff406f1](https://github.com/markuplint/markuplint/commit/ff406f1be43c9669e57ea0f05de161b797fc5ecc)), closes [#3384](https://github.com/markuplint/markuplint/issues/3384)
- **ml-config,file-resolver:** wire scan field into config pipeline ([76b042a](https://github.com/markuplint/markuplint/commit/76b042a159b4037d3fff4e7c9a5c9be4d6dba44c)), closes [#3335](https://github.com/markuplint/markuplint/issues/3335) [#3336](https://github.com/markuplint/markuplint/issues/3336) [-#3341](https://github.com/-/issues/3341) [#3335](https://github.com/markuplint/markuplint/issues/3335)
- **pretenders,ml-core:** implement slots detection in JSX scanner and ml-core consumption ([ad9c8e2](https://github.com/markuplint/markuplint/commit/ad9c8e20d233cddc752fce9ad83838857f81787f)), closes [#3341](https://github.com/markuplint/markuplint/issues/3341)
- **pretenders:** add import-resolver module via es-module-lexer ([19c9f65](https://github.com/markuplint/markuplint/commit/19c9f65b3856613fa2d7bc59cc79d5b829894663)), closes [#3339](https://github.com/markuplint/markuplint/issues/3339)
- **pretenders:** add MLAST-based templateScanner for Vue/Svelte/Astro ([b710639](https://github.com/markuplint/markuplint/commit/b71063937bd13523a7fef31da2c2f9095674a957)), closes [#3338](https://github.com/markuplint/markuplint/issues/3338)
- **pretenders:** dispatch CLI input to both JSX and template scanners ([a5535af](https://github.com/markuplint/markuplint/commit/a5535af1e7e496f570cddce52148eb21f9611cfe))
- **pretenders:** import resolver phase 2 — dynamic imports, Vue Options API, barrel files ([203d4fb](https://github.com/markuplint/markuplint/commit/203d4fb5bfdc0656f95a39af23b5e079ea324d39)), closes [#3359](https://github.com/markuplint/markuplint/issues/3359)

# [5.0.0-alpha.3](https://github.com/markuplint/markuplint/compare/v5.0.0-alpha.2...v5.0.0-alpha.3) (2026-02-26)

### Bug Fixes

- **cli-utils:** return empty string from unifiedDiff for identical inputs ([a738284](https://github.com/markuplint/markuplint/commit/a738284e439724da17d3444ac176ccc3d9bd2008))
- **ml-core:** treat edits within a single FixData as atomic unit ([0bb980b](https://github.com/markuplint/markuplint/commit/0bb980b7cc6fc9b89a82f3d4df58b7137a6b8766))
- **rules:** remove redundant untranslated message from non-existent-role ([6c002bb](https://github.com/markuplint/markuplint/commit/6c002bb03d44c9a5561c4a40840820e1ada31025))
- **vscode:** inline offsetToPosition to avoid unpublished @markuplint/shared export ([350bac4](https://github.com/markuplint/markuplint/commit/350bac41d9d898ac22047d324cbf4de13580e4bd))
- **website:** remove broken anchor from fixable note links ([0352cca](https://github.com/markuplint/markuplint/commit/0352ccaee06b647aca55a9ec2455335bc8e91b68))

### Features

- **cli-utils:** add specConformance to messageToString ([fda8660](https://github.com/markuplint/markuplint/commit/fda866061dbd8a989ca3c393487ea95be89b5a67))
- **i18n:** add "should/must be before" sentence translations for attr-order rule ([4a61c63](https://github.com/markuplint/markuplint/commit/4a61c63ceba21e77db77f70a263737fc0f692326))
- **markuplint:** add --fix-dry-run CLI flag and fix summary passthrough ([ecd4550](https://github.com/markuplint/markuplint/commit/ecd455042d732f950b16ca79c283bd95dc3c2a72))
- **markuplint:** add fixSummary to lint event and fixable test fixtures ([287a8be](https://github.com/markuplint/markuplint/commit/287a8be7d96e121115e357f1696314dd6b0f1a1c))
- **markuplint:** display specConformance in CLI reporters ([aaae2de](https://github.com/markuplint/markuplint/commit/aaae2de8166d6b6151f7c397ba7cd99d4a867442))
- **ml-config:** add FixToken type and JSDoc to IRuleFixer methods ([c39d3ce](https://github.com/markuplint/markuplint/commit/c39d3ceaf81ba131d4c1d0efb500d36f327081c4))
- **ml-core:** add cursor offset computation and fix summary metadata ([74b6e28](https://github.com/markuplint/markuplint/commit/74b6e28e4be2802e841697899f57f6ae04e4ffe9))
- **ml-core:** add multi-pass fix loop and cycle detection ([866b1d5](https://github.com/markuplint/markuplint/commit/866b1d54199ed1f1b5195cd0f61f3ee392b1d8a7))
- **rules:** add attr-order rule for attribute sorting ([993c0a5](https://github.com/markuplint/markuplint/commit/993c0a53823206dfa24ba699bffc27e25b11ab00))
- **rules:** add fix callbacks to 6 rules and extract shared helpers ([a3bf3c6](https://github.com/markuplint/markuplint/commit/a3bf3c69c028917548c2cc762e1562e8d99dbd9b))
- **rules:** add fixable flag to rule metadata ([10e3f26](https://github.com/markuplint/markuplint/commit/10e3f266a3431a0cae9eb402f02f00031421ac7b))
- **rules:** add head-element-order rule for head element sorting ([4f72f35](https://github.com/markuplint/markuplint/commit/4f72f350fe2fceafbb811e3538e771834fb87854))
- **rules:** support event name array for no-use-event-handler-attr ([5e854b2](https://github.com/markuplint/markuplint/commit/5e854b2198aff43b83fd5b8a8f93f840c50536ea))
- **shared:** add getPosition utility for offset-to-line/column conversion ([1cfab8b](https://github.com/markuplint/markuplint/commit/1cfab8b69614e9f9e8da87cfce5a96b2865b9a0e))
- **vscode:** add Code Action support for autofix ([2e5e04e](https://github.com/markuplint/markuplint/commit/2e5e04e6cb6fdefcd14e476d362b1ab69a83a89c))
- **vscode:** display specConformance and unify separator ([dfba104](https://github.com/markuplint/markuplint/commit/dfba1046c052a0d6c631dc174b6fadd2006c2b74))
- **website:** show fixable badge on rule list and detail pages ([8523569](https://github.com/markuplint/markuplint/commit/85235696e6fa5f8c8b91931216ba4f1b07957e8d))

### Reverts

- restore eslint config and lint globs to match dev ([d71a7a5](https://github.com/markuplint/markuplint/commit/d71a7a52d2743c5a09a07f566fd5ae157fad4a3b))

# [5.0.0-alpha.2](https://github.com/markuplint/markuplint/compare/v5.0.0-alpha.1...v5.0.0-alpha.2) (2026-02-23)

### Bug Fixes

- **vscode:** handle empty string from VS Code config for ariaVersion ([7cef580](https://github.com/markuplint/markuplint/commit/7cef58014d433de7acd0126e500784410c727edc))
- **vscode:** remove hardcoded ARIA version default to follow markuplint's default ([f94a692](https://github.com/markuplint/markuplint/commit/f94a692378a18688ffff433ed42efc37ee24887c))

### Features

- **html-spec:** add 32 MathML element specifications ([2acf2e1](https://github.com/markuplint/markuplint/commit/2acf2e1f1c6f536a6de424a6b7eb6c9b9ca2c178))
- **markuplint:** integrate autofix results into MLEngine ([1558a5c](https://github.com/markuplint/markuplint/commit/1558a5cbdddda6845cf2570252920f5c489a6acc))
- **ml-config:** add autofix type definitions ([d7149c3](https://github.com/markuplint/markuplint/commit/d7149c319fe5f24dc96bfcbd5d83206c0f8e61ed))
- **ml-core:** implement autofix engine with fix-applier and rule-fixer ([36efcec](https://github.com/markuplint/markuplint/commit/36efcecb17e2f4e0729390b1684e571c13c38a38))
- **ml-spec:** add MathML content model categories and namespace support ([80f0945](https://github.com/markuplint/markuplint/commit/80f0945595aed48c9766423e83e8cd2b1c454a54))
- **parser-utils:** add MathML namespace detection ([6c27e45](https://github.com/markuplint/markuplint/commit/6c27e45475104d744a8109e8e36698bd9dba4e8b))
- **rules:** add inline fix callbacks to three rules ([16f9600](https://github.com/markuplint/markuplint/commit/16f9600a1f495046541c195859e218ca6dd61eca))
- **selector:** add MathML namespace selector support ([59c385d](https://github.com/markuplint/markuplint/commit/59c385dedb28c0be2fa9fbbb351e8debd0401412))
- **spec-generator:** add MathML element scraping support ([0c56ba4](https://github.com/markuplint/markuplint/commit/0c56ba4c8ca1a2e401da5cfea0f5cf8f9056f737))
- **vscode:** add workingDirectories option for monorepo support ([69aa2ee](https://github.com/markuplint/markuplint/commit/69aa2ee66e2ffd3973ebc6953dc6e48aa4320288)), closes [#1287](https://github.com/markuplint/markuplint/issues/1287)
- **website:** add visual regression tests and improve CI workflow ([d1286d6](https://github.com/markuplint/markuplint/commit/d1286d611f140b87308ad7f57eca3cacfa7b36b7)), closes [#1386](https://github.com/markuplint/markuplint/issues/1386)

### BREAKING CHANGES

- **ml-core:** verify() now returns VerifyResult instead of
  Violation[]. RuleSeed.fix() is removed in favor of inline fix
  callbacks on report().

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>

# [5.0.0-alpha.1](https://github.com/markuplint/markuplint/compare/v5.0.0-alpha.0...v5.0.0-alpha.1) (2026-02-22)

### Bug Fixes

- **file-resolver:** fix matches() normalization asymmetry and harden tests ([4651df9](https://github.com/markuplint/markuplint/commit/4651df9679427755a3848937b3b8f5546cb04371))
- **file-resolver:** fix Windows path normalization for non-C: drives ([f31a942](https://github.com/markuplint/markuplint/commit/f31a9427fc417f444df26ad1a931d4df5957f29f)), closes [#1806](https://github.com/markuplint/markuplint/issues/1806)
- **file-resolver:** skip platform-specific fromFileURL tests per OS ([4c05356](https://github.com/markuplint/markuplint/commit/4c0535657a748d63f7832efeb3d33b43e5b8e081))
- **ml-spec:** add transparent traversal fallback in collectLabelText ([d6096c1](https://github.com/markuplint/markuplint/commit/d6096c1ceba190e7799974d0c682695946f852ed))
- **parser-utils:** skip text trimming when text node is a descendant of the next node ([1bfcede](https://github.com/markuplint/markuplint/commit/1bfcedebbd115ea817df76a979b4e10a26d0a2b2))

- fix(rules)!: remove complementary from top-level landmark check ([4643651](https://github.com/markuplint/markuplint/commit/4643651d256276ae0473d4756e72277d59398e3d))
- feat(ml-spec)!: update default ARIA version to 1.3 ([c3b56e2](https://github.com/markuplint/markuplint/commit/c3b56e2bf06a667a00aa621f2f51a082a90d4e2f))

### Features

- **html-spec:** add conditional aside role mapping for ARIA 1.3 ([f3315b7](https://github.com/markuplint/markuplint/commit/f3315b7352d17308c8d6edfc0831da3cb33a0922))
- **react-spec:** use acceptedAttrNames and add contenteditable override ([62656e5](https://github.com/markuplint/markuplint/commit/62656e56771d88cf79976750bf261b4d217ca464))
- **svelte-spec:** use acceptedAttrNames and add contenteditable override ([60a6279](https://github.com/markuplint/markuplint/commit/60a627907b93543b542b9578b53cbe06406a5196))

### BREAKING CHANGES

- The landmark-roles rule no longer checks that
  complementary landmarks are top-level. This aligns with axe-core's
  deprecation of landmark-complementary-is-top-level.

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>

- The default ARIA specification version used when none
  is explicitly configured changes from 1.2 to 1.3. This may produce
  different lint results for rules that depend on ARIA version.

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>

# [5.0.0-alpha.0](https://github.com/markuplint/markuplint/compare/v4.14.1...v5.0.0-alpha.0) (2026-02-20)

### Bug Fixes

- **config-presets:** scope tabindex allowAttrs to non-dialog elements ([faa327d](https://github.com/markuplint/markuplint/commit/faa327db131f123dd0ecca8fc76db3d576541597))
- **create-rule:** use toSorted in spec files to satisfy ESLint ([130372f](https://github.com/markuplint/markuplint/commit/130372fb5f74802f66b31ea9b50c4825d54f1850))
- disable unicorn/no-array-sort rule and fix no-immediate-mutation ([bf76be2](https://github.com/markuplint/markuplint/commit/bf76be26478aa2a03528f9182cb11d123b44db44))
- **file-resolver:** use "options" instead of deprecated "option" in test fixtures ([98a53f2](https://github.com/markuplint/markuplint/commit/98a53f27c4a6e640f20e2c74421c1cdeba3e7db5))
- **github:** use local vitest instead of npm: specifier in Deno CI ([de26c07](https://github.com/markuplint/markuplint/commit/de26c07b78324a4e6fa88b5afa0fdd802dec46f3))
- **html-spec:** add aria-valuenow restrictions and missing alt fields ([b5af2b5](https://github.com/markuplint/markuplint/commit/b5af2b57238e40c4bf807fb968b4309871709046)), closes [#3214](https://github.com/markuplint/markuplint/issues/3214) [#2465](https://github.com/markuplint/markuplint/issues/2465)
- **html-spec:** add missing dpub-aria source URL to generated spec data ([0797e83](https://github.com/markuplint/markuplint/commit/0797e832a4b1c6ce80b1dc32529228db5a3e07cb))
- **html-spec:** fix optgroup selector and remove stale comment ([f6bcd7f](https://github.com/markuplint/markuplint/commit/f6bcd7f7036516e236117c34349085986efacfc3))
- **html-spec:** mark input switch attribute as non-standard ([5b28f44](https://github.com/markuplint/markuplint/commit/5b28f447b31f38420b8e0cc91827f66e0fe4331d))
- **html-spec:** update ARIA role descriptions for combobox, tab, and tabpanel ([4b8e5cc](https://github.com/markuplint/markuplint/commit/4b8e5cc69c9e2bd1c83b8dbf0a991324263a7156))
- **html-spec:** update as attribute enum values based on WHATWG spec changes ([f10bd77](https://github.com/markuplint/markuplint/commit/f10bd77e647d37b41a0ee99b1adfe4fd0cb42831)), closes [whatwg/html#10212](https://github.com/whatwg/html/issues/10212) [whatwg/html#11981](https://github.com/whatwg/html/issues/11981) [#1987](https://github.com/markuplint/markuplint/issues/1987)
- **jsx-parser:** add type assertion for error.location in parseError ([7fc2d5c](https://github.com/markuplint/markuplint/commit/7fc2d5c5c01cf3877ce28a218884acae313f39ea))
- **jsx-parser:** use error.location instead of getter properties for parse error position ([674ad9a](https://github.com/markuplint/markuplint/commit/674ad9a5b9d71feda6d3f64839896e962a4d9f63))
- **markuplint:** remove async from i18n since os-locale v8 is sync ([3d1f4a6](https://github.com/markuplint/markuplint/commit/3d1f4a68afd2c2a2eac286710d9874dec492c326))
- **markuplint:** set LANG=en in allow warnings test for CI compatibility ([5d4ea00](https://github.com/markuplint/markuplint/commit/5d4ea003e8153e481b9501b18253757a4b891267))
- **markuplint:** update os-locale from v6 to v8 ([f10d128](https://github.com/markuplint/markuplint/commit/f10d1280b9dec56ff34fe0d27065f69a61d9231d))
- **ml-core:** improve detection of namespace ([5b507ad](https://github.com/markuplint/markuplint/commit/5b507ad7c19c5015b8ce587845d901e31dfa6518))
- **ml-spec:** add explicit return type to getContentModel to fix d.ts output ([52724e5](https://github.com/markuplint/markuplint/commit/52724e5f40813b7637862bfe5c7d40f3908113b3))
- **ml-spec:** fix broken getContentModel cache using WeakMap ([4074caa](https://github.com/markuplint/markuplint/commit/4074caa002fed6fd5a8b63da88ea356b544d1f57)), closes [#1022](https://github.com/markuplint/markuplint/issues/1022)
- **ml-spec:** gate context role transparency to ARIA 1.3 only ([0535787](https://github.com/markuplint/markuplint/commit/053578760013f308e6135fb4c482e90e0d983643))
- replace semicolons with && and remove actionlint glob arg for Windows compat ([9bb892c](https://github.com/markuplint/markuplint/commit/9bb892c7b425bccf7d666340965c6ddc90654c78))
- replace single quotes with double quotes in website scripts for Windows compat ([4775ea8](https://github.com/markuplint/markuplint/commit/4775ea84eda8f1e616fa41d17ad8875b528c9b97))
- resolve additional eslint-plugin-unicorn v63 errors ([e58a72c](https://github.com/markuplint/markuplint/commit/e58a72c17c97bbec522f9513b99777fac6904d64))
- **rules:** address review feedback for require-dialog-autofocus ([6fcadb2](https://github.com/markuplint/markuplint/commit/6fcadb2ab0e6a974e8ba6f644eff914a7840b8ef))
- **spec-generator:** add windowsPathsNoEscape option to glob call ([77189eb](https://github.com/markuplint/markuplint/commit/77189ebaa7511c32e50246a4b70dbe495117b784))
- **spec-generator:** disable progress bar in CI and run up:gen twice daily ([526044d](https://github.com/markuplint/markuplint/commit/526044d26ed207e0c2a04c266c9491a14c56b3e1))
- **svelte-parser:** map IDL attribute names to content attribute names ([3e5006f](https://github.com/markuplint/markuplint/commit/3e5006f2b9f6dd5ca3af3c8727439d9ab04d696b))
- **svelte-spec:** allow IDL property attributes on form elements ([418e88d](https://github.com/markuplint/markuplint/commit/418e88dac4158d25be883f1495592c495849ca75)), closes [#2590](https://github.com/markuplint/markuplint/issues/2590)
- **test:** add pnpm.overrides to sandbox tests for local dep resolution ([a46b3da](https://github.com/markuplint/markuplint/commit/a46b3da5b16b6b3854f70afaf11398df63046aa9))
- treat orphaned end tags as bogus instead of plain text ([#1575](https://github.com/markuplint/markuplint/issues/1575)) ([557199a](https://github.com/markuplint/markuplint/commit/557199a6960ab35573a544f9a33c00e98eb9967e))
- **types:** accept BCP 47 private-use tags like x-default ([#718](https://github.com/markuplint/markuplint/issues/718)) ([b335452](https://github.com/markuplint/markuplint/commit/b3354523d0a0686fd029f1e3e81ec3900bc6d4a8))
- **types:** propagate caseInsensitive param in Token array recursion ([2d72f96](https://github.com/markuplint/markuplint/commit/2d72f96774cf733842392ce69700cd31f7783105))
- **types:** reject mixed width and density descriptors in Srcset validator ([00a2ad0](https://github.com/markuplint/markuplint/commit/00a2ad0c5e70d35bc1842476ab54ecf381f6ebcc))
- **types:** use instanceof TypeError for URL validation error handling ([9fd23fa](https://github.com/markuplint/markuplint/commit/9fd23fa4a662bd1394042c89a2c049992fa652c1))
- update glob import to use named export ([c78c98f](https://github.com/markuplint/markuplint/commit/c78c98ff2b4855853f116911eaaf37a773c4ae66))
- use explicit `export type` for type-only re-exports ([7c77c05](https://github.com/markuplint/markuplint/commit/7c77c05619518c8d18a183132040f5b2cd0ab6ec))
- use postinstall instead of prepare for husky setup ([6f56982](https://github.com/markuplint/markuplint/commit/6f56982cbd860ae6b6e7a1acae85ecb7c1dc9787))
- **vscode:** activate extension before command registration tests ([73cf1e2](https://github.com/markuplint/markuplint/commit/73cf1e23255415a82bb77fd32dbf76cea288bb5d))
- **vscode:** add caret to engines.vscode for forward compatibility ([068e72f](https://github.com/markuplint/markuplint/commit/068e72faac12448cebae186531059e169191b08d))
- **vscode:** deep-clone defaultConfig and align fallback values ([c6d1876](https://github.com/markuplint/markuplint/commit/c6d187657bbd4ed3695a114d994a719b7fa21640))
- **vscode:** guard enable check against undefined ([bc1ae12](https://github.com/markuplint/markuplint/commit/bc1ae12f2652183852f9231091ff4803d6963120))
- **vscode:** poll for extension availability before activation in tests ([735b32a](https://github.com/markuplint/markuplint/commit/735b32a073a923a0b7ab5d06cfd59827d065c108))
- **vscode:** register commands before config/client setup in activate() ([4a1b7b3](https://github.com/markuplint/markuplint/commit/4a1b7b3721785fefb6f528c9495875c75295aafd))
- **vscode:** use getConfiguration('markuplint') in config test ([e22a7a7](https://github.com/markuplint/markuplint/commit/e22a7a7a0b108de0e04a03b870f66666e26d7d3d))
- **vscode:** use JSON round-trip instead of structuredClone for config ([e70ee38](https://github.com/markuplint/markuplint/commit/e70ee38246cd7a757d4d7143ab63f29f7b6384c1))
- **vscode:** use scoped getConfiguration for per-language config ([bc5c29e](https://github.com/markuplint/markuplint/commit/bc5c29e6eb1e844b92348345008b3ccb3d064b6a))
- **vue-parser:** update vue-eslint-parser to 10.3.0 and fix TS4053 errors ([b4633ea](https://github.com/markuplint/markuplint/commit/b4633eaeeb55c3b969127071094fde8e51bfb451))
- **website:** strip README.md suffix from rule cross-references ([63c0642](https://github.com/markuplint/markuplint/commit/63c0642bc8e7b398eb9b07e7b0d6a14f01dd6eb6))

### Code Refactoring

- **ml-config:** remove array support for specs ([d45663b](https://github.com/markuplint/markuplint/commit/d45663ba9fd19b111f19b21ba3eecf95895d18ac))
- **ml-config:** remove deprecated rule types ([e5d2b2d](https://github.com/markuplint/markuplint/commit/e5d2b2d6b5d7f6a060e1ea2160be97ad3ca02084))

- feat(rules)!: simplify invalid-attr options and remove attrs ([3ced12d](https://github.com/markuplint/markuplint/commit/3ced12d200f12ba4c9e177c9aaca25e7e24a9151))
- feat(rules)!: add no-unsupported-features rule for browser support checks ([8525a96](https://github.com/markuplint/markuplint/commit/8525a96fb04f634820362a9a73d6541284b53686))
- feat!: stop loading default config when --config is specified (#1862) ([1b8aa71](https://github.com/markuplint/markuplint/commit/1b8aa710bad65fa626e55a0ebae80d591b915e31)), closes [#1862](https://github.com/markuplint/markuplint/issues/1862)
- feat!: remove deprecated v1 API ([f8999ae](https://github.com/markuplint/markuplint/commit/f8999aecc8e05c3ba2022a93698c87b01bbd573b))
- refactor(ml-config)!: change pretenders merge behavior ([e7b00ab](https://github.com/markuplint/markuplint/commit/e7b00abd80dd75a6060697b30d59d0371ae3694b))
- refactor(ml-config)!: change rule value array merge to override ([05c23ac](https://github.com/markuplint/markuplint/commit/05c23ace31a3429233b3411c8b95ae62438be6e5)), closes [#1104](https://github.com/markuplint/markuplint/issues/1104)
- refactor(ml-config)!: replace deepmerge with shallow merge ([15b4945](https://github.com/markuplint/markuplint/commit/15b494546b9016189a790b2ea49fcc2bb38c85c4))
- feat(rules)!: change ignoreOmittedElements default to true ([5ec04a7](https://github.com/markuplint/markuplint/commit/5ec04a7d63cbf19846b42124c22653197f603a59)), closes [#3136](https://github.com/markuplint/markuplint/issues/3136)
- feat(markuplint)!: wire ruleCommonSettings and set allowWarnings default to true ([79524a4](https://github.com/markuplint/markuplint/commit/79524a407f1bf5015c700d11599c4caca0d3a33d))
- refactor(file-resolver)!: drop MLMarkupLanguageParser support ([3272ee7](https://github.com/markuplint/markuplint/commit/3272ee72a7c4fb3105fbecd41ec4ba5eff030092))
- refactor(rules)!: replace selfClosingSolidus with tagCloseChar ([f9cd9d8](https://github.com/markuplint/markuplint/commit/f9cd9d81bfb0ba49c2578eace7b04a9a1ebdd12a))
- feat(ml-core)!: adapt DOM layer to simplified AST types ([5d92f2b](https://github.com/markuplint/markuplint/commit/5d92f2be75ce0d45823fb26f72588aecee278ba3))
- refactor(astro-parser)!: update for simplified AST token properties ([4c05de1](https://github.com/markuplint/markuplint/commit/4c05de151d30233a8d4a184c4cb70c26de19b36b))
- refactor(pug-parser)!: update for simplified AST token properties ([7e0704e](https://github.com/markuplint/markuplint/commit/7e0704e32761f418a0c2e078557e797dae80b722))
- refactor(svelte-parser)!: use blockBehavior and simplified tokens ([7342981](https://github.com/markuplint/markuplint/commit/734298138b1d56685499415db397be7136fcb75d))
- refactor(vue-parser)!: update for simplified AST token properties ([b7e52df](https://github.com/markuplint/markuplint/commit/b7e52df21b6af0a4f2b61b327e60ed609f4359cc))
- refactor(jsx-parser)!: update blockBehavior comment for new API ([efab137](https://github.com/markuplint/markuplint/commit/efab137c748647f64d6b4fbbcb0f48fc7f7a5217))
- refactor(html-parser)!: update for simplified AST token properties ([524ce5d](https://github.com/markuplint/markuplint/commit/524ce5d6fc23c8bff73583ed4ac42fdff1759938))
- feat(parser-utils)!: adapt to simplified MLASTToken properties ([5cbbc9c](https://github.com/markuplint/markuplint/commit/5cbbc9ca8f77a71d99bffa14b193c79b26c1c415))
- feat(ml-ast)!: simplify AST token properties and restructure block types ([78f8a77](https://github.com/markuplint/markuplint/commit/78f8a77c76728df8090fcf54c7c5541bedb56f9d))

### Features

- add @markuplint/htmx-spec and @markuplint/alpine-spec packages ([75f5cd6](https://github.com/markuplint/markuplint/commit/75f5cd68e33ef3a53483254c2956f8c07ec235b6))
- add /issue slash command for GitHub Issue analysis ([d29dd92](https://github.com/markuplint/markuplint/commit/d29dd9290097def14824b5e0bded27ca0ce5b65c))
- add product-manager and qa-engineer skills ([9bd0b4c](https://github.com/markuplint/markuplint/commit/9bd0b4cbbd45bb887126e3efba5fbd0826bbddf2))
- add specConformance, named nodeRules, and namespace wildcard to config schema ([4b69f6f](https://github.com/markuplint/markuplint/commit/4b69f6f07efaae129d0ec347862ad73a212225aa))
- **alpine-parser:** support loop blocks ([d92c53c](https://github.com/markuplint/markuplint/commit/d92c53ce7337a2b39f78cbc43edbe1aba2232bae))
- **astro-parser:** support loop blocks ([ebe2eb6](https://github.com/markuplint/markuplint/commit/ebe2eb6b85aa32ff3f29964e333d058afe99d18b))
- **config-presets:** add compat preset and extend recommended ([c306134](https://github.com/markuplint/markuplint/commit/c3061348f1d8034f5b7b6ebad630fd9b1f8edef8))
- **config-presets:** add link-types rule to html-standard preset ([5e4a4d0](https://github.com/markuplint/markuplint/commit/5e4a4d01211a7bdbd08f20e76d83d9e052ceace0))
- **config-presets:** add named nodeRules and specConformance to presets ([c94e82f](https://github.com/markuplint/markuplint/commit/c94e82f226ceffbd89b12fcd04e7ee556f8c4063))
- **config-presets:** add named rule groups and specConformance to all presets ([1ef5d58](https://github.com/markuplint/markuplint/commit/1ef5d58dfbc0a02e6574448fa58b419115baceb2))
- **config-presets:** add no-shortcut-icon rule to html-standard preset ([6420fbc](https://github.com/markuplint/markuplint/commit/6420fbc5728ffe5a79b50e7694ddf93d00c01b50)), closes [#715](https://github.com/markuplint/markuplint/issues/715)
- **config-presets:** add redundant-accessible-name rule to a11y preset ([8c66b37](https://github.com/markuplint/markuplint/commit/8c66b37714abfa3f0a0c95564f703e00f963ca7c))
- **config-presets:** add srcset-sizes-constraint to html-standard preset ([9a3f564](https://github.com/markuplint/markuplint/commit/9a3f5643a9f0bfe0f437ab6f4415f6e5d35a0847))
- **config-presets:** disallow user-scalable=no in viewport meta for a11y preset ([9703c79](https://github.com/markuplint/markuplint/commit/9703c791fa220dc28698e3d7a27c19e716de21de))
- delete htmx-parser, simplify alpine-parser, add migration guide and tests ([f8dbb09](https://github.com/markuplint/markuplint/commit/f8dbb090707d8cfbf3d859a9b868b2087064f89b))
- **file-resolver:** add .jsonc config file support via cosmiconfig ([755848d](https://github.com/markuplint/markuplint/commit/755848dbec75105e3cdf9de6becb84546b66deec))
- **html-spec:** add 41 DPub ARIA roles to generated spec data ([a98b9e5](https://github.com/markuplint/markuplint/commit/a98b9e53b5d96b700e66291dd643534f7df5cbaf))
- **html-spec:** require href or imagesrcset on link element ([e6a2631](https://github.com/markuplint/markuplint/commit/e6a26318ed8e4be9ba4e81884eb0b879a816efb5)), closes [#717](https://github.com/markuplint/markuplint/issues/717)
- **i18n:** add Japanese translations for context role messages ([f57ad49](https://github.com/markuplint/markuplint/commit/f57ad4975cb2384ce110c1136f4c78864da2d9a7))
- **jsx-parser:** support loop blocks ([8b287a8](https://github.com/markuplint/markuplint/commit/8b287a811bab67a17a8dd9372058721e4416ab70))
- **markdown-parser:** add Markdown parser for markuplint ([cc30558](https://github.com/markuplint/markuplint/commit/cc3055816f1fad56ba4691df445865f3f82dc500))
- **markuplint:** display virtual rule names in reporters ([39a0473](https://github.com/markuplint/markuplint/commit/39a04737926d254d72082a1091b931c72b68cbc6))
- **mdx-parser:** add MDX parser for markuplint ([a097250](https://github.com/markuplint/markuplint/commit/a0972504aac1317cda5b2e6f0b2f3a1d7bc578fd))
- **ml-config:** add name and specConformance properties to nodeRule types ([af53042](https://github.com/markuplint/markuplint/commit/af5304218f7a207a1d8e61464c81c42d5ee1bf01))
- **ml-config:** add named rule group types, merge logic, and type guards ([9f625fd](https://github.com/markuplint/markuplint/commit/9f625fdcd9bc821d2be53668ac0eb676597aa935))
- **ml-config:** add ruleCommonSettings.ariaVersion option ([f2cd713](https://github.com/markuplint/markuplint/commit/f2cd7132311c00c22d68c4685b4a280b77ee6463))
- **ml-core:** add directive and IDL resolution to MLAttr constructor ([ba0ad66](https://github.com/markuplint/markuplint/commit/ba0ad66585c022cdb34fda8a8191bcc9af078e07))
- **ml-core:** add expandNamedRules for named rule groups in rules section ([7eed355](https://github.com/markuplint/markuplint/commit/7eed355075cee90b17a79c0f8a5b18213d1ce54e))
- **ml-core:** implement VirtualRule system for named nodeRules ([864f51d](https://github.com/markuplint/markuplint/commit/864f51d54dba26c6af2bc45eea3566db5f7d8e26))
- **ml-core:** require defaultValue for non-boolean rule types in createRule ([6c99908](https://github.com/markuplint/markuplint/commit/6c999087feff4fb8906cf47d564ee08ca8e5f450)), closes [#808](https://github.com/markuplint/markuplint/issues/808)
- **ml-core:** the each block skips linting in childNodes ([d5ca83d](https://github.com/markuplint/markuplint/commit/d5ca83d5ec6dc9b2f40b5d6599b07cc4746f3dca))
- **ml-core:** wire ruleCommonSettings through MLCore to Document ([28bb176](https://github.com/markuplint/markuplint/commit/28bb17601b983b3789b2ae200bd77ad887905cda))
- **ml-spec,rules:** adopt ARIA 1.3 property names with 1.2 compat ([4f7e54d](https://github.com/markuplint/markuplint/commit/4f7e54d21593495d36e48fbe8ad27f8be85ab5ef))
- **ml-spec:** add ARIA 1.3 generic role transparency and image/img synonym ([58172f0](https://github.com/markuplint/markuplint/commit/58172f0ed3925bc3d68f5573ff0ba9b158db588b)), closes [#1265](https://github.com/markuplint/markuplint/issues/1265) [#2364](https://github.com/markuplint/markuplint/issues/2364)
- **ml-spec:** add context role validation with caching and transparency ([7a27e0d](https://github.com/markuplint/markuplint/commit/7a27e0d729256919c926b03a11daeeebfd513e4b))
- **ml-spec:** add declarative directivePatterns for parser-less framework support ([ceb9aa6](https://github.com/markuplint/markuplint/commit/ceb9aa67048e3a058b40a9e4d91eb903c8ff1861))
- **ml-spec:** add dpubRoles to ARIASpec type and algorithms ([f88fe77](https://github.com/markuplint/markuplint/commit/f88fe778594e032e003c09396e53e9f64d4772c8)), closes [#1490](https://github.com/markuplint/markuplint/issues/1490)
- **ml-spec:** add useIDLAttributeNames to ExtendedSpec type and merge logic ([ad4f563](https://github.com/markuplint/markuplint/commit/ad4f563a417e3a706f04882252aed2e89fb109c3))
- **pug-parser:** support loop blocks ([1ed3ab8](https://github.com/markuplint/markuplint/commit/1ed3ab82203dbb32389c78a669a43412a8b407e2))
- **react-spec:** add useIDLAttributeNames flag for IDL attribute resolution ([8d19c0c](https://github.com/markuplint/markuplint/commit/8d19c0cff75b5f0ee9703df08591642a8bd4fa47))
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
- **spec-generator:** scrape DPub ARIA roles from W3C spec ([681abed](https://github.com/markuplint/markuplint/commit/681abed45c1e61facba040fc3535e3e46ea410be))
- **svelte-spec:** add directivePatterns and useIDLAttributeNames ([78568cf](https://github.com/markuplint/markuplint/commit/78568cff19bef02a8f255eed33bb7e50a8c89c6d))
- **tagged-template-literal-parser:** add tagged template literal parser ([5224ef4](https://github.com/markuplint/markuplint/commit/5224ef40c5d5c6baa4621b86f9a1b251a83b2b91)), closes [#221](https://github.com/markuplint/markuplint/issues/221)
- **types:** add Pattern type to Type union for regex validation ([06528bd](https://github.com/markuplint/markuplint/commit/06528bd63a1988ef06f95c17ae63b88f3e699451))
- **types:** export getCandidate function for attribute name suggestion ([100e467](https://github.com/markuplint/markuplint/commit/100e467bdd8bb5acd6075c2d1e12e3e33f5f9090))
- **types:** export link type data arrays and types ([b45937d](https://github.com/markuplint/markuplint/commit/b45937da166f4032262bcd3be1b3338fa6abdb14))
- update config schema for named rule groups ([9211aa8](https://github.com/markuplint/markuplint/commit/9211aa806fb8845c1bf42d1786459ab8bc379102))
- **vscode:** show specific warning for Node.js 22+ import assertion incompatibility ([7c77bc8](https://github.com/markuplint/markuplint/commit/7c77bc8a6c5ee37f2f9ecfd698459a54913da2ca)), closes [#2838](https://github.com/markuplint/markuplint/issues/2838)
- **vscode:** use ARIA_RECOMMENDED_VERSION constant and add 1.3 to enum ([ff7c3c2](https://github.com/markuplint/markuplint/commit/ff7c3c20baf53710ac46fd875588474589a90141))
- **vue-spec:** add directivePatterns for Vue directive resolution ([2873205](https://github.com/markuplint/markuplint/commit/2873205cff7a7f0c2cc945e008a27e9592bcc876))

### Performance Improvements

- **ml-core:** add memoization cache to MLElement.getAccessibleName() ([cdbe289](https://github.com/markuplint/markuplint/commit/cdbe289755312ee30e3f02171f42bf2c00412eea)), closes [#2179](https://github.com/markuplint/markuplint/issues/2179)
- **rules:** fix exponential slowdown in transparent element resolution ([f657e6a](https://github.com/markuplint/markuplint/commit/f657e6a0156933c3acafb8e3975fbc31488b7cca)), closes [#3249](https://github.com/markuplint/markuplint/issues/3249)
- **selector:** use cached getAccessibleName in :aria() pseudo-class ([42ea466](https://github.com/markuplint/markuplint/commit/42ea4665308e2b90e90856b29be939a6e8022347)), closes [#2179](https://github.com/markuplint/markuplint/issues/2179)

### Reverts

- restore original CLI test assertions ([487c96a](https://github.com/markuplint/markuplint/commit/487c96aed4abebe6029b12c1b09757926f714fe1))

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
- `--config` no longer merges with auto-discovered config files.

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>

- The `exec` export (v1 API) has been removed.

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>

- Pretender files/imports are now overridden instead
  of deep-merged. Pretender data continues to be appended.

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>

- Rule value arrays are now overridden instead of
- Object properties in config are now shallow-merged
  instead of deep-merged. Nested objects within parser, specs, etc.
  will be replaced entirely by the overriding config.

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>

- **ml-config:** The array format for `specs` is no longer accepted.

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>

- **ml-config:** RuleV2, RuleConfigV2, AnyRuleV2 types are removed.
  The deprecated `option` field is no longer supported; use `options`.

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>

- The `ignoreOmittedElements` option in the
  `required-element` rule now defaults to `true` instead of `false`.
  Ghost (omitted) elements implicitly created by the HTML parser
  are no longer counted as satisfying the requirement by default.
  Users who relied on the previous behavior should explicitly set
  `ignoreOmittedElements: false`.
- --allow-warnings now defaults to true. Use --no-allow-warnings
  to restore the previous behavior of returning exit code 1 when warnings exist.
- Remove MLMarkupLanguageParser compatibility from
  resolve-parser. Parser modules must now export MLParserModule
  with a parser property.

* Remove MLMarkupLanguageParser import and union types
* Remove deprecated 'parser' in parserMod check
* Update test mock to use Parser class instance

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>

- The end-tag rule now checks tagCloseChar for
  self-closing detection instead of the removed selfClosingSolidus
  property.

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>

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

- Adapt to renamed token properties and remove
  selfClosingSolidus test.

* Token property access: startOffset -> offset, startLine -> line,
  startCol -> col
* Replace selfClosingSolidus check with tagCloseChar
* Remove selfClosingSolidus test case

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>

- Adapt to renamed token properties and add
  blockBehavior to visitElement calls.

* Token property access: startOffset -> offset, startLine -> line,
  startCol -> col
* Update test assertions for new property names
* Add blockBehavior: null to element creation

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>

- Replace conditionalType with blockBehavior objects
  containing type and expression fields. Update token property
  access from startOffset to offset in parse-block.ts.

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>

- Replace startOffset/endOffset with offset and
  offset + raw.length in flattenNodes comment handling.

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>

- Replace conditionalType reference with
  blockBehavior in TODO comment.

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>

- Adapt to renamed MLASTToken properties.

* Use getEndPosition() for ghost element position calculation
* Update test assertions: startCol -> col, startOffset -> offset,
  startLine -> line
* Remove endOffset/endLine/endCol assertions from tests

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>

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
