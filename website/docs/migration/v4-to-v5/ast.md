---
sidebar_position: 8
title: 'AST'
---

# AST

These changes affect parser plugins and custom rules that use **AST** tokens. The DOM layer (`MLElement`, `MLToken` getters `startOffset` / `endOffset`, etc.) is unchanged.

| Change                    | v4                                                      | v5                                                                                                                                                                                                      |
| ------------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Start position            | `startOffset`, `startLine`, `startCol`                  | `offset`, `line`, `col`                                                                                                                                                                                 |
| End position              | `endOffset`, `endLine`, `endCol`                        | Derive from `offset` + `raw`, or `@markuplint/parser-utils/location` (`getEndLine`, `getEndCol`, `getEndPosition`)                                                                                      |
| Self-closing              | `selfClosingSolidus`                                    | `tagCloseChar` starts with `/`                                                                                                                                                                          |
| Conditionals              | `conditionalType`                                       | `blockBehavior?.type` (`MLASTBlockBehavior`)                                                                                                                                                            |
| Parser type               | `MLMarkupLanguageParser` / `Parse`                      | `MLParser`                                                                                                                                                                                              |
| `getNamespace`            | `@markuplint/html-parser` `(tagName, parentNamespace?)` | `@markuplint/parser-utils` `(currentNodeName, parentNode)`                                                                                                                                              |
| Parent/pair reference     | `parentNode` / `pairNode` (object reference)            | `parentNodeUuid` / `pairNodeUuid` (string). Look them up in `MLASTDocument.nodeList`                                                                                                                    |
| Unquoted value terminator | `/` also terminates the value                           | Only whitespace and `>` terminate the value. `/` stays part of it ([HTML LS: attribute value (unquoted) state](<https://html.spec.whatwg.org/multipage/parsing.html#attribute-value-(unquoted)-state>)) |

`endOfUnquotedValueChars` (an option of `attrTokenizer()` / `visitAttr()` in parser-utils) no longer includes `/` by default. The bundled parsers that use the default (`html-parser`, `vue-parser`, `ejs-parser`, `astro-parser`, `mdx-parser`, `jsx-parser` and `svelte-parser`) now keep `/` as part of an unquoted attribute value. For example, the value in `<img src=path/to/file.png>` is no longer cut off at the first `/`. In `svelte-parser`, `/>` ends the value, as in the compiler of Svelte: the value in `<img src=a/>` is `a`. `pug-parser` passes its own `endOfUnquotedValueChars: []` and is unaffected. If your custom parser or rule calls `attrTokenizer()` / `visitAttr()` and relies on `/` to end the value, pass `endOfUnquotedValueChars` explicitly.
