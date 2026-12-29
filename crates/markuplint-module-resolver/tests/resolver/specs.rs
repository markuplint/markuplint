//! The cases of the resolver that asked the TypeScript compiler, with the same results.

use std::panic::{AssertUnwindSafe, catch_unwind};

use crate::memory::{Files, some};

const ALIASED: &str = r#""compilerOptions": { "composite": true, "baseUrl": ".", "paths": { "@/*": ["src/*"] } }"#;

fn relative() -> Files {
    Files::new(&[("/f/relative/a.tsx", ""), ("/f/relative/importer.tsx", "")])
}

fn with_alias() -> Files {
    let files = Files::new(&[
        (
            "/f/tsconfig.json",
            r#"{ "compilerOptions": { "baseUrl": ".", "paths": { "@/*": ["src/*"] } } }"#,
        ),
        ("/f/src/pages/Page.tsx", ""),
    ]);
    for name in ["Button.tsx", "Widget.astro", "Widget.svelte", "Widget.vue"] {
        files.add(&[(&format!("/f/src/components/{name}"), "")]);
    }
    files
}

fn vue_relative() -> Files {
    Files::new(&[("/f/vue-relative/Button.vue", ""), ("/f/vue-relative/importer.tsx", "")])
}

#[test]
fn a_relative_specifier_is_resolved_to_an_absolute_path() {
    let found = relative().resolve("/f/relative/importer.tsx", "./a");
    assert_eq!(found, some("/f/relative/a.tsx"));
}

#[test]
fn an_alias_of_paths_is_resolved() {
    let found = with_alias().resolve("/f/src/pages/Page.tsx", "@/components/Button");
    assert_eq!(found, some("/f/src/components/Button.tsx"));
}

#[test]
fn an_alias_leads_to_a_file_that_typescript_does_not_know() {
    let files = with_alias();
    for name in ["Widget.vue", "Widget.astro", "Widget.svelte"] {
        let found = files.resolve("/f/src/pages/Page.tsx", &format!("@/components/{name}"));
        assert_eq!(found, Some(format!("/f/src/components/{name}")));
    }
}

#[test]
fn an_alias_without_an_extension_leads_to_a_component_in_the_order_of_the_extensions() {
    let found = with_alias().resolve("/f/src/pages/Page.tsx", "@/components/Widget");
    assert_eq!(found, some("/f/src/components/Widget.vue"));
}

#[test]
fn a_relative_specifier_of_a_vue_file_is_resolved() {
    let found = vue_relative().resolve("/f/vue-relative/importer.tsx", "./Button.vue");
    assert_eq!(found, some("/f/vue-relative/Button.vue"));
}

#[test]
fn a_package_that_is_not_there_is_not_found() {
    let found = relative().resolve("/f/relative/importer.tsx", "nonexistent-package-xyz");
    assert_eq!(found, None);
}

#[test]
fn a_relative_specifier_without_a_file_is_not_found() {
    let found = relative().resolve("/f/relative/importer.tsx", "./does-not-exist");
    assert_eq!(found, None);
}

#[test]
fn an_alias_of_a_jsconfig_is_resolved_without_a_tsconfig() {
    let files = Files::new(&[
        (
            "/t/jsconfig.json",
            r#"{ "compilerOptions": { "baseUrl": ".", "paths": { "@/*": ["src/*"] } } }"#,
        ),
        ("/t/src/components/Button.vue", ""),
        ("/t/src/pages/Page.jsx", ""),
    ]);
    let found = files.resolve("/t/src/pages/Page.jsx", "@/components/Button.vue");
    assert_eq!(found, some("/t/src/components/Button.vue"));
}

/// As the config that Nuxt writes. A component and a script are found in the same way.
#[test]
fn an_alias_is_a_path_from_the_config_that_has_it() {
    let files = Files::new(&[
        ("/t/tsconfig.json", r#"{ "extends": "./.nuxt/tsconfig.json" }"#),
        (
            "/t/.nuxt/tsconfig.json",
            r#"{ "compilerOptions": { "paths": { "~/*": ["../*"] } } }"#,
        ),
        ("/t/components/A.vue", ""),
        ("/t/components/b.ts", ""),
        ("/t/pages/index.vue", ""),
    ]);
    for (specifier, expected) in [
        ("~/components/A.vue", "/t/components/A.vue"),
        ("~/components/A", "/t/components/A.vue"),
        ("~/components/b", "/t/components/b.ts"),
    ] {
        assert_eq!(files.resolve("/t/pages/index.vue", specifier), some(expected));
    }
}

#[test]
fn the_referenced_project_that_has_the_importer_gives_the_paths() {
    let files = Files::new(&[
        (
            "/t/tsconfig.json",
            r#"{ "files": [], "references": [{ "path": "./tsconfig.app.json" }, { "path": "./tsconfig.node.json" }] }"#,
        ),
        (
            "/t/tsconfig.app.json",
            &format!(r#"{{ {ALIASED}, "include": ["src/**/*"] }}"#),
        ),
        (
            "/t/tsconfig.node.json",
            r#"{
                "compilerOptions": { "composite": true, "baseUrl": ".", "paths": { "@node/*": ["scripts/*"] } },
                "include": ["scripts/**/*"]
            }"#,
        ),
        ("/t/src/components/Card.vue", ""),
        ("/t/src/pages/index.astro", ""),
    ]);
    let found = files.resolve("/t/src/pages/index.astro", "@/components/Card.vue");
    assert_eq!(found, some("/t/src/components/Card.vue"));
}

#[test]
fn a_reference_to_a_directory_is_to_its_tsconfig() {
    let files = Files::new(&[
        (
            "/t/tsconfig.json",
            r#"{ "files": [], "references": [{ "path": "./app" }] }"#,
        ),
        (
            "/t/app/tsconfig.json",
            &format!(r#"{{ {ALIASED}, "include": ["src/**/*"] }}"#),
        ),
        ("/t/app/src/components/Tile.vue", ""),
        ("/t/app/src/pages/index.astro", ""),
    ]);
    let found = files.resolve("/t/app/src/pages/index.astro", "@/components/Tile.vue");
    assert_eq!(found, some("/t/app/src/components/Tile.vue"));
}

#[test]
fn a_nearer_jsconfig_is_before_a_tsconfig_further_up() {
    let files = Files::new(&[
        ("/t/tsconfig.json", r#"{ "compilerOptions": {} }"#),
        (
            "/t/web/jsconfig.json",
            r#"{ "compilerOptions": { "baseUrl": ".", "paths": { "@/*": ["src/*"] } } }"#,
        ),
        ("/t/web/src/components/Chip.vue", ""),
        ("/t/web/src/pages/Page.jsx", ""),
    ]);
    let found = files.resolve("/t/web/src/pages/Page.jsx", "@/components/Chip.vue");
    assert_eq!(found, some("/t/web/src/components/Chip.vue"));
}

#[test]
fn a_name_under_the_base_url_leads_to_a_component() {
    let files = Files::new(&[
        ("/t/tsconfig.json", r#"{ "compilerOptions": { "baseUrl": "." } }"#),
        ("/t/ui/Icon.svelte", ""),
        ("/t/src/App.tsx", ""),
    ]);
    let found = files.resolve("/t/src/App.tsx", "ui/Icon.svelte");
    assert_eq!(found, some("/t/ui/Icon.svelte"));
}

/// The compiler listed the files of a project for this. Nothing is listed here: the file system is not asked for the importer.
#[test]
fn the_importer_is_not_looked_for_without_references() {
    let files = Files::new(&[
        ("/t/tsconfig.json", &format!(r#"{{ {ALIASED}, "include": ["src"] }}"#)),
        ("/t/src/Button.vue", ""),
        ("/t/src/Page.tsx", ""),
    ]);
    let found = files.resolve("/t/src/Page.tsx", "@/Button");
    assert_eq!(found, some("/t/src/Button.vue"));
    let asked = files.asked.borrow();
    assert!(!asked.iter().any(|question| question.ends_with("/t/src/Page.tsx")));
}

#[test]
fn a_referenced_project_is_read_once_for_all_importers() {
    let files = Files::new(&[
        (
            "/t/tsconfig.json",
            r#"{ "references": [{ "path": "./tsconfig.app.json" }] }"#,
        ),
        (
            "/t/tsconfig.app.json",
            &format!(r#"{{ {ALIASED}, "include": ["src"] }}"#),
        ),
        ("/t/src/Button.vue", ""),
        ("/t/src/A.tsx", ""),
        ("/t/src/B.tsx", ""),
    ]);
    for importer in ["/t/src/A.tsx", "/t/src/B.tsx"] {
        assert_eq!(files.resolve(importer, "@/Button"), some("/t/src/Button.vue"));
    }
    let asked = files.asked.borrow();
    let read = asked.iter().filter(|question| question.starts_with("read_file"));
    assert_eq!(
        read.collect::<Vec<_>>(),
        ["read_file /t/tsconfig.json", "read_file /t/tsconfig.app.json"]
    );
}

#[test]
fn a_project_that_was_the_nearest_config_before_knows_its_files() {
    let files = Files::new(&[
        (
            "/t/tsconfig.json",
            r#"{ "files": [], "references": [{ "path": "./app" }] }"#,
        ),
        (
            "/t/app/tsconfig.json",
            &format!(r#"{{ {ALIASED}, "include": ["src", "../shared"] }}"#),
        ),
        ("/t/app/src/Button.vue", ""),
        ("/t/app/src/Page.tsx", ""),
        ("/t/shared/Page.tsx", ""),
    ]);
    for importer in ["/t/app/src/Page.tsx", "/t/shared/Page.tsx"] {
        assert_eq!(files.resolve(importer, "@/Button"), some("/t/app/src/Button.vue"));
    }
}

#[test]
fn an_include_that_comes_from_the_extended_config_is_from_its_directory() {
    let files = Files::new(&[
        (
            "/t/tsconfig.json",
            r#"{ "files": [], "references": [{ "path": "./tsconfig.app.json" }] }"#,
        ),
        ("/t/config/base.json", r#"{ "include": ["../src"] }"#),
        (
            "/t/tsconfig.app.json",
            &format!(r#"{{ {ALIASED}, "extends": "./config/base.json" }}"#),
        ),
        ("/t/src/Button.vue", ""),
        ("/t/src/Page.vue", ""),
    ]);
    assert_eq!(files.resolve("/t/src/Page.vue", "@/Button"), some("/t/src/Button.vue"));
}

#[test]
fn a_file_that_was_added_is_known_after_the_resolver_was_cleared() {
    let mut files = Files::new(&[
        (
            "/t/tsconfig.json",
            r#"{ "files": [], "references": [{ "path": "./tsconfig.app.json" }] }"#,
        ),
        (
            "/t/tsconfig.app.json",
            &format!(r#"{{ {ALIASED}, "include": ["src"] }}"#),
        ),
        ("/t/src/Button.vue", ""),
        ("/t/src/A.tsx", ""),
    ]);
    assert_eq!(files.resolve("/t/src/A.tsx", "@/Button"), some("/t/src/Button.vue"));
    files.add(&[("/t/src/B.tsx", "")]);
    files.resolver.clear();
    assert_eq!(files.resolve("/t/src/B.tsx", "@/Button"), some("/t/src/Button.vue"));
}

#[test]
fn an_alias_that_was_added_is_known_after_the_resolver_was_cleared_and_not_before() {
    let mut files = Files::new(&[
        ("/t/tsconfig.json", r#"{ "compilerOptions": {} }"#),
        ("/t/src/components/Button.tsx", ""),
        ("/t/src/pages/Page.tsx", ""),
    ]);
    let find = |files: &Files| files.resolve("/t/src/pages/Page.tsx", "@/components/Button");
    assert_eq!(find(&files), None);
    files.add(&[(
        "/t/tsconfig.json",
        r#"{ "compilerOptions": { "baseUrl": ".", "paths": { "@/*": ["src/*"] } } }"#,
    )]);
    assert_eq!(find(&files), None);
    files.resolver.clear();
    assert_eq!(find(&files), some("/t/src/components/Button.tsx"));
}

fn listed() -> Files {
    Files::new(&[
        (
            "/t/tsconfig.json",
            r#"{ "files": [], "references": [{ "path": "./tsconfig.app.json" }] }"#,
        ),
        (
            "/t/tsconfig.app.json",
            r#"{ "compilerOptions": { "composite": true, "paths": { "@/*": ["./src/*"] } }, "include": ["src"] }"#,
        ),
        ("/t/src/Button.tsx", ""),
        ("/t/src/Page.tsx", ""),
    ])
}

#[test]
fn a_project_has_the_files_that_are_made_later() {
    let files = listed();
    assert_eq!(files.resolve("/t/src/Page.tsx", "@/Button"), some("/t/src/Button.tsx"));
    assert_eq!(files.resolve("/t/src/pages/Later.tsx", "@/Button"), None);
    files.add(&[("/t/src/pages/Later.tsx", "")]);
    assert_eq!(
        files.resolve("/t/src/pages/Later.tsx", "@/Button"),
        some("/t/src/Button.tsx")
    );
}

#[test]
fn a_project_has_the_files_of_a_directory_that_is_moved_there_later() {
    let files = listed();
    files.add(&[("/t/outside/deep/a.tsx", "")]);
    assert_eq!(files.resolve("/t/src/Page.tsx", "@/Button"), some("/t/src/Button.tsx"));
    files.rename("/t/outside", "/t/src/inside");
    assert_eq!(
        files.resolve("/t/src/inside/deep/a.tsx", "@/Button"),
        some("/t/src/Button.tsx")
    );
}

#[test]
fn a_file_that_the_patterns_do_not_have_is_not_looked_for() {
    let files = listed();
    files.add(&[("/t/test/a.tsx", ""), ("/t/test/b.tsx", "")]);
    assert_eq!(files.resolve("/t/src/Page.tsx", "@/Button"), some("/t/src/Button.tsx"));
    for importer in ["/t/test/a.tsx", "/t/test/b.tsx"] {
        assert_eq!(files.resolve(importer, "@/Button"), None);
        let question = format!("is_file {importer}");
        assert!(!files.asked.borrow().contains(&question));
    }
}

#[test]
fn a_panic_of_the_file_system_is_not_taken_for_a_file_that_is_not_there() {
    let files = vue_relative();
    files.panic_from_now();
    let find = AssertUnwindSafe(|| files.resolve("/f/vue-relative/importer.tsx", "./Button.vue"));
    assert!(catch_unwind(find).is_err());
}

#[test]
fn a_result_has_the_separator_of_a_url() {
    let files = Files::of_windows(&[("C:/foo/bar/baz.tsx", ""), ("C:/foo/a.tsx", "")]);
    for importer in [r"C:\foo\a.tsx", "C:/foo/a.tsx"] {
        assert_eq!(files.resolve(importer, "./bar/baz.tsx"), some("C:/foo/bar/baz.tsx"));
    }
}
