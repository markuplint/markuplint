//! The cases of the judgement whether a specifier is that of a package.

use crate::memory::Files;

const IMPORTER: &str = "/t/src/Page.tsx";

fn with_config(name: &str, options: &str) -> Files {
    Files::new(&[(&format!("/t/{name}"), &format!(r#"{{ "compilerOptions": {options} }}"#))])
}

fn assert_judged(files: &Files, importer: &str, packages: &[&str], others: &[&str]) {
    for (specifiers, expected) in [(packages, true), (others, false)] {
        for specifier in specifiers {
            assert_eq!(files.is_package(importer, specifier), expected, "{specifier}");
        }
    }
}

#[test]
fn a_specifier_is_of_a_package_when_nothing_in_the_config_can_stand_for_it() {
    let packages = [
        "ui-lib",
        "ui-lib/button",
        "@org/ui",
        "@org/ui/button",
        "components/Card.vue",
    ];
    assert_judged(&with_config("tsconfig.json", "{}"), IMPORTER, &packages, &[]);
}

#[test]
fn a_specifier_is_of_a_package_without_a_config() {
    assert_judged(&Files::new(&[]), IMPORTER, &["ui-lib"], &[]);
}

#[test]
fn a_specifier_without_the_form_of_a_package_is_not_of_one() {
    let others = [
        "./a",
        "../a",
        "/abs/a",
        "@/ui/button",
        "~/ui/button",
        "#internal",
        "node:fs",
        "virtual:icons",
        "Upper/Case",
        "",
        "@org",
        "@org/",
        "@Org/ui",
        "_a",
        "ui-lib/a\nb",
    ];
    assert_judged(
        &with_config("tsconfig.json", "{}"),
        IMPORTER,
        &["a._~-0", "a/"],
        &others,
    );
}

#[test]
fn a_specifier_that_a_pattern_of_paths_has_is_not_of_a_package() {
    let files = with_config(
        "tsconfig.json",
        r#"{ "paths": { "widgets/*": ["./ui/*"], "shared": ["./shared"] } }"#,
    );
    assert_judged(
        &files,
        IMPORTER,
        &["ui-lib", "shared/extra"],
        &["widgets/Button.vue", "shared"],
    );
}

#[test]
fn a_pattern_of_paths_has_what_is_before_and_after_the_star() {
    let files = with_config("tsconfig.json", r#"{ "paths": { "lib-*/dist": ["./x"] } }"#);
    assert_judged(&files, IMPORTER, &["lib-core/src"], &["lib-core/dist", "lib-/dist"]);
}

#[test]
fn a_star_alone_has_every_specifier() {
    let files = with_config("tsconfig.json", r#"{ "paths": { "*": ["./types/*"] } }"#);
    assert_judged(&files, IMPORTER, &[], &["ui-lib"]);
}

#[test]
fn a_name_can_be_a_path_with_a_base_url() {
    let files = with_config("tsconfig.json", r#"{ "baseUrl": "." }"#);
    assert_judged(&files, IMPORTER, &[], &["ui-lib"]);
}

#[test]
fn a_base_url_can_come_from_the_extended_config() {
    let files = with_config("tsconfig.base.json", r#"{ "baseUrl": "." }"#);
    files.add(&[("/t/tsconfig.json", r#"{ "extends": "./tsconfig.base.json" }"#)]);
    assert_judged(&files, IMPORTER, &[], &["ui-lib"]);
}

fn with_reference() -> Files {
    Files::new(&[
        (
            "/t/tsconfig.json",
            r#"{ "files": [], "references": [{ "path": "./tsconfig.app.json" }] }"#,
        ),
        (
            "/t/tsconfig.app.json",
            r#"{
                "compilerOptions": { "composite": true, "paths": { "components/*": ["./src/*"] } },
                "include": ["src/**/*"]
            }"#,
        ),
        (IMPORTER, ""),
        ("/t/e2e/spec.tsx", ""),
    ])
}

#[test]
fn the_paths_of_the_referenced_project_are_looked_at() {
    assert_judged(&with_reference(), IMPORTER, &["ui-lib"], &["components/Button.vue"]);
}

#[test]
fn the_paths_of_each_referenced_project_are_looked_at_when_none_has_the_importer() {
    let files = with_reference();
    assert_judged(&files, "/t/e2e/spec.tsx", &["ui-lib"], &["components/Button.vue"]);
    let judged = files.resolver.is_package_specifier(&files, "/t/e2e/spec.tsx", "ui-lib");
    assert_eq!(judged.configs, ["/t/tsconfig.json", "/t/tsconfig.app.json"]);
}

#[test]
fn a_jsconfig_is_looked_at() {
    assert_judged(&with_config("jsconfig.json", "{}"), IMPORTER, &["ui-lib"], &[]);
    let files = with_config("jsconfig.json", r#"{ "paths": { "widgets/*": ["./ui/*"] } }"#);
    assert_judged(&files, IMPORTER, &[], &["widgets/Button.vue"]);
}

#[test]
fn a_specifier_that_goes_up_is_not_of_a_package() {
    let files = with_config("tsconfig.json", "{}");
    assert_judged(&files, IMPORTER, &[], &["ui-lib/../../x"]);
}

#[test]
fn the_config_of_the_judgement_is_told() {
    let files = with_config("tsconfig.json", "{}");
    let judged = files.resolver.is_package_specifier(&files, IMPORTER, "ui-lib");
    assert_eq!(judged.configs, ["/t/tsconfig.json"]);
}
