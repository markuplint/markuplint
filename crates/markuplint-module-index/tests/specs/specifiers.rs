use crate::{check_specifiers, module};
use markuplint_module_index::Language::{JavaScript, Tsx, TypeScript};

/// What a program follows from a file in any language.
#[test]
fn of_every_language() {
    for language in [JavaScript, Tsx, TypeScript] {
        check_specifiers(
            language,
            &[
                ("an import", "import a from './a';", &["./a"]),
                ("an import of a type", "import type { A } from './a';", &["./a"]),
                ("an import for its effects", "import './a';", &["./a"]),
                ("a deferred import", "import defer * as a from './a';", &["./a"]),
                (
                    "an import of the source of a module",
                    "import source a from './a';",
                    &[],
                ),
                ("an empty specifier", "import ''; import('');", &[]),
                ("`import` that requires", "import a = require('./a');", &["./a"]),
                ("an exported one", "export import a = require('./a');", &["./a"]),
                ("`import` of a name", "import a = b.c;", &[]),
                (
                    "exports of other modules",
                    "export { a } from './a'; export * from './b'; export * as c from './c'; export type { D } from './d';",
                    &["./a", "./b", "./c", "./d"],
                ),
                (
                    "dynamic imports",
                    "import('./a'); import(`./b`); import('./c', {});",
                    &["./a", "./b", "./c"],
                ),
                ("a deferred dynamic import", "import.defer('./a');", &["./a"]),
                (
                    "dynamic imports that no text tells the module of",
                    "import(a); import(`./${a}`); import(('./b')); import.source('./c');",
                    &[],
                ),
                (
                    "types",
                    "type A = import('./a').A; let b: typeof import('./b');",
                    &["./a", "./b"],
                ),
                (
                    "the order of the source, and a module as often as it is named",
                    "const a = () => import('./a'); import b from './b'; import c from './a';",
                    &["./a", "./b", "./a"],
                ),
                (
                    "a string and a comment",
                    "const a = \"import './a'\"; // import './b'",
                    &[],
                ),
            ],
        );
    }
}

#[test]
fn of_the_declaration_of_a_module() {
    check_specifiers(
        TypeScript,
        &[
            (
                "of another module",
                "declare module 'a' { import b from 'b'; import c from './c'; import d from '..'; }",
                &["b"],
            ),
            (
                "in a module",
                "declare module 'a' { import b from 'b'; } export {};",
                &[],
            ),
            (
                "in a file that is no module for its global name",
                "declare module 'a' { import b from 'b'; } export as namespace C;",
                &["b"],
            ),
        ],
    );
}

#[test]
fn of_require() {
    let cases = "require('./a'); require(`./b`); function f(require) { require('./c'); }
require('./d', 1); (require)('./e'); a.require('./f'); require?.('./g'); new require('./h'); require.resolve('./i'); require(j);";
    check_specifiers(JavaScript, &[("in JavaScript", cases, &["./a", "./b", "./c"])]);
    check_specifiers(Tsx, &[("in TypeScript", cases, &[])]);
}

#[test]
fn of_jsdoc() {
    check_specifiers(
        JavaScript,
        &[
            ("a type", "/** @type {import('./a').A} */\nconst a = 1;", &["./a"]),
            (
                "a type without braces",
                "/** @type import('./a').A */\nconst a = 1;",
                &["./a"],
            ),
            (
                "several tags",
                "/**\n * @param {import('./a').A} a\n * @param b {typeof import('./b')} text\n * @returns {Promise<import(\"./c\").C>}\n */\nfunction f(a, b) {}",
                &["./a", "./b", "./c"],
            ),
            (
                "a definition",
                "/**\n * @typedef Options\n * @property {import('./a').A} a\n * @prop {{ b: import('./b').B }} b\n */\n\nf();",
                &["./a", "./b"],
            ),
            (
                "a property of no definition",
                "/** @property {import('./a').A} a */\nf();",
                &[],
            ),
            (
                "the import of a type",
                "/** @import { A,\n * B } from './a' */\nf();",
                &["./a"],
            ),
            (
                "a class with a type of its own",
                "/** @extends {A<import('./a').B>} */\nclass C {}",
                &["./a"],
            ),
            (
                "a tag without a type",
                "/** @see {import('./a')} @default import('./b') */\nf();",
                &[],
            ),
            (
                "prose",
                "/** See import('./a'), or mail@type.example {import('./b')} */\nf();",
                &[],
            ),
            ("code", "/** `@type {import('./a')}` */\nf();", &[]),
            ("a string in a type", "/** @type {'import(\"./a\")'} */\nf();", &[]),
            (
                "a comment that is not of JSDoc",
                "/* @type {import('./a')} */\n// @type {import('./b')}\nf();",
                &[],
            ),
            (
                "the comment of a parameter",
                "function f(/** @type {import('./a').A} */ a) {}",
                &["./a"],
            ),
            ("a cast", "const a = /** @type {import('./a').A} */ (b);", &["./a"]),
            (
                "a comment behind a statement",
                "f(); /** @type {import('./a').A} */",
                &[],
            ),
            (
                "the end of the file",
                "f();\n/** @typedef {import('./a').A} A */",
                &["./a"],
            ),
            ("braces that do not end", "/** @type {import('./a') */\nf();", &[]),
        ],
    );
    check_specifiers(
        Tsx,
        &[("in TypeScript", "/** @type {import('./a').A} */\nconst a = 1;", &[])],
    );
}

#[test]
fn of_a_broken_source() {
    let broken = module("let t: typeof import('./a');\nconst = ;", TypeScript);
    assert!(broken.is_broken);
}
