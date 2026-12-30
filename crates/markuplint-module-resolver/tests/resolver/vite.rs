//! The aliases of a Vite config: how they are written, and what they do. The expected files are those that Vite itself finds.

use std::fmt::Write;

use markuplint_module_resolver::Resolver;

use crate::memory::{Files, some};

const IMPORTER: &str = "/t/src/pages/Page.vue";

const OTHERS: [(&str, &str); 9] = [
    (IMPORTER, ""),
    ("/t/src/Btn.vue", ""),
    ("/t/src/lib/index.ts", ""),
    ("/t/src/pages/Btn.vue", ""),
    ("/t/Btn.vue", ""),
    ("/src/Btn.vue", ""),
    ("/out/Btn.vue", ""),
    ("/t/node_modules/ui/package.json", r#"{ "types": "a.d.ts" }"#),
    ("/t/node_modules/ui/a.d.ts", ""),
];

/// A config with `@` for `/t/src`.
const ALIAS: &str = "export default { resolve: { alias: { '@': '/t/src' } } }";

/// The project with a config.
fn project(name: &str, config: &str) -> Files {
    let files = Files::new(&OTHERS);
    files.add(&[(&format!("/t/{name}"), config)]);
    files
}

/// The file of a specifier with a config.
fn found(config: &str, specifier: &str) -> Option<String> {
    project("vite.config.ts", config).resolve(IMPORTER, specifier)
}

/// The file of `@/Btn.vue` with an alias of `@`, after what is before the config.
fn at(before: &str, replacement: &str) -> Option<String> {
    let config = format!("{before}\nexport default {{ resolve: {{ alias: {{ '@': {replacement} }} }} }};");
    found(&config, "@/Btn.vue")
}

/// The file of a specifier with a list of aliases, or an object of them.
fn with(alias: &str, specifier: &str) -> Option<String> {
    found(
        &format!("export default {{ resolve: {{ alias: {alias} }} }}"),
        specifier,
    )
}

#[test]
fn a_replacement_is_read_in_the_forms_that_it_is_written_in() {
    for (before, replacement) in [
        ("import path from 'node:path';", "path.resolve(__dirname, './src')"),
        ("import path from 'path';", "path.resolve(__dirname, 'src')"),
        (
            "import * as path from 'path';",
            "path.join(__dirname, 'pages', '..', 'src')",
        ),
        (
            "import { resolve } from 'path';",
            "resolve(import.meta.dirname, 'src/')",
        ),
        ("import { resolve as r } from 'path';", "r('src')"),
        ("import { default as p } from 'path';", "p.posix.resolve('src')"),
        ("const path = require('path');", "path.resolve(process.cwd(), 'src')"),
        (
            "const { resolve } = require('path');",
            "resolve(__dirname, 'x', '/t/src')",
        ),
        ("const { resolve: r } = require('path');", "r(__dirname, 'src')"),
        ("import path from 'path';\nconst { resolve } = path;", "resolve('src')"),
        ("import process from 'node:process';", "`${process.cwd()}/src`"),
        ("import { cwd } from 'process';", "cwd() + '/src'"),
        ("import path from 'path';", "path.dirname(path.resolve('src/a.ts'))"),
        ("import path from 'path';", "path.dirname(__filename) + '/src'"),
        ("", "`${import.meta.dirname}/src`"),
        ("", "'/t/src'"),
        ("", "'/src'"),
        ("", "'/src/'"),
        (
            "import { fileURLToPath, URL } from 'node:url';",
            "fileURLToPath(new URL('./src', import.meta.url))",
        ),
        (
            "import { fileURLToPath } from 'url';",
            "fileURLToPath(new URL('src/', import.meta.url))",
        ),
        ("", "new URL('./src', import.meta.url).pathname"),
        (
            "import path from 'path';\nimport { fileURLToPath } from 'url';\n\
             const __filename = fileURLToPath(import.meta.url);\nconst __dirname = path.dirname(__filename);",
            "path.resolve(__dirname, 'src')",
        ),
        (
            "import path from 'path';\nimport url from 'url';\n\
             const __dirname = url.fileURLToPath(new URL('.', import.meta.url));",
            "path.resolve(__dirname, 'src')",
        ),
        (
            "import { normalizePath } from 'vite';",
            "normalizePath(__dirname + '/src')",
        ),
        ("const root = process.cwd();", "(root + '/src') as string"),
        ("const paths = { src: '/t/src' } as const;", "paths.src"),
        ("const paths = { src: '/t/src' };\nconst { src } = paths;", "src"),
        ("const paths = { 'src': '/t/src' };", "paths['src']!"),
        (
            "import path from 'path';\nconst r = (p: string) => path.resolve(__dirname, p);",
            "r('src')",
        ),
        (
            "import path from 'path';\nfunction r(p) { const at = path.join('.', p); return path.resolve(at); }",
            "r('src')",
        ),
        (
            "import { resolve } from 'path';\nconst r = function (dir) { return resolve(process.cwd(), '.', dir) };",
            "r('src') + '/'",
        ),
        ("const r = (p = '/t/src') => p;", "r()"),
        ("", "isProduction ? '/t/src' : '/t/src'"),
        ("", "'' || '/t/src'"),
        ("const isDev = true;", "isDev ? '/t/src' : '/out'"),
        ("const isDev = !true;", "isDev ? '/out' : '/t/src'"),
        ("const mode = 'dev';", "mode === 'dev' ? '/t/src' : '/out'"),
        ("const mode = 'dev';", "mode !== 'dev' ? '/out' : '/t/src'"),
        ("import path from 'path';", "path.sep + 't' + path.sep + 'src'"),
        ("import path from 'node:path/posix';", "path.resolve('src')"),
        ("import { resolve } from 'pathe';", "resolve('src')"),
        ("const paths = Object.freeze({ src: '/t/src' });", "paths?.src"),
        (
            "import { fileURLToPath } from 'url';\nconst root = new URL('.', import.meta.url);",
            "fileURLToPath(new URL('./src', root))",
        ),
        (
            "const pick = (it) => { if (it) { return '/t/src' } else { throw it } };",
            "pick('y')",
        ),
    ] {
        assert_eq!(
            at(before, replacement),
            some("/t/src/Btn.vue"),
            "{before}\n{replacement}"
        );
    }
}

#[test]
fn an_object_that_is_only_read_is_known() {
    for before in [
        "console.log(paths); Object.keys(paths).forEach((it) => it);",
        "const name = paths.src.replace('/t', '').split('/');",
        "paths.other = '/out'; paths.list.push('/out'); delete paths.last;",
        "const { other } = paths; other.x = 1;",
        "const other = paths.other; other.x = 1;",
        "const all = { paths, plugins: [] }; all.plugins.push(1); all.x = {};",
        "const first = (it) => it.src; first(paths);",
        "for (const it in paths) { it }",
        "if (paths.src) { paths.src; }",
    ] {
        let before = format!("const paths = {{ src: '/t/src', list: [], last: '', other: {{}} }};\n{before}");
        assert_eq!(at(&before, "paths.src"), some("/t/src/Btn.vue"), "{before}");
    }
    for config in [
        "const c = { plugins: [], resolve: { alias: { '@': '/t/src' } } }; c.plugins.push(1); export default c",
        "export default ({ mode }) => {\nconst c = { resolve: { alias: { '@': '/t/src' } } };\n\
         if (mode === 'x') { c.build = {} }\nconsole.log(c);\nreturn c }",
    ] {
        assert_eq!(found(config, "@/Btn.vue"), some("/t/src/Btn.vue"), "{config}");
    }
}

#[test]
fn an_object_that_is_written_to_by_another_name_is_not_known() {
    for before in [
        "delete paths.src;",
        "paths[other] = '/out';",
        "const { inner } = { inner: paths }; inner.src = '/out';",
        "const all = { inner: paths }; all.inner.src = '/out';",
        "const all = { inner: paths }; const { inner } = all; inner.src = '/out';",
        "const all = [paths]; all[0].src = '/out';",
        "const same = paths || {}; same.src = '/out';",
        "const same = other ? paths : {}; same.src = '/out';",
        "const get = () => paths; get().src = '/out';",
        "function get() { return paths } const same = get(); same.src = '/out';",
        "const same = Object.freeze(paths); change(same);",
        "Object.values({ paths })[0].src = '/out';",
        "for (const it of Object.values({ paths })) { it.src = '/out' }",
        "[paths].find((it) => it.src).src = '/out';",
        "const own = { get: () => paths }; own.get().src = '/out';",
        "const get = () => paths; const same = get; same().src = '/out';",
        "const write = (it) => { it.src = '/out' }; write(paths);",
        "for (const it of [paths]) { it.src = '/out' }",
        "Object.assign(paths, { src: '/out' });",
        "[paths.src] = ['/out'];",
        "paths.src += '/x';",
        "change({ paths });",
    ] {
        let before = format!("const paths = {{ src: '/t/src' }};\n{before}");
        assert_eq!(at(&before, "paths.src"), None, "{before}");
    }
    for config in [
        "const config = { resolve: { alias: { '@': '/t/src' } } };\nconst { resolve } = config;\n\
         resolve.alias['@'] = '/out';\nexport default config",
        "const own = { alias: { '@': '/t/src' } };\nconst { alias } = own;\nalias['@'] = '/out';\n\
         export default { resolve: own }",
        "import { defineConfig } from 'vite';\nconst config = { resolve: { alias: { '@': '/t/src' } } };\n\
         const same = defineConfig(config);\nsame.resolve.alias['@'] = '/out';\nexport default config",
    ] {
        assert_eq!(found(config, "@/Btn.vue"), None, "{config}");
    }
    // The first alias wins, so that one that is put before the others counts
    for write in [
        "alias.unshift({ find: '@', replacement: '/out' });",
        "alias.find((it) => it.find === '@').replacement = '/out';",
        "alias.at(0).replacement = '/out';",
        "alias.filter((it) => it.find)[0].replacement = '/out';",
        "alias.slice().reverse()[0].replacement = '/out';",
        "const first = alias.at(0); first.replacement = '/out';",
        "alias.map((it) => { it.replacement = '/out'; return it });",
        "alias.some((it) => { it.replacement = '/out' });",
        "Object.values(alias).at(0).replacement = '/out';",
    ] {
        let config = format!(
            "const alias = [{{ find: '@', replacement: '/t/src' }}];\n{write}\n\
             export default {{ resolve: {{ alias }} }}"
        );
        assert_eq!(found(&config, "@/Btn.vue"), None, "{write}");
    }
    let config = "const alias = [{ find: '@', replacement: '/t/src' }];\nconst names = alias.map((it) => it.find);\n\
        const first = alias.find((it) => it.find === '@').replacement.split('/');\nexport default { resolve: { alias } }";
    assert_eq!(found(config, "@/Btn.vue"), some("/t/src/Btn.vue"));
}

#[test]
fn undefined_and_null_and_false_are_told_apart() {
    // The first of them is what a parameter has its own value for, and `??` passes over the first two
    const PICK: &str = "const pick = (is = true) => is ? '/t/src' : '/out';\nconst r = (a) => a ?? '/t/src';";
    for value in [
        "pick()",
        "pick(undefined)",
        "r()",
        "r(null)",
        "r(undefined)",
        "pick(false) && '/t/src'",
    ] {
        assert_eq!(at(PICK, value), some("/t/src/Btn.vue"), "{value}");
    }
    for value in ["pick(false)", "pick(null)", "pick(!true)"] {
        assert_eq!(at(PICK, value), some("/out/Btn.vue"), "{value}");
    }
    for value in ["r(false)", "pick(x ? 'a' : undefined)"] {
        assert_eq!(at(PICK, value), None, "{value}");
    }
}

#[test]
fn what_only_a_run_of_the_config_tells_is_not_known() {
    for (before, replacement) in [
        ("", "settings.src"),
        ("", "settings.src || '/t/src'"),
        ("import { src } from './paths';", "src"),
        ("import { resolve } from './paths';", "resolve(__dirname, 'src')"),
        ("let src = '/t/src';\nsrc = '/out';", "src"),
        ("const paths = { src: '/t/src' };\npaths.src = '/out';", "paths.src"),
        (
            "const paths = { a: { src: '/t/src' } };\npaths.a.src = '/out';",
            "paths.a.src",
        ),
        (
            "const paths = { src: '/t/src' };\nObject.assign(paths, other);",
            "paths.src",
        ),
        (
            "const paths = { src: '/t/src' };\nconst same = paths;\nsame.src = '/out';",
            "paths.src",
        ),
        (
            "const paths = { src: '/t/src' };\nchange(paths);\nfunction change(it) { it.src = '/out' }",
            "paths.src",
        ),
        ("const paths = { src: '/t/src', ...others };", "paths.src"),
        ("const paths = { get src() { return '/t/src' } };", "paths.src"),
        ("const r = (p) => p;", "r()"),
        ("const r = ({ p }) => p;", "r({ p: '/t/src' })"),
        ("const r = (p) => { p = '/out'; return p };", "r('/t/src')"),
        ("const r = (p) => { if (p) { return '/out' } return p };", "r('/t/src')"),
        ("const r = async () => '/t/src';", "r()"),
        (
            "const pick = (it) => { if (it === 'x') { return '/out' } };",
            "pick('y') || '/t/src'",
        ),
        ("function* r() { return '/t/src' }", "r()"),
        ("const r = (p) => r(p);", "r('/t/src')"),
        ("const src = src;", "src"),
        ("", "isProduction ? '/t/src' : '/out'"),
        ("", "require.resolve('./src')"),
        ("", "new URL('./src%2F', import.meta.url).pathname"),
        ("", "src"),
        ("", "1"),
    ] {
        assert_eq!(at(before, replacement), None, "{before}\n{replacement}");
    }
}

#[test]
fn the_config_is_found_in_the_forms_that_it_is_exported_in() {
    const ALIAS: &str = "resolve: { alias: { '@': '/t/src' } }";
    for config in [
        format!("export default {{ {ALIAS} }}"),
        format!("export default {{ {ALIAS} }} satisfies UserConfig"),
        format!("import {{ defineConfig }} from 'vite';\nexport default defineConfig({{ {ALIAS} }})"),
        format!("import {{ defineConfig }} from 'vitest/config';\nexport default defineConfig({{ {ALIAS} }})"),
        format!("import * as vite from 'vite';\nexport default vite.defineConfig({{ {ALIAS} }})"),
        format!("import {{ defineConfig as d }} from 'vite';\nexport default d(() => ({{ {ALIAS} }}))"),
        format!("const config: UserConfig = {{ {ALIAS} }};\nexport default config"),
        "const resolve = { alias: { '@': '/t/src' } };\nexport default { resolve }".to_owned(),
        "const alias = { '@': '/t/src' };\nexport default { resolve: { alias } }".to_owned(),
        format!(
            "import {{ defineConfig, loadEnv }} from 'vite';\nexport default defineConfig(async ({{ mode }}) => {{\n\
             const env = loadEnv(mode, process.cwd());\nif (env.A) {{ console.log(1) }}\nreturn {{ {ALIAS} }} }})"
        ),
        format!("export default function () {{ return {{ {ALIAS} }} }}"),
        format!(
            "export default ({{ command }}) => {{\nif (command === 'serve') {{ return {{ {ALIAS} }} }}\n\
             else {{ return {{ {ALIAS}, base: '/' }} }}\n}}"
        ),
        format!("export default ({{ command }}) => command === 'serve' ? {{ {ALIAS} }} : {{ base: '/' }}"),
        format!("module.exports = {{ {ALIAS} }}"),
        format!("exports.default = {{ {ALIAS} }}"),
        format!("const config = {{ {ALIAS} }};\nexport {{ config as default }}"),
        format!("export = {{ {ALIAS} }}"),
        format!("const {{ defineConfig }} = require('vite');\nmodule.exports = defineConfig({{ {ALIAS} }})"),
        format!(
            "import {{ mergeConfig }} from 'vite';\nimport base from './base';\n\
             export default mergeConfig(base, {{ {ALIAS} }})"
        ),
        format!(
            "import {{ mergeConfig }} from 'vite';\nconst base = {{ {ALIAS} }};\n\
             export default mergeConfig(base, {{ base: '/' }})"
        ),
        format!("import shared from './shared';\nexport default {{ ...shared, {ALIAS} }}"),
    ] {
        assert_eq!(found(&config, "@/Btn.vue"), some("/t/src/Btn.vue"), "{config}");
    }
    for config in [
        format!("export default {{ {ALIAS}, ...shared }}"),
        format!("export default {{ {ALIAS}, resolve: {{}} }}"),
        format!("export default createConfig({{ {ALIAS} }})"),
        format!(
            "import {{ mergeConfig }} from 'vite';\nimport own from './own';\n\
             export default mergeConfig({{ {ALIAS} }}, own)"
        ),
        format!(
            "export default (it) => {{ if (it.a) return {{ {ALIAS} }};\n\
             return {{ resolve: {{ alias: {{ '@': '/out' }} }} }} }}"
        ),
        format!("const config = {{ {ALIAS} }};\nconfig.resolve.alias['@'] = '/out';\nexport default config"),
        format!("export const config = {{ {ALIAS} }}"),
        format!("module.exports = {{ {ALIAS} }};\nmodule.exports.resolve.alias['@'] = '/out'"),
        "export { default } from './own'".to_owned(),
        "export default { test: { alias: { '@': '/t/src' } } }".to_owned(),
        format!("export default {{ {ALIAS}"),
    ] {
        assert_eq!(found(&config, "@/Btn.vue"), None, "{config}");
    }
}

#[test]
fn the_first_alias_that_has_the_specifier_is_the_one() {
    let object = "{ '@/x': '/out', '@': '/t/src' }";
    assert_eq!(with(object, "@/x/Btn.vue"), some("/out/Btn.vue"));
    assert_eq!(with(object, "@/Btn.vue"), some("/t/src/Btn.vue"));
    assert_eq!(with("{ '@': '/t/src', '@/x': '/out' }", "@/x/Btn.vue"), None);
    let list = "[{ find: '@', replacement: '/out' }, { find: '@', replacement: '/t/src' }]";
    assert_eq!(with(list, "@/Btn.vue"), some("/out/Btn.vue"));
    // The keys that are numbers are before the others
    let object = "{ b: '/out', 2: '/src/pages', '1': '/t/src' }";
    assert_eq!(with(object, "1/Btn.vue"), some("/t/src/Btn.vue"));
    // Of a key that is there twice, the last value counts
    let object = "{ '@': '/out', '@': '/t/src' }";
    assert_eq!(with(object, "@/Btn.vue"), some("/t/src/Btn.vue"));
}

#[test]
fn a_text_has_the_specifier_as_a_whole_or_up_to_a_slash() {
    assert_eq!(with("{ 'my-btn': '/t/src/Btn.vue' }", "my-btn"), some("/t/src/Btn.vue"));
    assert_eq!(with("{ my: '/t/src' }", "my-btn"), None);
    assert_eq!(with("{ my: '/t/src' }", "my/lib"), some("/t/src/lib/index.ts"));
    assert_eq!(with("{ my: '/t/src' }", "not/my/lib"), None);
    // A slash at the end of both is not part of them
    assert_eq!(with("{ '@/': '/t/src/' }", "@/Btn.vue"), some("/t/src/Btn.vue"));
    assert_eq!(with("{ '@/': '/t/src' }", "@/Btn.vue"), None);
    assert_eq!(with("{ '@/': settings.src }", "@/Btn.vue"), None);
    // `$` means nothing in the replacement of a text
    let files = project(
        "vite.config.ts",
        "export default { resolve: { alias: { '@': '/t/$&' } } }",
    );
    files.add(&[("/t/$&/a.ts", "")]);
    assert_eq!(files.resolve(IMPORTER, "@/a"), some("/t/$&/a.ts"));
}

#[test]
fn a_regular_expression_is_asked_for_what_it_makes() {
    // What the expressions of JavaScript make is in the tests of `packages/@markuplint/js-native`
    let list = r"[{ find: /^@\//, replacement: '/t/src/' }, { find: '@', replacement: '/out' }]";
    assert_eq!(with(list, "@/Btn.vue"), some("/t/src/Btn.vue"));
    let list = r"[{ find: /^~\//, replacement: '/t/src/' }, { find: '@', replacement: '/out' }]";
    assert_eq!(with(list, "@/Btn.vue"), some("/out/Btn.vue"));
    let list = r"[{ find: /^@\//, replacement: settings.src }, { find: '@', replacement: '/out' }]";
    assert_eq!(with(list, "@/Btn.vue"), None);
    for find in [r"new RegExp('^@/')", r"RegExp('^@/', '')"] {
        let list = format!("[{{ find: {find}, replacement: '/t/src/' }}]");
        assert_eq!(with(&list, "@/Btn.vue"), some("/t/src/Btn.vue"), "{find}");
    }
    // One with a state gives another answer the next time
    for find in ["/^@/g", "/^@/y"] {
        let list = format!("[{{ find: {find}, replacement: '/t/src' }}]");
        assert_eq!(with(&list, "@/Btn.vue"), None, "{find}");
    }
}

#[test]
fn a_replacement_is_looked_for_as_vite_does() {
    // In the root of the project first, and then in that of the file system
    assert_eq!(with("{ '@': '/src' }", "@/Btn.vue"), some("/t/src/Btn.vue"));
    assert_eq!(with("{ '@': '/out' }", "@/Btn.vue"), some("/out/Btn.vue"));
    let config = "export default { root: './src', resolve: { alias: { '@': '/pages' } } }";
    assert_eq!(found(config, "@/Btn.vue"), some("/t/src/pages/Btn.vue"));
    // From the importer, and not from the config
    assert_eq!(with("{ '@': '.' }", "@/Btn.vue"), some("/t/src/pages/Btn.vue"));
    assert_eq!(with("{ '@': '..' }", "@/Btn.vue"), some("/t/src/Btn.vue"));
    // From the config, when there is no file from the importer. Nothing is put at the end of the path then
    assert_eq!(with("{ '@': 'src' }", "@/Btn.vue"), some("/t/src/Btn.vue"));
    assert_eq!(with("{ '@': './src' }", "@/Btn.vue"), some("/t/src/Btn.vue"));
    assert_eq!(with("{ '@': 'src' }", "@/Btn"), None);
    // The root of the project is the same in each of the configs
    let config = "import { mergeConfig } from 'vite';\nconst base = { resolve: { alias: { '@': '/src' } } };\n\
        export default ({ mode }) => mode === 'test' ? mergeConfig(base, { base: '/' }) : base";
    assert_eq!(found(config, "@/Btn.vue"), some("/t/src/Btn.vue"));
    // ... or it is not known
    let config = "export default ({ mode }) => ({ root: mode, resolve: { alias: { '@': '/src' } } })";
    assert_eq!(found(config, "@/lib"), None);
    // A path without an alias
    assert_eq!(with("{}", "/src/Btn.vue"), some("/t/src/Btn.vue"));
    assert_eq!(with("{}", "/out/Btn.vue"), some("/out/Btn.vue"));
    assert_eq!(with("{ ...others }", "/src/Btn.vue"), some("/t/src/Btn.vue"));
    // A package
    assert_eq!(with("{ '@': 'ui' }", "@"), some("/t/node_modules/ui/a.d.ts"));
}

#[test]
fn what_is_not_known_hides_only_what_it_can_have() {
    // The value of one, and not of the others
    let object = "{ '@': settings.src, '~': '/t/src' }";
    assert_eq!(with(object, "@/Btn.vue"), None);
    assert_eq!(with(object, "~/Btn.vue"), some("/t/src/Btn.vue"));
    // Those of a list from elsewhere can have what is after it
    for (list, expected) in [
        (
            "[{ find: '@', replacement: '/t/src' }, ...others]",
            some("/t/src/Btn.vue"),
        ),
        ("[...others, { find: '@', replacement: '/t/src' }]", None),
        ("[other(), { find: '@', replacement: '/t/src' }]", None),
        (
            "[{ find: other, replacement: '/out' }, { find: '@', replacement: '/t/src' }]",
            None,
        ),
        // What resolves by itself
        ("[{ find: '@', replacement: '/t/src', customResolver: other }]", None),
        (
            "[{ find: '@', replacement: '/t/src', customResolver: undefined }]",
            some("/t/src/Btn.vue"),
        ),
    ] {
        assert_eq!(with(list, "@/Btn.vue"), expected, "{list}");
    }
    // Those of an object can have another value for what is before it
    assert_eq!(
        with("{ ...others, '@': '/t/src' }", "@/Btn.vue"),
        some("/t/src/Btn.vue")
    );
    assert_eq!(with("{ '@': '/t/src', ...others }", "@/Btn.vue"), None);
    // ... or a shorter name that is before what is after it
    assert_eq!(with("{ ...others, '@/x': '/t/src' }", "@/x/Btn.vue"), None);
    assert_eq!(with("{ '@': '/t/src', [other]: '/out' }", "@/Btn.vue"), None);
    // The order in which they are written stays
    let object = "{ ...others, '@/x': '/out', '@': '/t/src' }";
    assert_eq!(with(object, "@/x/Btn.vue"), None);
    assert_eq!(with(object, "@/Btn.vue"), some("/t/src/Btn.vue"));
}

#[test]
fn an_alias_is_known_beside_what_is_there_only_sometimes() {
    for alias in [
        "{ '@': '/t/src', ...(x ? { vue: '/v' } : {}) }",
        "{ '@': '/t/src', ...(x && { vue: '/v' }) }",
        "[...(x ? [{ find: 'v', replacement: '/v' }] : []), { find: '@', replacement: '/t/src' }]",
    ] {
        assert_eq!(with(alias, "@/Btn.vue"), some("/t/src/Btn.vue"), "{alias}");
    }
    assert_eq!(with("{ '@': '/t/src', ...(x && { '@': '/out' }) }", "@/Btn.vue"), None);
    for more in ["(x ? { base: '/' } : {})", "(x && { base: '/' })"] {
        let config = format!("export default {{ resolve: {{ alias: {{ '@': '/t/src' }} }}, ...{more} }}");
        assert_eq!(found(&config, "@/Btn.vue"), some("/t/src/Btn.vue"), "{config}");
    }
}

#[test]
fn an_aliased_name_does_not_lead_to_the_package_of_that_name() {
    const PACKAGE: &str = "/t/node_modules/ui/a.d.ts";
    assert_eq!(with("{}", "ui"), some(PACKAGE));
    assert_eq!(with("{ ...others }", "ui"), some(PACKAGE));
    // Neither when it is not known what the alias leads to, nor when there is no file
    assert_eq!(with("{ ui: settings.ui }", "ui"), None);
    assert_eq!(with("{ ui: '/t/none' }", "ui"), None);
    assert_eq!(with("[...others, { find: 'ui', replacement: '/t/src' }]", "ui"), None);
    assert_eq!(with("{ ui: 'ui' }", "ui"), some(PACKAGE));

    // Nor to one of the workspace, which is linked there
    let linked = |alias: &str| {
        let files = project(
            "vite.config.ts",
            &format!("export default {{ resolve: {{ alias: {alias} }} }}"),
        );
        files.add(&[("/t/packages/own/index.ts", "")]);
        files.link("/t/node_modules/own", "/t/packages/own");
        files.resolve(IMPORTER, "own")
    };
    assert_eq!(linked("{}"), some("/t/packages/own/index.ts"));
    assert_eq!(linked("{ own: '/t/none' }"), None);
    assert_eq!(linked("{ own: settings.own }"), None);

    // Nor with a `paths` for every name, or a `baseUrl`, that has nothing of it. The start of a longer name is not it
    for options in [r#""paths": { "*": ["./types/*"] }"#, r#""baseUrl": "./packages""#] {
        for (alias, expected) in [
            ("{}", some("/t/packages/own-lib/index.ts")),
            ("{ own: settings.own }", None),
        ] {
            let files = project(
                "vite.config.ts",
                &format!("export default {{ resolve: {{ alias: {alias} }} }}"),
            );
            let config = format!(r#"{{ "compilerOptions": {{ {options} }} }}"#);
            files.add(&[("/t/tsconfig.json", &config), ("/t/packages/own-lib/index.ts", "")]);
            files.link("/t/node_modules/own", "/t/packages/own-lib");
            assert_eq!(files.resolve(IMPORTER, "own"), expected, "{options} {alias}");
        }
    }
    // ... and what they have of it is it
    for (options, file) in [
        (r#""paths": { "*": ["./types/*"] }"#, "/t/types/own.d.ts"),
        (r#""paths": { "*": ["./types/*"] }"#, "/t/types/own/index.ts"),
        (r#""baseUrl": "./packages""#, "/t/packages/own.vue"),
    ] {
        let files = project(
            "vite.config.ts",
            "export default { resolve: { alias: { own: settings.own } } }",
        );
        let config = format!(r#"{{ "compilerOptions": {{ {options} }} }}"#);
        files.add(&[("/t/tsconfig.json", &config), (file, "")]);
        assert_eq!(files.resolve(IMPORTER, "own"), some(file), "{options}");
    }

    // `paths` can say where it is all the same
    let files = project(
        "vite.config.ts",
        "export default { resolve: { alias: { ui: settings.ui } } }",
    );
    let paths = r#"{ "compilerOptions": { "paths": { "ui": ["./node_modules/ui"] } } }"#;
    files.add(&[("/t/tsconfig.json", paths)]);
    assert_eq!(files.resolve(IMPORTER, "ui"), some(PACKAGE));
    // The config of TypeScript is the nearer one, and has nothing of the name
    let files = project(
        "vite.config.ts",
        "export default { resolve: { alias: { ui: '/t/src/lib' } } }",
    );
    files.add(&[("/t/src/tsconfig.json", "{}")]);
    assert_eq!(files.resolve(IMPORTER, "ui"), some("/t/src/lib/index.ts"));
    // ... or has it by `baseUrl`
    let files = project(
        "vite.config.ts",
        "export default { resolve: { alias: { ui: '/t/src/lib', lib: '/out/Btn.vue', './Btn.vue': '/out/Btn.vue' } } }",
    );
    files.add(&[("/t/src/tsconfig.json", r#"{ "compilerOptions": { "baseUrl": "." } }"#)]);
    assert_eq!(files.resolve(IMPORTER, "ui"), some("/t/src/lib/index.ts"));
    assert_eq!(files.resolve(IMPORTER, "lib"), some("/t/src/lib/index.ts"));
    assert_eq!(files.resolve(IMPORTER, "./Btn.vue"), some("/out/Btn.vue"));
}

#[test]
fn an_alias_that_only_one_of_the_configs_has_is_followed_when_the_import_needs_it() {
    let some_have = |alias: &str, specifier: &str| {
        let config = format!(
            "export default ({{ mode }}) => {{\nif (mode === 'test') return {{}};\n\
             return {{ resolve: {{ alias: {alias} }} }} }}"
        );
        found(&config, specifier)
    };
    assert_eq!(some_have("{ '@': '/t/src' }", "@/Btn.vue"), some("/t/src/Btn.vue"));
    // It is another file without the alias
    assert_eq!(some_have("{ ui: '/t/src/lib' }", "ui"), None);
    assert_eq!(some_have("{ './Btn.vue': '/t/src/Btn.vue' }", "./Btn.vue"), None);
    // ... or the same one
    assert_eq!(
        some_have("{ './Btn.vue': '/t/src/pages/Btn.vue' }", "./Btn.vue"),
        some("/t/src/pages/Btn.vue")
    );
}

#[test]
fn a_function_can_make_the_entries_of_a_list() {
    let config = "import path from 'path';
        const entry = (find, to) => ({ find, replacement: path.resolve(__dirname, to) });
        export default { resolve: { alias: [entry('~', 'x'), entry('@', 'src')] } }";
    assert_eq!(found(config, "@/Btn.vue"), some("/t/src/Btn.vue"));
}

#[test]
fn merged_aliases_are_in_the_order_of_vite() {
    let merged = |a: &str, b: &str| {
        let config = format!(
            "import {{ mergeConfig }} from 'vite';\n\
             export default mergeConfig({{ resolve: {{ alias: {a} }} }}, {{ resolve: {{ alias: {b} }} }})"
        );
        found(&config, "@/x/Btn.vue")
    };
    // Two objects are one, with the keys of the first before those of the second
    assert_eq!(merged("{ '@/x': '/t/src' }", "{ '@': '/out' }"), some("/t/src/Btn.vue"));
    assert_eq!(
        merged("{ '@/x': '/out' }", "{ '@/x': '/t/src' }"),
        some("/t/src/Btn.vue")
    );
    // With a list, those of the second are first
    let list = "[{ find: '@/x', replacement: '/t/src' }]";
    assert_eq!(merged("{ '@/x': '/out' }", list), some("/t/src/Btn.vue"));
    assert_eq!(merged(list, "{ '@/x': '/out' }"), some("/out/Btn.vue"));
}

#[test]
fn of_the_names_of_a_config_the_first_is_the_one() {
    for name in ["js", "mjs", "ts", "mts", "cts"] {
        let files = project(&format!("vite.config.{name}"), ALIAS);
        assert_eq!(files.resolve(IMPORTER, "@/Btn.vue"), some("/t/src/Btn.vue"), "{name}");
    }
    let config = "module.exports = { resolve: { alias: { '@': '/t/src' } } }";
    let files = project("vite.config.cjs", config);
    assert_eq!(files.resolve(IMPORTER, "@/Btn.vue"), some("/t/src/Btn.vue"));

    assert_eq!(project("vitest.config.ts", ALIAS).resolve(IMPORTER, "@/Btn.vue"), None);
    let files = project("vite.config.ts", ALIAS);
    files.add(&[("/t/vite.config.js", "export default {}")]);
    assert_eq!(files.resolve(IMPORTER, "@/Btn.vue"), None);
}

#[test]
fn the_nearest_config_is_the_one() {
    let files = project("vite.config.ts", ALIAS);
    files.add(&[
        ("/t/packages/a/Page.vue", ""),
        ("/t/packages/b/Page.vue", ""),
        ("/t/packages/b/vite.config.ts", "export default {}"),
    ]);
    let resolve = |importer: &str| files.resolve(importer, "@/Btn.vue");
    assert_eq!(resolve("/t/packages/a/Page.vue"), some("/t/src/Btn.vue"));
    assert_eq!(resolve("/t/packages/b/Page.vue"), None);
}

#[test]
fn of_vite_and_typescript_the_nearer_config_is_first() {
    const PATHS: &str = r#"{ "compilerOptions": { "paths": { "@/*": ["./out/*"], "~/*": ["./out/*"] } } }"#;
    let of_both = |config: &str| {
        let files = project("vite.config.ts", ALIAS);
        files.add(&[
            ("/t/out/Btn.vue", ""),
            ("/t/out/only.ts", ""),
            ("/t/src/out/Btn.vue", ""),
        ]);
        files.add(&[(config, PATHS)]);
        files
    };
    let files = of_both("/t/tsconfig.json");
    assert_eq!(files.resolve(IMPORTER, "@/Btn.vue"), some("/t/src/Btn.vue"));
    // What one does not find, the other can
    assert_eq!(files.resolve(IMPORTER, "@/only"), some("/t/out/only.ts"));
    assert_eq!(files.resolve(IMPORTER, "~/Btn.vue"), some("/t/out/Btn.vue"));

    let files = of_both("/t/src/tsconfig.json");
    assert_eq!(files.resolve(IMPORTER, "@/Btn.vue"), some("/t/src/out/Btn.vue"));
    assert_eq!(files.resolve(IMPORTER, "@/lib"), some("/t/src/lib/index.ts"));
}

#[test]
fn the_config_is_told_wherever_it_can_change_the_answer() {
    let files = project("vite.config.ts", ALIAS);
    files.add(&[("/t/tsconfig.json", "{}")]);
    let configs = ["/t/tsconfig.json", "/t/vite.config.ts"];
    assert_eq!(files.configs(IMPORTER, "@/Btn.vue"), configs);
    assert_eq!(files.configs(IMPORTER, "./Btn.vue"), configs);
    let judged = files.resolver.is_package_specifier(&files, IMPORTER, "nothing");
    assert_eq!(judged.configs, configs);
    // One that cannot be read can be mended
    let files = project("vite.config.ts", "export default {");
    assert_eq!(files.configs(IMPORTER, "@/Btn.vue"), ["/t/vite.config.ts"]);
}

#[test]
fn an_aliased_name_is_a_package_only_when_it_stands_for_one() {
    let config = "export default { resolve: { alias: [
        { find: 'components', replacement: '/t/src/components' },
        { find: 'react', replacement: 'preact/compat' },
        { find: 'theme', replacement: settings.theme },
        { find: '@x', replacement: 'x' },
        { find: '~ui', replacement: 'other-ui' },
        ...others,
    ] } }";
    let files = project("vite.config.ts", config);
    assert!(!files.is_package(IMPORTER, "components/btn"));
    assert!(files.is_package(IMPORTER, "react"));
    assert!(!files.is_package(IMPORTER, "theme"));
    assert!(files.is_package(IMPORTER, "@x/y"));
    assert!(files.is_package(IMPORTER, "~ui"));
    // As without the config
    assert!(files.is_package(IMPORTER, "other"));
    assert!(!files.is_package(IMPORTER, "@/other"));
    // `paths` has the name as it is written
    let paths = r#"{ "compilerOptions": { "paths": { "react": ["./generated"] } } }"#;
    files.add(&[("/t/tsconfig.json", paths)]);
    let judged = Resolver::new().is_package_specifier(&files, IMPORTER, "react");
    assert!(!judged.is_package);
}

#[test]
fn a_module_in_a_package_has_no_config_of_the_project() {
    let files = project("vite.config.ts", ALIAS);
    let importer = "/t/node_modules/ui/src/Page.vue";
    files.add(&[(importer, "")]);
    assert_eq!(files.resolve(importer, "@/Btn.vue"), None);
    assert_eq!(files.configs(importer, "@/Btn.vue"), Vec::<String>::new());
    // Its own one, which a project in such a directory has too
    let own = "export default { resolve: { alias: { '@': '/src' } } }";
    files.add(&[
        ("/t/node_modules/ui/vite.config.ts", own),
        ("/t/node_modules/ui/src/Btn.vue", ""),
    ]);
    let resolver = Resolver::new();
    let resolution = resolver.resolve(&files, importer, "@/Btn.vue");
    assert_eq!(resolution.file, some("/t/node_modules/ui/src/Btn.vue"));
    assert_eq!(resolution.configs, Vec::<String>::new());
}

#[test]
fn paths_of_windows_are_read() {
    for replacement in [
        "path.resolve(__dirname, 'src')",
        r"path.resolve(__dirname, '.\\src')",
        "path.join(process.cwd(), 'src')",
        "fileURLToPath(new URL('./src', import.meta.url))",
        r"'C:\\t\\src'",
        r"__dirname + '\\src'",
        "__dirname + path.sep + 'src'",
        r"path.sep === '\\' ? '/src' : '/out'",
        r"path.sep === '/' ? '/out' : '/src'",
        "'/src'",
    ] {
        let config = format!(
            "import path from 'path';\nimport {{ fileURLToPath }} from 'url';\n\
             export default {{ resolve: {{ alias: {{ '@': {replacement} }} }} }}"
        );
        let files = Files::of_windows(&[
            ("C:/t/src/pages/Page.vue", ""),
            ("C:/t/src/Btn.vue", ""),
            ("C:/t/vite.config.ts", &config),
        ]);
        let found = Resolver::new().resolve(&files, r"C:\t\src\pages\Page.vue", "@/Btn.vue");
        assert_eq!(found.file, some("C:/t/src/Btn.vue"), "{replacement}");
    }
}

#[test]
fn a_config_that_never_ends_is_given_up() {
    // Each name has the one before it twice
    let mut config = "const a0 = '/t/src';\n".to_owned();
    for index in 1..200 {
        let before = index - 1;
        writeln!(config, "const a{index} = x ? a{before} : a{before};").unwrap();
    }
    assert_eq!(at(&config, "a199"), None);
    assert_eq!(at("const a = () => b();\nconst b = () => a();", "a()"), None);
    // Without an end of the stack
    for (config, expected) in [
        ("export default f;\nfunction f() { return f }", None),
        (
            "import { mergeConfig } from 'vite';\nconst f = () => mergeConfig(f, f);\nexport default f",
            None,
        ),
        // The first one of the list is known
        (
            "const list = (n) => n ? [{ find: '@', replacement: '/src' }, ...list(n - 1)] : [];\n\
             export default { resolve: { alias: list(2) } }",
            some("/t/src/Btn.vue"),
        ),
    ] {
        assert_eq!(found(config, "@/Btn.vue"), expected, "{config}");
    }
    let deep = format!("{}'/t/src'{}", "(".repeat(5000), ")".repeat(5000));
    assert_eq!(at("", &deep), some("/t/src/Btn.vue"));
    let deep = format!("{}'/t/src'", "'' + ".repeat(5000));
    assert_eq!(at("", &deep), None);
    // What a function makes of its parameter is twice as much each time
    for twice in [
        "it + it",
        "`${it}${it}`",
        "x ? it : [it]",
        "({ ...it, ...it })",
        "[...it, ...it]",
    ] {
        let before = format!("const twice = (it) => {twice};");
        let made = format!("{}{{ a: '/t/src' }}{}", "twice(".repeat(90), ")".repeat(90));
        at(&before, &made);
        at(&before, &made.replace("{ a: '/t/src' }", "'/t/src'"));
        at(&before, &made.replace("{ a: '/t/src' }", "['/t/src']"));
    }
    // An object with as many names
    let mut config = "const a0 = {};\n".to_owned();
    for index in 1..200 {
        let before = index - 1;
        writeln!(config, "const a{index} = x ? a{before} : [a{before}, a{before}];").unwrap();
    }
    at(&config, "a0.x");
}

#[test]
fn only_so_many_configs_are_told_apart() {
    let merged = |count: usize| {
        let mut config = "{ resolve: { alias: { '@': '/t/src' } } }".to_owned();
        for index in 0..count {
            config = format!("mergeConfig({config}, x{index} ? {{ base: '/' }} : {{}})");
        }
        let config = format!("import {{ mergeConfig }} from 'vite';\nexport default {config}");
        found(&config, "@/Btn.vue")
    };
    assert_eq!(merged(6), some("/t/src/Btn.vue"));
    assert_eq!(merged(7), None);
}

#[test]
fn the_path_of_a_url_is_known_when_it_is_written_as_it_is() {
    for (directory, expected) in [
        ("/a/src", some("/a/src/Btn.vue")),
        ("/a b/src", None),
        ("/\u{e9}/src", None),
    ] {
        let root = directory.trim_end_matches("/src");
        let config = "export default { resolve: { alias: { '@': new URL('./src', import.meta.url).pathname } } }";
        let importer = format!("{directory}/Page.vue");
        let files = Files::new(&[
            (&importer, ""),
            (&format!("{directory}/Btn.vue"), ""),
            (&format!("{root}/vite.config.ts"), config),
        ]);
        assert_eq!(files.resolve(&importer, "@/Btn.vue"), expected, "{directory}");
    }
}
