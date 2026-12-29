//! What the script of a component says of its props.

use markuplint_template_code::{
    Framework::{self, Astro, Svelte, Vue},
    Language, PropName, ScriptProps, read_script,
};

use super::{script, units};

type Pair = (&'static str, &'static str);

#[track_caller]
fn assert_locals(props: &ScriptProps, expected: &[Pair]) {
    let locals: Vec<_> = (props.locals.iter())
        .map(|(name, prop)| (name.as_str(), prop.as_str()))
        .collect();
    assert_eq!(locals, expected);
}

fn has(names: &[String], name: &str) -> bool {
    names.iter().any(|known| known == name)
}

fn names(props: &ScriptProps) -> Vec<(&str, &str, bool)> {
    let names = props.names.iter();
    names
        .map(|(name, PropName { prop, has_default })| (name.as_str(), prop.as_str(), *has_default))
        .collect()
}

/// The names, `?` when they are not told, or `-` when nothing is said of the rest.
fn omitted(props: &ScriptProps, rest: &str) -> String {
    match props.omitted.iter().find(|(name, _)| name == rest) {
        None => "-".to_owned(),
        Some((_, None)) => "?".to_owned(),
        Some((_, Some(names))) => names.join(" "),
    }
}

#[test]
fn vue_define_props_after_jsx() {
    for jsx in [
        "const render = () => <ul><li>x</li></ul>",
        "const render = () => <ul>{items.map(i => <li key={i}>{i}</li>)}</ul>",
        "const render = () => <><A /></>",
    ] {
        let source = units(&format!("{jsx}\ndefineProps<{{ label: string }}>()"));
        assert_locals(&read_script(Vue, &source, Language::Jsx), &[("label", "label")]);
    }
    let source = units("const r = () => <><A /></>\ndefineProps([\"label\"])");
    assert_locals(&read_script(Vue, &source, Language::Jsx), &[("label", "label")]);
}

#[test]
fn vue_the_array_form() {
    assert_locals(
        &script(Vue, "defineProps(['label', 'title'])"),
        &[("label", "label"), ("title", "title")],
    );
}

#[test]
fn vue_the_object_form_where_a_prop_with_a_default_is_not_trusted() {
    assert_locals(
        &script(
            Vue,
            r#"defineProps({ label: String, size: { type: Number, default: 1 }, "data-x": String })"#,
        ),
        &[("label", "label"), ("data-x", "data-x")],
    );
}

#[test]
fn vue_the_type_literal_form() {
    assert_locals(
        &script(Vue, "defineProps<{ label: string; size?: number }>()"),
        &[("label", "label"), ("size", "size")],
    );
}

#[test]
fn vue_a_type_that_is_not_a_literal_says_nothing_about_the_names() {
    assert_locals(&script(Vue, "defineProps<Props>()"), &[]);
}

#[test]
fn vue_with_defaults_a_prop_with_a_default_is_not_trusted() {
    assert_locals(
        &script(
            Vue,
            "withDefaults(defineProps<{ label?: string; size?: number }>(), { size: 1 })",
        ),
        &[("label", "label")],
    );
}

#[test]
fn vue_the_props_object() {
    let props = script(Vue, "const props = defineProps(['label'])");
    assert!(has(&props.objects, "props"));
    assert_locals(&props, &[("label", "label")]);
}

#[test]
fn vue_destructured_props() {
    let props = script(
        Vue,
        "const { label, size = 1, title: heading, ...rest } = defineProps<{ label: string; size?: number; title: string }>()",
    );
    assert_locals(&props, &[("label", "label"), ("title", "title"), ("heading", "title")]);
    assert!(has(&props.rests, "rest"));
}

#[test]
fn vue_a_name_that_the_script_declares_again_is_not_the_prop() {
    assert_locals(
        &script(Vue, "defineProps(['label', 'title']); const label = ref('x')"),
        &[("title", "title")],
    );
    assert_locals(&script(Vue, "import label from './label'; defineProps(['label'])"), &[]);
}

#[test]
fn a_script_that_is_missing_says_nothing() {
    let nothing = |framework: Framework| script(framework, "");
    assert_locals(&nothing(Vue), &[]);
    assert_eq!(nothing(Vue).declared, Some(vec![]));
    assert_eq!(nothing(Svelte).omitted, []);
    assert_eq!(nothing(Astro).rests, ["Astro.props"]);
}

#[test]
fn a_script_that_cannot_be_read_says_nothing() {
    assert_locals(&script(Vue, "<<<>>> {{{"), &[]);
    assert_eq!(script(Vue, "defineProps(['a'"), script(Vue, ""));
    // It is not known which props are exported
    assert_eq!(omitted(&script(Svelte, "export let a; ("), "$$restProps"), "?");
}

#[test]
fn svelte_export_let_where_a_prop_with_an_initial_value_is_not_trusted() {
    assert_locals(
        &script(
            Svelte,
            "export let label;\nexport let size = 1;\nexport let a, b = 'x';",
        ),
        &[("label", "label"), ("a", "a")],
    );
}

#[test]
fn svelte_props_destructured_and_the_rest() {
    let props = script(Svelte, "let { label, size = 1, ...rest } = $props();");
    assert_locals(&props, &[("label", "label")]);
    assert_eq!(props.rests, ["$$restProps", "$$props", "rest"]);
}

#[test]
fn svelte_props_as_an_object() {
    assert_eq!(script(Svelte, "let props = $props();").objects, ["$$props", "props"]);
}

#[test]
fn svelte_a_typed_destructuring() {
    assert_locals(
        &script(Svelte, "let { label }: { label: string } = $props();"),
        &[("label", "label")],
    );
}

#[test]
fn astro_props_destructured_and_the_rest() {
    let props = script(Astro, "const { label, size = 1, ...rest } = Astro.props;");
    assert_locals(&props, &[("label", "label")]);
    assert_eq!(props.rests, ["Astro.props", "rest"]);
}

#[test]
fn astro_props_as_an_object() {
    assert_eq!(
        script(Astro, "const props = Astro.props;").objects,
        ["Astro.props", "props"]
    );
}

#[test]
fn vue_the_props_that_a_component_declares() {
    for (source, expected) in [
        ("const a = 1;", Some(&[] as &[&str])),
        ("defineProps(['a', 'b'])", Some(&["a", "b"])),
        // A prop with a default included
        ("defineProps({ a: String, b: { default: 1 } })", Some(&["a", "b"])),
        (
            "const props = withDefaults(defineProps<{ a: string; b?: string }>(), { b: 1 })",
            Some(&["a", "b"]),
        ),
        ("defineProps<Props>()", None),
        ("defineProps(a)", None),
        ("defineProps([...a, 'b'])", None),
        ("defineProps({ ...a, b: String })", None),
        ("const model = defineModel()", Some(&["modelValue"])),
        ("defineModel({ required: true })", Some(&["modelValue"])),
        (
            "defineProps(['a']); const b = defineModel('b', { type: String })",
            Some(&["a", "b"]),
        ),
        ("defineModel(a)", None),
    ] {
        let expected = expected.map(|names| names.iter().map(|name| (*name).to_owned()).collect());
        assert_eq!(script(Vue, source).declared, expected, "{source}");
    }
}

#[test]
fn vue_the_name_that_a_model_is_bound_to_is_not_the_prop() {
    let props = script(Vue, "const title = defineModel('title')");
    assert_locals(&props, &[]);
    assert_eq!(names(&props), []);
    assert_eq!(props.others, ["title"]);
}

#[test]
fn what_a_rest_leaves_out() {
    for (framework, source, rest, expected) in [
        (Svelte, "let { a, b: c = 1, ...rest } = $props()", "rest", "a b"),
        (Svelte, "let { ...rest } = $props()", "rest", ""),
        (Svelte, "let { 'data-a': a, ...rest } = $props()", "rest", "data-a"),
        (Svelte, "let { [a]: b, ...rest } = $props()", "rest", "?"),
        (Svelte, "let rest = $props()", "rest", "-"),
        (
            Svelte,
            "export let a; export let b = 1; let c; export { c as class };",
            "$$restProps",
            "a b class",
        ),
        (Svelte, "let a;", "$$restProps", ""),
        (Svelte, "export let a;", "$$props", "-"),
        (Astro, "const { a, class: b, ...rest } = Astro.props", "rest", "a class"),
        (Astro, "const { a } = Astro.props", "Astro.props", "-"),
    ] {
        let props = script(framework, source);
        assert!(has(&props.rests, rest), "{source}");
        assert_eq!(omitted(&props, rest), expected, "{source}");
    }
}

#[test]
fn each_name_of_a_prop_is_told_with_whether_it_has_a_default() {
    assert_eq!(
        names(&script(Svelte, "let { children, header: top = a } = $props();")),
        [("children", "children", false), ("top", "header", true)]
    );
}

#[test]
fn a_name_that_the_script_declares_otherwise_is_no_name_of_a_prop() {
    let props = script(Svelte, "let { a } = $props(); function a() {}");
    assert_eq!(names(&props), []);
    assert_eq!(props.others, ["a"]);
}

#[test]
fn every_kind_of_declaration_gives_a_name_to_something_else() {
    let props = script(
        Astro,
        "import a, { b as c, type d } from 'a'; import * as e from 'a'; import type f from 'a'; import 'a';
        export function g() {} export default class h {} abstract class i {} declare function j(): void;
        const { k, l: [m, , ...n], ...o } = p; export const q = 1; declare let r: string;
        interface S {} type T = a; enum U {} namespace V { export const w = 1; }
        if (a) { var x = 1; } y: for (const z of a) {} return;",
    );
    assert_eq!(props.imported, ["a", "c", "d", "e", "f"]);
    assert_eq!(
        props.others,
        [
            "a", "c", "d", "e", "f", "g", "h", "i", "j", "k", "m", "n", "o", "q", "r"
        ]
    );
}

#[test]
fn the_value_can_be_wrapped_in_types_and_parentheses() {
    for (framework, source) in [
        (Astro, "const props = (Astro.props as Props)!;"),
        (Astro, "const props = Astro?.props satisfies Props;"),
        (Svelte, "const props = ($props<Props>()) as Props;"),
        (Vue, "const props = (withDefaults((defineProps(['a'])!), {}) as Props);"),
    ] {
        assert!(has(&script(framework, source).objects, "props"), "{source}");
    }
    for (framework, source) in [
        (Astro, "const props = Astro['props'];"),
        (Astro, "const props = $props();"),
        (Svelte, "const props = $props.id();"),
        (Vue, "const props = a.defineProps();"),
        (Vue, "const props = await defineProps();"),
    ] {
        assert!(!has(&script(framework, source).objects, "props"), "{source}");
    }
}

/// A name that was a prop and is one again comes after the others, as in a map of JavaScript.
#[test]
fn a_prop_that_loses_its_place_comes_last() {
    let props = script(
        Vue,
        "defineProps(['a', 'b']); const { a = 1 } = defineProps(['c']); defineProps(['a']);",
    );
    assert_locals(&props, &[("b", "b"), ("c", "c"), ("a", "a")]);
    assert_eq!(names(&props), [("a", "a", false), ("b", "b", false), ("c", "c", false)]);
}

#[test]
fn a_member_of_a_type_literal_that_has_no_name_leaves_the_props_untold() {
    for (member, is_told) in [
        ("b(): void", true),
        ("'b-c': a", true),
        ("[key: string]: a", false),
        ("(): void", false),
        ("get b(): string", false),
        ("[b]: a", false),
        ("1: a", false),
    ] {
        let props = script(Vue, &format!("defineProps<{{ a: a; {member} }}>()"));
        assert_eq!(props.declared.is_some(), is_told, "{member}");
        assert!(props.locals.contains(&("a".to_owned(), "a".to_owned())), "{member}");
    }
}
