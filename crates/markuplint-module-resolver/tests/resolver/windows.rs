//! Paths of Windows, which come with both separators and in any case.

use crate::memory::Files;

fn assert_project_at(root: &str) {
    let path = |rest: &str| format!("{root}/{rest}");
    let files = Files::of_windows(&[
        (
            &path("tsconfig.json"),
            r#"{ "files": [], "references": [{ "path": "./tsconfig.app.json" }, { "path": "./lib" }] }"#,
        ),
        (
            &path("tsconfig.app.json"),
            r#"{ "extends": ".\\base.json", "compilerOptions": { "paths": { "@/*": ["./src/*"] } }, "include": ["src"] }"#,
        ),
        (&path("base.json"), r#"{ "compilerOptions": { "allowJs": true } }"#),
        (&path("src/Page.tsx"), ""),
        (&path("src/pages/Button.vue"), ""),
        (&path("src/pages/b.ts"), ""),
        (&path("node_modules/p/index.d.ts"), ""),
    ]);
    let configs = ["tsconfig.json", "tsconfig.app.json", "base.json", "lib/tsconfig.json"].map(path);
    let importer = path("src/Page.tsx");
    let mixed = importer.replacen("/src", r"\src", 1);
    let other_case = importer.replace("Page.tsx", "PAGE.tsx");
    for importer in [importer.replace('/', r"\"), mixed, other_case, importer] {
        for (specifier, file) in [
            ("./pages/Button.vue", Some("src/pages/Button.vue")),
            ("./pages/Button", Some("src/pages/Button.vue")),
            (r".\pages\b", Some("src/pages/b.ts")),
            ("@/pages/b", Some("src/pages/b.ts")),
            ("@/pages/Button", Some("src/pages/Button.vue")),
            ("p", Some("node_modules/p/index.d.ts")),
            ("q", None),
        ] {
            let found = files.resolver.resolve(&files, &importer, specifier);
            assert_eq!(found.file, file.map(path), "{specifier} in {importer}");
            assert_eq!(found.configs, configs);
        }
        assert!(files.is_package(&importer, "q"));
        assert!(!files.is_package(&importer, "@/q"));
        for absolute in [path("src/pages/b"), path("src/pages/b").replace('/', r"\")] {
            assert_eq!(files.resolve(&importer, &absolute), Some(path("src/pages/b.ts")));
        }
    }
}

#[test]
fn a_project_on_a_drive_is_known() {
    assert_project_at("C:/a");
    assert_project_at("C:");
}

#[test]
fn a_project_on_a_server_is_known() {
    assert_project_at("//server/share/a");
    assert_project_at("//server/share");
}

#[test]
fn what_is_above_a_project_on_a_drive_can_be_in_it() {
    let files = Files::of_windows(&[
        (
            "C:/tsconfig.json",
            r#"{ "files": [], "references": [{ "path": "./a/tsconfig.app.json" }] }"#,
        ),
        (
            "C:/a/tsconfig.app.json",
            r#"{ "compilerOptions": { "paths": { "@": ["./x.ts"] } }, "include": ["../**/*"] }"#,
        ),
        ("C:/a/x.ts", ""),
        ("C:/b/c.ts", ""),
    ]);
    assert_eq!(files.resolve(r"C:\b\c.ts", "@").as_deref(), Some("C:/a/x.ts"));
}
