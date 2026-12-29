//! The code of the components that the specs of the template scanner of `packages/@markuplint/pretenders` have: what it
//! takes from the functions here is held at this level too.

use markuplint_template_code::{
    Framework::{Astro, Svelte, Vue},
    Language, read_script,
};

use super::{called, declared, interpolation, rendered, script, units, value};

#[test]
fn astro_a_root_in_a_condition() {
    // `{a ? <ul/> : <ul/>}`, `{Astro.slots.has("default") ? <slot/> : <p/>}`
    assert_eq!(rendered("a ? □ : □"), "0 1");
    assert_eq!(rendered(r#"Astro.slots.has("default") ? □ : □"#), "0 1");
    assert_eq!(value(r#"Astro.slots.has("default") ? □ : □"#), "(#0|#1)");
    assert_eq!(rendered("a && □"), "0");
}

#[test]
fn astro_a_root_in_a_loop() {
    for code in [
        "a.map(b => □)",
        "a.map(function (b) { return □; })",
        "a.map(b => (() => □)())",
    ] {
        assert_eq!(rendered(code), "0*", "{code}");
        assert_eq!(value(code), "{#0}*", "{code}");
        assert_eq!(declared(code), "b", "{code}");
    }
}

#[test]
fn astro_a_root_in_code_that_renders_it_once() {
    for code in ["(() => □)()", "a || □", "a ?? □", "(a, □)"] {
        assert_eq!(rendered(code), "0", "{code}");
    }
}

#[test]
fn a_comment_is_no_root_and_a_value_is_one() {
    assert_eq!(value("/* a */"), "-");
    assert_eq!(value("a"), "?");
}

#[test]
fn a_literal_is_the_text_that_it_renders() {
    for framework in [Vue, Svelte] {
        for (code, expected) in [("'b'", "\"b\""), ("`c`", "\"c\""), ("null", "-"), ("1", "\"1\"")] {
            assert_eq!(interpolation(framework, code), expected, "{code}");
            assert_eq!(value(code), expected, "{code}");
        }
    }
    assert_eq!(interpolation(Svelte, "'a', 'b'"), "\"b\"");
    assert_eq!(value("'a', 'b'"), "\"b\"");
}

#[test]
fn what_the_template_does_not_tell_is_unknown() {
    for code in [" a ", " a ? 'b' : 'c' ", " false ", " 'a', 'b' ", " summary "] {
        assert_eq!(interpolation(Vue, code), "?", "{code}");
    }
    for code in ["a", "true"] {
        assert_eq!(interpolation(Svelte, code), "?", "{code}");
    }
    assert_eq!(value("a"), "?");
}

#[test]
fn astro_a_boolean_renders_nothing() {
    for code in ["true", "false", "undefined"] {
        assert_eq!(value(code), "-", "{code}");
    }
}

#[test]
fn astro_what_a_condition_passes_to_a_slot() {
    assert_eq!(value("a && □"), "(#0|-)");
    assert_eq!(value("a ? □ : □"), "(#0|#1)");
    assert_eq!(value("b(□)"), "?#0");
}

#[test]
fn svelte_where_the_children_are() {
    let props = script(
        Svelte,
        "const props = $props(); let { children, children: body } = $props();",
    );
    assert_eq!(called("children()"), "children");
    assert_eq!(called("children?.()"), "children");
    assert_eq!(called("(a ? children : children)?.()"), "children children");
    assert_eq!(called("props.children()"), "props.children");
    assert!(props.objects.contains(&"props".to_owned()));
    for name in ["children", "body"] {
        let (_, prop) = props.names.iter().find(|(known, _)| known == name).unwrap();
        assert_eq!((prop.prop.as_str(), prop.has_default), ("children", false));
    }
}

#[test]
fn svelte_what_is_not_the_children() {
    let props = script(Svelte, "const children = a;");
    assert_eq!((props.names.len(), props.others), (0, vec!["children".to_owned()]));
    let props = script(Svelte, "let { children: é } = $props();");
    assert_eq!(props.names[0].0, "é");
    assert_eq!(called("é()"), "é");
    assert_eq!(called("children()()"), "?");
    assert_eq!(called("props.children.a()"), "?");
    assert_eq!(called("a.children()"), "a.children");
    assert!(!script(Svelte, "").objects.contains(&"a".to_owned()));
}

#[test]
fn svelte_the_children_with_a_default() {
    let props = script(Svelte, "let { children = a } = $props();");
    assert!(props.names[0].1.has_default);
    assert_eq!(props.locals, []);
}

#[test]
fn astro_a_name_that_the_code_declares() {
    for (code, expected) in [
        ("a.map(label => □)", "label"),
        ("a.map(({ label }) => □)", "label"),
        ("a.map(b => { const label = b; return □; })", "b label"),
        ("(label => □)(a)", "label"),
        ("a.map(rest => □)", "rest"),
        ("href && □", ""),
    ] {
        assert_eq!(declared(code), expected, "{code}");
    }
    assert_eq!(rendered("(label => □)(a)"), "0");
}

#[test]
fn vue_the_props_that_are_no_attributes() {
    let declared = |source: &str| script(Vue, source).declared;
    let names = |names: &[&str]| Some(names.iter().map(|name| (*name).to_owned()).collect::<Vec<_>>());
    assert_eq!(
        declared("defineProps(['myLabel', 'max-size']); defineModel();"),
        names(&["myLabel", "max-size", "modelValue"])
    );
    assert_eq!(declared("defineProps<Props>();"), None);
    // The Options API is not read: the scanner looks for it in the source
    assert_eq!(declared("export default { props: ['label'] };"), names(&[]));
    assert_eq!(declared("defineOptions({ inheritAttrs: false });"), names(&[]));
    assert_eq!(
        declared("\ndefineProps(['label', 'size'])\n"),
        names(&["label", "size"])
    );
    assert_eq!(
        declared("\nconst props = defineProps<{ label: string }>()\n"),
        names(&["label"])
    );
}

#[test]
fn vue_props_after_jsx() {
    for jsx in [
        "<ul>{[1].map(i => <li key={i}>{i}</li>)}</ul>",
        "<><a href=\"#\">{[1].map(i => <b key={i}>{i}</b>)}</a></>",
    ] {
        let source = units(&format!(
            "\nconst render = () => {jsx}\n\ndefineProps(['label', 'size'])\n"
        ));
        let props = read_script(Vue, &source, Language::Jsx);
        assert_eq!(props.declared, Some(vec!["label".to_owned(), "size".to_owned()]));
        assert_eq!(props.others, ["render"]);
    }
}

#[test]
fn the_rest_of_the_props_leaves_out_what_is_taken() {
    for (framework, source, rest, omitted) in [
        (
            Svelte,
            "let { label, size = 'm', ...rest } = $props();",
            "rest",
            ["label", "size"],
        ),
        (
            Svelte,
            "export let label;\nexport let size = 'm';",
            "$$restProps",
            ["label", "size"],
        ),
        (
            Astro,
            "const { label, size = 'm', ...rest } = Astro.props;",
            "rest",
            ["label", "size"],
        ),
        (Svelte, "let { a, b: c, ...rest } = $props();", "rest", ["a", "b"]),
        (Astro, "const { a, b: c, ...rest } = Astro.props;", "rest", ["a", "b"]),
    ] {
        let props = script(framework, source);
        let (_, names) = props.omitted.iter().find(|(name, _)| name == rest).unwrap();
        assert_eq!(names.as_deref().unwrap(), omitted, "{source}");
        assert!(props.rests.contains(&rest.to_owned()), "{source}");
    }
    let props = script(Svelte, "let { label } = $props(); const extra = { id: 'a' };");
    assert!(!props.rests.contains(&"extra".to_owned()));
    assert_eq!(props.others, ["extra"]);
    let props = script(Astro, "const props = Astro.props;");
    assert_eq!(props.objects, ["Astro.props", "props"]);
}

#[test]
fn a_component_whose_name_the_file_declares() {
    for (framework, source, others, imported, names) in [
        (Vue, "const Icon = icons[kind]", vec!["Icon"], vec![], vec![]),
        (Vue, "const { icon } = icons", vec!["icon"], vec![], vec![]),
        (
            Vue,
            r#"const { Icon } = defineProps(["Icon"])"#,
            vec![],
            vec![],
            vec!["Icon"],
        ),
        (Svelte, "let { icon: Icon } = $props()", vec![], vec![], vec!["Icon"]),
        (
            Astro,
            "const { icon: Icon } = Astro.props",
            vec![],
            vec![],
            vec!["Icon"],
        ),
        (
            Vue,
            "import Icon from './Icon.vue'; defineProps(['icon'])",
            vec!["Icon"],
            vec!["Icon"],
            vec!["icon"],
        ),
        (
            Vue,
            "const Icon = defineAsyncComponent(() => import('./Icon.vue'))",
            vec!["Icon"],
            vec![],
            vec![],
        ),
        (
            Svelte,
            "import Icon from './Icon.svelte'",
            vec!["Icon"],
            vec!["Icon"],
            vec![],
        ),
    ] {
        let props = script(framework, source);
        assert_eq!(props.others, others, "{source}");
        assert_eq!(props.imported, imported, "{source}");
        let found: Vec<_> = props.names.iter().map(|(name, _)| name.as_str()).collect();
        assert_eq!(found, names, "{source}");
    }
}
