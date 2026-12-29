//! Config files: how they are written, what they extend, and which files they have.

use std::fmt::Write;
use std::time::{Duration, Instant};

use crate::memory::{Files, some};

const IMPORTER: &str = "/t/src/Page.tsx";

/// The file that `@a` stands for, with a config.
fn alias(config: &str, others: &[(&str, &str)]) -> Option<String> {
    let files = Files::new(others);
    files.add(&[
        ("/t/tsconfig.json", config),
        ("/t/src/a.ts", ""),
        ("/t/a.ts", ""),
        ("/t/config/a.ts", ""),
        ("/t/config/src/a.ts", ""),
        (IMPORTER, ""),
    ]);
    files.resolve(IMPORTER, "@a")
}

const ALIAS: &str = r#""compilerOptions": { "paths": { "@a": ["./src/a.ts"] } }"#;

#[test]
fn comments_and_trailing_commas_are_allowed() {
    let config = format!("\u{feff}// a\n{{ /* , */ {ALIAS}, }}\n// b");
    assert_eq!(alias(&config, &[]), some("/t/src/a.ts"));
}

#[test]
fn a_config_with_an_error_is_as_one_without_options() {
    for config in [
        format!("{{ {ALIAS} "),
        format!("[{{ {ALIAS} }}]"),
        format!("{{ {ALIAS}, \"a\" }}"),
        format!("{{ {ALIAS}, 'a': 1 }}"),
        format!("{{ {ALIAS} }} }}"),
    ] {
        assert_eq!(alias(&config, &[]), None, "{config}");
    }
}

#[test]
fn a_config_with_an_error_is_a_dependency_still() {
    let files = Files::new(&[("/t/tsconfig.json", "{"), (IMPORTER, "")]);
    assert_eq!(files.configs(IMPORTER, "@a"), ["/t/tsconfig.json"]);
}

#[test]
fn an_extended_config_gives_the_options_that_are_not_written() {
    let config = r#"{ "extends": "./config/base" }"#;
    let base = format!("{{ {ALIAS} }}");
    assert_eq!(
        alias(config, &[("/t/config/base.json", &base)]),
        some("/t/config/src/a.ts")
    );
    let config = format!(r#"{{ "extends": "./config/base.json", {ALIAS} }}"#);
    assert_eq!(alias(&config, &[("/t/config/base.json", &base)]), some("/t/src/a.ts"));
}

#[test]
fn of_two_extended_configs_the_last_one_is_before_the_first() {
    let first = r#"{ "compilerOptions": { "paths": { "@a": ["./a.ts"] } } }"#;
    let last = format!("{{ {ALIAS} }}");
    let others = [("/t/first.json", first), ("/t/last.json", &last)];
    let found = |config: &str| alias(config, &others);
    assert_eq!(
        found(r#"{ "extends": ["./first.json", "./last.json"] }"#),
        some("/t/src/a.ts")
    );
    assert_eq!(
        found(r#"{ "extends": ["./last.json", "./first.json"] }"#),
        some("/t/a.ts")
    );
}

#[test]
fn a_config_of_a_package_is_extended_and_is_no_dependency() {
    let base = r#"{ "compilerOptions": { "paths": { "@a": ["${configDir}/src/a.ts"] } } }"#;
    for (specifier, path, package) in [
        ("cfg", "/t/node_modules/cfg/tsconfig.json", "{}"),
        (
            "cfg",
            "/t/node_modules/cfg/lib/base.json",
            r#"{ "tsconfig": "lib/base.json" }"#,
        ),
        ("cfg/base", "/node_modules/cfg/base.json", "{}"),
        ("@org/cfg/base.json", "/node_modules/@org/cfg/base.json", "{}"),
        (
            "cfg/base",
            "/t/node_modules/cfg/lib/x.json",
            r#"{ "exports": { "./base": "./lib/x.json" } }"#,
        ),
    ] {
        let files = Files::new(&[
            ("/t/tsconfig.json", &format!(r#"{{ "extends": "{specifier}" }}"#)),
            (path, base),
            ("/t/src/a.ts", ""),
        ]);
        let end = path.find("cfg/").unwrap() + "cfg/".len();
        files.add(&[(&format!("{}package.json", &path[..end]), package)]);
        assert_eq!(files.resolve(IMPORTER, "@a"), some("/t/src/a.ts"), "{specifier}");
        assert_eq!(files.configs(IMPORTER, "@a"), ["/t/tsconfig.json"]);
    }
}

#[test]
fn configs_that_extend_each_other_come_to_an_end() {
    let config = format!(r#"{{ "extends": "./config/a.json", {ALIAS} }}"#);
    let others = [
        ("/t/config/a.json", r#"{ "extends": ["./b.json", "./a.json"] }"#),
        ("/t/config/b.json", r#"{ "extends": "../tsconfig.json" }"#),
    ];
    assert_eq!(alias(&config, &others), some("/t/src/a.ts"));
}

#[test]
fn every_config_that_was_read_is_a_dependency() {
    let files = Files::new(&[
        (
            "/t/tsconfig.json",
            r#"{ "files": [], "references": [{ "path": "./app" }, { "path": "./tsconfig.node.json" }] }"#,
        ),
        ("/t/app/tsconfig.json", r#"{ "extends": "../base.json" }"#),
        ("/t/tsconfig.node.json", r#"{ "extends": "./base.json" }"#),
        ("/t/base.json", "{}"),
        ("/t/app/a.ts", ""),
    ]);
    assert_eq!(
        files.configs("/t/tsconfig.ts", "a"),
        [
            "/t/tsconfig.json",
            "/t/app/tsconfig.json",
            "/t/base.json",
            "/t/tsconfig.node.json"
        ]
    );
}

/// Whether a project with these properties has a file, which finds what only its `paths` lead to then.
fn has(project: &str, path: &str, others: &[&str]) -> bool {
    let files = Files::new(&[
        (
            "/t/tsconfig.json",
            r#"{ "files": [], "references": [{ "path": "./tsconfig.app.json" }] }"#,
        ),
        ("/told.ts", ""),
        (path, ""),
    ]);
    let paths = r#""paths": { "told": ["/told.ts"] }"#;
    let project = if project.contains("compilerOptions") {
        project.replace(
            r#""compilerOptions": {"#,
            &format!(r#""compilerOptions": {{ {paths}, "#),
        )
    } else {
        format!(r#""compilerOptions": {{ {paths} }}, {project}"#)
    };
    files.add(&[(
        "/t/tsconfig.app.json",
        &format!("{{ {} }}", project.trim_end_matches([' ', ','])),
    )]);
    for other in others {
        files.add(&[(*other, "")]);
    }
    files.resolve(path, "told").is_some()
}

#[test]
fn a_project_has_the_files_of_its_patterns() {
    for (project, path, expected) in [
        ("", "/t/a/b.ts", true),
        ("", "/t/a/b.vue", true),
        ("", "/t/a/b.svelte", true),
        ("", "/t/a/b.astro", true),
        ("", "/t/a/b.js", false),
        ("", "/t/a/.b.ts", false),
        ("", "/t/.a/b.ts", false),
        ("", "/t/node_modules/a/b.ts", false),
        ("", "/t/a/node_modules/b.ts", false),
        ("", "/t/a/node_modules_b/c.ts", true),
        (r#""compilerOptions": { "allowJs": true }"#, "/t/a/b.js", true),
        (r#""compilerOptions": { "allowJs": true }"#, "/t/a/b.min.js", false),
        (r#""compilerOptions": { "checkJs": true }"#, "/t/a/b.mjs", true),
        (r#""compilerOptions": { "outDir": "dist" }"#, "/t/dist/b.ts", false),
        (
            r#""compilerOptions": { "outDir": "dist" }, "exclude": []"#,
            "/t/dist/b.ts",
            true,
        ),
        (r#""files": ["a.ts"]"#, "/t/a.ts", true),
        (r#""files": ["a.ts"]"#, "/t/b.ts", false),
        (r#""include": []"#, "/t/a.ts", false),
        (r#""include": ["src"]"#, "/t/src/a/b.ts", true),
        (r#""include": ["src/*"]"#, "/t/src/a.ts", true),
        (r#""include": ["src/*"]"#, "/t/src/a/b.ts", false),
        (r#""include": ["src/?.ts"]"#, "/t/src/a.ts", true),
        (r#""include": ["src/?.ts"]"#, "/t/src/ab.ts", false),
        (r#""include": ["src/**"]"#, "/t/src/a.ts", false),
        (r#""include": [".a/**/*"]"#, "/t/.a/b.ts", true),
        (r#""include": ["node_modules/a/*"]"#, "/t/node_modules/a/b.ts", true),
        (r#""include": ["${configDir}/src"]"#, "/t/src/a.ts", true),
        (r#""exclude": ["a"]"#, "/t/a/b.ts", false),
        (r#""exclude": ["**/a"]"#, "/t/b/a/c.ts", false),
        (r#""exclude": ["a.ts"]"#, "/t/b/a.ts", true),
        (r#""files": ["a.ts"], "exclude": ["a.ts"]"#, "/t/a.ts", true),
        (r#""include": ["**/*.json"], "compilerOptions": { }"#, "/t/a.vue", false),
    ] {
        assert_eq!(has(project, path, &[]), expected, "{project} {path}");
    }
}

#[test]
fn a_script_beside_the_module_that_it_is_made_of_is_not_in_the_project() {
    let project = r#""compilerOptions": { "allowJs": true }"#;
    assert!(!has(project, "/t/a.js", &["/t/a.ts"]));
    assert!(!has(project, "/t/a.jsx", &["/t/a.tsx"]));
    assert!(has(project, "/t/a.js", &["/t/a.d.ts"]));
    assert!(has(project, "/t/a.js", &["/t/a.vue"]));
    assert!(has(project, "/t/a.ts", &["/t/a.js"]));
}

#[test]
fn a_name_has_the_case_that_it_has_on_the_disk() {
    let project = r#"{ "compilerOptions": { "allowJs": true, "paths": { "@": ["./x.vue"] } } }"#;
    let config = r#"{ "files": [], "references": [{ "path": "./tsconfig.app.json" }] }"#;
    for (beside, expected) in [("C:/t/a.ts", None), ("C:/t/a.TS", some("C:/t/x.vue"))] {
        let files = Files::of_windows(&[
            ("C:/t/tsconfig.json", config),
            ("C:/t/tsconfig.app.json", project),
            ("C:/t/x.vue", ""),
            ("C:/t/a.js", ""),
            (beside, ""),
        ]);
        assert_eq!(files.resolve("C:/t/a.js", "@"), expected);
        assert_eq!(files.resolve("C:/t/A.js", "@"), expected);
    }
}

#[test]
fn the_referenced_project_in_the_nearest_directory_is_taken() {
    let files = Files::new(&[
        (
            "/t/tsconfig.json",
            r#"{ "files": [], "references": [{ "path": "./all.json" }, { "path": "./src/deep/one.json" }, { "path": "./src" }] }"#,
        ),
        (
            "/t/all.json",
            r#"{ "compilerOptions": { "paths": { "@": ["./all.ts"] } } }"#,
        ),
        (
            "/t/src/deep/one.json",
            r#"{ "compilerOptions": { "paths": { "@": ["./one.ts"] } }, "include": [".."] }"#,
        ),
        ("/t/src/tsconfig.app.json", "{}"),
        ("/t/all.ts", ""),
        ("/t/src/deep/one.ts", ""),
        ("/t/src/deep/a.ts", ""),
        ("/t/src/a.ts", ""),
    ]);
    assert_eq!(files.resolve("/t/src/deep/a.ts", "@"), some("/t/src/deep/one.ts"));
    assert_eq!(files.resolve("/t/src/a.ts", "@"), some("/t/all.ts"));
}

#[test]
fn a_long_or_deep_input_does_not_take_long() {
    let start = Instant::now();
    let deep = "[".repeat(200_000);
    assert_eq!(alias(&format!("{{ {ALIAS}, \"a\": {deep} }}"), &[]), None);
    assert_eq!(alias(&format!("// a\n{{ {ALIAS}, \"a\": {deep} }}"), &[]), None);
    let long = format!("{{ {ALIAS}, \"a\": [{}] }}", "1, ".repeat(200_000));
    assert_eq!(alias(&long, &[]), some("/t/src/a.ts"));

    let pattern = format!(r#""include": ["{}b.ts"]"#, "**/*a*/".repeat(200));
    assert!(!has(&pattern, &format!("/t/{}c.ts", "aaaaaaaa/".repeat(400)), &[]));
    let pattern = format!(r#""include": ["{}b.ts"]"#, "*a".repeat(300));
    assert!(!has(&pattern, &format!("/t/{}c.ts", "a".repeat(4000)), &[]));

    let mut chain = Vec::new();
    for index in 0..2000 {
        let next = format!(r#"{{ "extends": ["./{}.json", "./{}.json"] }}"#, index + 1, index + 2);
        chain.push((format!("/t/{index}.json"), next));
    }
    let chain: Vec<_> = chain
        .iter()
        .map(|(path, text)| (path.as_str(), text.as_str()))
        .collect();
    alias(r#"{ "extends": "./0.json" }"#, &chain);
    assert!(start.elapsed() < Duration::from_secs(20), "{:?}", start.elapsed());
}

#[test]
fn many_patterns_of_paths_do_not_take_long() {
    let start = Instant::now();
    let mut paths = String::new();
    for index in 0..20_000 {
        write!(paths, r#""a{index}/*": ["./src/*"],"#).unwrap();
    }
    let config = format!(r#"{{ "compilerOptions": {{ "paths": {{ {paths} "@a": ["./src/a.ts"] }} }} }}"#);
    let files = Files::new(&[("/t/tsconfig.json", &config), ("/t/src/a.ts", "")]);
    for index in 0..50 {
        assert_eq!(files.resolve(IMPORTER, &format!("a{index}/a")), some("/t/src/a.ts"));
    }
    assert!(start.elapsed() < Duration::from_secs(20), "{:?}", start.elapsed());
}
