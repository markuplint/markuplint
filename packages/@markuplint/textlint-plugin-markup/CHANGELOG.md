# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

# [5.12.0](https://github.com/markuplint/markuplint/compare/v5.11.0...v5.12.0) (2027-01-01)

### Bug Fixes

* decide an allowed-in-body link by what is written ([4d7d2ae](https://github.com/markuplint/markuplint/commit/4d7d2ae19a6ba31232ac3e8b3d1601465e5cd2c2))
* **textlint-plugin-markup:** ask for unknown text with the element that refers to it ([1664f69](https://github.com/markuplint/markuplint/commit/1664f6936cfd6f3534acaeb0b499d75a38083458))
* **textlint-plugin-markup:** do not read a Svelte value that has an expression in it ([b818280](https://github.com/markuplint/markuplint/commit/b8182803f2b78fa5e572aaa227372f339772513e))
* **textlint-plugin-markup:** do not read braces or join branches in a name ([d3892cd](https://github.com/markuplint/markuplint/commit/d3892cd92258f8b8e2fc7da64f0000f7c21a3aba))
* **textlint-plugin-markup:** give a `q` in Norwegian and Haitian Creole its marks ([02bece4](https://github.com/markuplint/markuplint/commit/02bece49f1f125512dc249688269cb3a6afba0c0))
* **textlint-plugin-markup:** leave the text of a component where it is written ([279c16c](https://github.com/markuplint/markuplint/commit/279c16c41404673be4276c6fb1d23732f5ed0e5b))
* **textlint-plugin-markup:** let textlint load the plugin on Windows ([38cc6d5](https://github.com/markuplint/markuplint/commit/38cc6d5df56b29b1f53a191ec5f5241f91091551))
* **textlint-plugin-markup:** read a paragraph by the order of the source ([e5f489a](https://github.com/markuplint/markuplint/commit/e5f489aa1a7e92f61ce4317a92fd0da0b2adcec2))
* **textlint-plugin-markup:** read a text after a table that a branch cuts as one in its place ([14e3bd5](https://github.com/markuplint/markuplint/commit/14e3bd56c2ed37fe053afcf467b7d3c5bab20bec))
* **textlint-plugin-markup:** read the text of a portal apart ([a3e8e66](https://github.com/markuplint/markuplint/commit/a3e8e66a20e8a8763d6126e089c35903182798b0))
* **textlint-plugin-markup:** read the title of an svg that has code in braces ([d4356b6](https://github.com/markuplint/markuplint/commit/d4356b6c22b420e440d52c22066639b7585b8577))
* **textlint-plugin-markup:** read what is written for an element that is not shown ([03421e4](https://github.com/markuplint/markuplint/commit/03421e4e96eb236b3d15d6e9177dc7939bdda25b))
* **textlint-plugin-markup:** refuse a fix by a textlint whose version is not known ([85a3759](https://github.com/markuplint/markuplint/commit/85a37598ab73867273df7c62364a679c57d5ffc3))

### Features

* **textlint-plugin-markup:** check .vue, .svelte and .astro ([a3e906f](https://github.com/markuplint/markuplint/commit/a3e906f34cd9887e2c29891b9e207fd2ec9d3305))
* **textlint-plugin-markup:** check the text of HTML and JSX with the rules of textlint ([a695c90](https://github.com/markuplint/markuplint/commit/a695c90e926847297b5fc6d0f219dddd3b6abed5)), closes [textlint/textlint#2269](https://github.com/textlint/textlint/issues/2269) [#5382](https://github.com/markuplint/markuplint/issues/5382)
* **textlint-plugin-markup:** give the rules the nodes and the comments that Markdown has ([71bff6e](https://github.com/markuplint/markuplint/commit/71bff6ef7ea93c69a3284cdde5447c3958c1abc5)), closes [#5382](https://github.com/markuplint/markuplint/issues/5382)
* **textlint-plugin-markup:** make the plugin ready for npm as an experimental package ([325ee4e](https://github.com/markuplint/markuplint/commit/325ee4e2d1d9edfd952ef92921d7c8909f247f96)), closes [#5382](https://github.com/markuplint/markuplint/issues/5382)
* **textlint-plugin-markup:** need the parsers of the release that it comes out with ([140c1d0](https://github.com/markuplint/markuplint/commit/140c1d015aed4b61482219b07163a1256c094dc5))
* **textlint-plugin-markup:** read a text as a reader sees it ([edfb1bc](https://github.com/markuplint/markuplint/commit/edfb1bccaea43c3aeb60814efc8459c6393def3d))
* **textlint-plugin-markup:** read accessible names and descriptions ([16b2221](https://github.com/markuplint/markuplint/commit/16b2221c14bdd4e332190f75d499dbfca01352cb))
* **textlint-plugin-markup:** read the label of an option and of an optgroup ([fe1aae9](https://github.com/markuplint/markuplint/commit/fe1aae969b5d5d98bb36810149c94b475a1c7e8a))

### Performance Improvements

* **textlint-plugin-markup:** read notes and nested quotations in a time in proportion to them ([95d69d8](https://github.com/markuplint/markuplint/commit/95d69d8ffb0453690ec88ca44a6221505a33f316))
