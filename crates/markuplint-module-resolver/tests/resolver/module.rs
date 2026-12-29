//! What a specifier leads to with each of the options. The results are those of the TypeScript compiler.

use std::fmt::Write;
use std::time::{Duration, Instant};

use crate::memory::{Files, repeated, some};

const IMPORTER: &str = "/t/src/a.ts";

/// The files that a specifier leads to with each set of options.
fn assert_found(files: &[(&str, &str)], specifier: &str, expected: &[(&str, Option<&str>)]) {
    for (options, file) in expected {
        let files = Files::new(files);
        files.add(&[
            (
                "/t/tsconfig.json",
                &format!(r#"{{ "compilerOptions": {{ {options} }} }}"#),
            ),
            (IMPORTER, ""),
        ]);
        assert_eq!(
            files.resolve(IMPORTER, specifier).as_deref(),
            *file,
            "{specifier} with {options}"
        );
        assert_eq!(repeated(&files.asked.borrow()), Vec::<&String>::new());
    }
}

const BUNDLER: &str = r#""moduleResolution": "bundler""#;
const NODE_10: &str = r#""moduleResolution": "node10""#;
const NODE_16: &str = r#""module": "node16""#;
const CLASSIC: &str = r#""moduleResolution": "classic""#;

#[test]
fn a_declaration_is_before_the_script_of_a_package() {
    let files = [
        (
            "/t/node_modules/p/package.json",
            r#"{ "main": "./lib/x.js", "types": "./types.d.ts" }"#,
        ),
        ("/t/node_modules/p/lib/x.js", ""),
        ("/t/node_modules/p/types.d.ts", ""),
        ("/t/node_modules/@types/q/index.d.ts", ""),
        ("/t/node_modules/q/index.js", ""),
        ("/node_modules/r/index.js", ""),
    ];
    let types = Some("/t/node_modules/p/types.d.ts");
    assert_found(
        &files,
        "p",
        &[("", types), (NODE_10, types), (NODE_16, types), (CLASSIC, None)],
    );
    let types = Some("/t/node_modules/@types/q/index.d.ts");
    assert_found(&files, "q", &[(BUNDLER, types), (NODE_10, types), (CLASSIC, types)]);
    assert_found(
        &files,
        "r",
        &[(BUNDLER, Some("/node_modules/r/index.js")), (CLASSIC, None)],
    );
}

#[test]
fn exports_are_followed_by_their_conditions() {
    let files = [
        (
            "/t/node_modules/p/package.json",
            r#"{
                "main": "main.js",
                "exports": {
                    ".": { "custom": "./custom.js", "import": "./import.mjs", "require": "./require.cjs" },
                    "./x/*": "./lib/*.js",
                    "./x/no/*": null,
                    "./old": { "types@<5": "./old.d.ts", "types@>=5": "./new.d.ts" }
                }
            }"#,
        ),
        ("/t/node_modules/p/main.js", ""),
        ("/t/node_modules/p/custom.d.ts", ""),
        ("/t/node_modules/p/import.d.mts", ""),
        ("/t/node_modules/p/require.d.cts", ""),
        ("/t/node_modules/p/lib/y.d.ts", ""),
        ("/t/node_modules/p/lib/no/y.js", ""),
        ("/t/node_modules/p/old.d.ts", ""),
        ("/t/node_modules/p/new.d.ts", ""),
    ];
    assert_found(
        &files,
        "p",
        &[
            (BUNDLER, Some("/t/node_modules/p/import.d.mts")),
            (NODE_16, Some("/t/node_modules/p/require.d.cts")),
            (NODE_10, Some("/t/node_modules/p/main.js")),
            (
                r#""customConditions": ["custom"]"#,
                Some("/t/node_modules/p/custom.d.ts"),
            ),
            (
                r#""resolvePackageJsonExports": false"#,
                Some("/t/node_modules/p/main.js"),
            ),
        ],
    );
    assert_found(&files, "p/x/y", &[(BUNDLER, Some("/t/node_modules/p/lib/y.d.ts"))]);
    assert_found(&files, "p/x/no/y", &[(BUNDLER, None)]);
    assert_found(&files, "p/old", &[(BUNDLER, Some("/t/node_modules/p/new.d.ts"))]);
}

#[test]
fn imports_and_the_own_name_of_a_package_are_followed() {
    let files = [
        (
            "/t/package.json",
            r##"{
                "name": "self",
                "exports": { "./b": "./src/b.ts" },
                "imports": { "#b": "./src/b.ts", "#p/*": "p/*", "#loop": "#loop", "#c": "#b" }
            }"##,
        ),
        ("/t/src/b.ts", ""),
        ("/t/node_modules/p/x.d.ts", ""),
    ];
    let own = Some("/t/src/b.ts");
    assert_found(&files, "self/b", &[(BUNDLER, own), (NODE_16, own), (NODE_10, None)]);
    assert_found(&files, "#b", &[(BUNDLER, own), (NODE_16, own), (NODE_10, None)]);
    assert_found(&files, "#p/x", &[(BUNDLER, Some("/t/node_modules/p/x.d.ts"))]);
    assert_found(&files, "#loop", &[(BUNDLER, None)]);
}

#[test]
fn imports_that_lead_to_more_and_more_imports_come_to_an_end() {
    let start = Instant::now();
    let mut imports = String::new();
    for index in 0..100 {
        let next = index + 1;
        write!(
            imports,
            r##""#{index}/*": ["#{next}/*/a", "#{next}/*/b", "#{index}/*"],"##
        )
        .unwrap();
    }
    let package = format!(r##"{{ "name": "self", "imports": {{ {imports} "#x": "./x.js" }} }}"##);
    assert_found(&[("/t/package.json", &package)], "#0/a", &[(BUNDLER, None)]);
    assert!(start.elapsed() < Duration::from_secs(20), "{:?}", start.elapsed());
}

#[test]
fn versions_of_the_types_are_told_apart() {
    let files = [
        (
            "/t/node_modules/p/package.json",
            r#"{ "types": "a.d.ts", "typesVersions": { "<5": { "*": ["old/*"] }, "*": { "*": ["new/*"] } } }"#,
        ),
        ("/t/node_modules/p/a.d.ts", ""),
        ("/t/node_modules/p/old/a.d.ts", ""),
        ("/t/node_modules/p/new/a.d.ts", ""),
        ("/t/node_modules/p/new/b.d.ts", ""),
    ];
    let found = Some("/t/node_modules/p/new/a.d.ts");
    assert_found(&files, "p", &[(BUNDLER, found), (NODE_10, found)]);
    assert_found(&files, "p/b", &[(BUNDLER, Some("/t/node_modules/p/new/b.d.ts"))]);
}

#[test]
fn an_extension_of_javascript_leads_to_the_source() {
    let files = [("/t/src/b.ts", ""), ("/t/src/c.mts", ""), ("/t/src/d/index.tsx", "")];
    let source = Some("/t/src/b.ts");
    for options in [BUNDLER, NODE_10, NODE_16, CLASSIC] {
        assert_found(&files, "./b.js", &[(options, source)]);
        assert_found(&files, "./b", &[(options, source)]);
        assert_found(&files, "./c.mjs", &[(options, Some("/t/src/c.mts"))]);
        assert_found(&files, "./d", &[(options, Some("/t/src/d/index.tsx"))]);
    }
}

#[test]
fn a_file_of_another_kind_can_have_a_declaration() {
    let files = [("/t/src/b.d.css.ts", ""), ("/t/src/b.css", ""), ("/t/src/c.json", "")];
    assert_found(&files, "./b.css", &[(BUNDLER, Some("/t/src/b.d.css.ts"))]);
    let json = Some("/t/src/c.json");
    assert_found(
        &files,
        "./c.json",
        &[(BUNDLER, json), (r#""resolveJsonModule": false"#, json)],
    );
}

#[test]
fn the_options_of_places_are_followed() {
    let files = [
        ("/t/gen/src/b.ts", ""),
        ("/t/lib/c.ts", ""),
        ("/t/types/d/index.d.ts", ""),
        ("/t/src/e.ios.ts", ""),
        ("/t/src/e.ts", ""),
        ("/t/lib/long/f.ts", ""),
        ("/t/lib/f.ts", ""),
        ("/t/src/$.ts", ""),
    ];
    assert_found(
        &files,
        "./b",
        &[(r#""rootDirs": [".", "gen"]"#, Some("/t/gen/src/b.ts")), ("", None)],
    );
    assert_found(&files, "c", &[(r#""baseUrl": "lib""#, Some("/t/lib/c.ts")), ("", None)]);
    assert_found(
        &files,
        "d",
        &[(r#""typeRoots": ["types"]"#, Some("/t/types/d/index.d.ts"))],
    );
    assert_found(
        &files,
        "./e",
        &[(r#""moduleSuffixes": [".ios", ""]"#, Some("/t/src/e.ios.ts"))],
    );
    let paths = r#""paths": { "@/*": ["./lib/*"], "@/long/*": ["./none/*", "./lib/long/*"] }"#;
    assert_found(&files, "@/long/f", &[(paths, Some("/t/lib/long/f.ts"))]);
    // The compiler replaces the star with `String.prototype.replace()`, for which two dollars are one
    assert_found(
        &files,
        "~$$",
        &[(r#""paths": { "~*": ["./src/*"] }"#, Some("/t/src/$.ts"))],
    );
}

#[test]
fn a_package_is_found_by_its_real_path() {
    let files = Files::new(&[
        ("/t/tsconfig.json", "{}"),
        ("/store/p/index.d.ts", ""),
        (
            "/u/tsconfig.json",
            r#"{ "compilerOptions": { "preserveSymlinks": true } }"#,
        ),
    ]);
    files.link("/t/node_modules/p", "/store/p");
    files.link("/u/node_modules/p", "/store/p");
    assert_eq!(files.resolve(IMPORTER, "p"), some("/store/p/index.d.ts"));
    assert_eq!(files.resolve("/u/a.ts", "p"), some("/u/node_modules/p/index.d.ts"));
}

#[test]
fn a_package_is_found_by_plug_and_play() {
    let files = Files::new(&[
        ("/t/tsconfig.json", "{}"),
        ("/cache/p.zip/node_modules/p/package.json", r#"{ "types": "p.d.ts" }"#),
        ("/cache/p.zip/node_modules/p/p.d.ts", ""),
        ("/t/node_modules/q/index.d.ts", ""),
    ]);
    files.add_by_pnp("p", "/cache/p.zip/node_modules/p");
    assert_eq!(files.resolve(IMPORTER, "p"), some("/cache/p.zip/node_modules/p/p.d.ts"));
    assert_eq!(files.resolve(IMPORTER, "q"), None);
}

#[test]
fn nothing_is_asked_twice_until_the_resolver_is_cleared() {
    let mut files = Files::new(&[
        (
            "/t/tsconfig.json",
            r#"{ "compilerOptions": { "paths": { "@/*": ["./src/*"] } } }"#,
        ),
        ("/t/node_modules/p/package.json", "{}"),
        ("/t/node_modules/p/index.d.ts", ""),
        ("/t/src/b.vue", ""),
    ]);
    let ask = |files: &Files| {
        for importer in [IMPORTER, "/t/src/deep/b.ts"] {
            for specifier in ["p", "p/x", "./b", "./b.vue", "@/b", "@/c", "q", "../b", "#a"] {
                files.resolve(importer, specifier);
                files.is_package(importer, specifier);
            }
        }
    };
    ask(&files);
    let first = files.asked.take();
    assert_eq!(repeated(&first), Vec::<&String>::new());
    ask(&files);
    assert_eq!(files.asked.take(), Vec::<String>::new());
    files.resolver.clear();
    ask(&files);
    assert_eq!(files.asked.take(), first);
}

#[test]
fn targets_that_are_nested_deep_do_not_crash() {
    for depth in [900, 100_000] {
        let start = r#"{ "types": "#.repeat(depth);
        let package = format!(r#"{{ "exports": {start} "./x.d.ts" {} }}"#, "}".repeat(depth));
        let files = [
            ("/t/node_modules/p/package.json", package.as_str()),
            ("/t/node_modules/p/x.d.ts", ""),
        ];
        let expected = (depth == 900).then_some("/t/node_modules/p/x.d.ts");
        assert_found(&files, "p", &[(BUNDLER, expected)]);
    }
}

#[test]
fn a_long_specifier_does_not_take_long() {
    let start = Instant::now();
    let files = Files::new(&[("/t/tsconfig.json", r#"{ "compilerOptions": { "baseUrl": "." } }"#)]);
    for specifier in [
        "a/".repeat(20_000),
        "../".repeat(20_000),
        format!("./{}", "a.".repeat(20_000)),
        "@".repeat(40_000),
        "#".repeat(40_000),
        "*".repeat(40_000),
    ] {
        files.resolve(IMPORTER, &specifier);
        files.is_package(IMPORTER, &specifier);
    }
    let importer = format!("/{}a.ts", "d/".repeat(2000));
    files.resolve(&importer, "p");
    assert!(start.elapsed() < Duration::from_secs(20), "{:?}", start.elapsed());
}
