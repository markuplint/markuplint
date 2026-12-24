//! What a function returns, followed through variables, branches and the props it passes on.

use markuplint_js_analysis::{Attribute, Function, Literal, Origin, Tag, Value, for_each_function};
use oxc_allocator::Allocator;
use oxc_parser::Source;
use oxc_semantic::SemanticBuilder;
use oxc_span::SourceType;

/// Writes the origins of what the first function of `source` returns, one string for each, in the order of the source.
fn returned(source: &str) -> Vec<String> {
    let allocator = Allocator::default();
    let parsed = Source::from_str(source, SourceType::tsx(), &allocator).parse();
    assert!(parsed.diagnostics.is_empty(), "{:?}", parsed.diagnostics);
    let semantic = SemanticBuilder::new()
        .with_build_nodes(true)
        .build(&parsed.program)
        .semantic;
    let mut first = None;
    for_each_function(&semantic, |_, result| {
        first.get_or_insert_with(|| match result {
            Ok(function) => function
                .returned()
                .iter()
                .map(|origin| write(function, origin))
                .collect(),
            Err(failure) => vec![failure.to_string()],
        });
    });
    first.expect("the source has a function")
}

fn write_value(function: &Function<'_>, value: Value) -> String {
    let origins = function.origins(value);
    origins
        .iter()
        .map(|origin| write(function, origin))
        .collect::<Vec<_>>()
        .join("|")
}

fn write_children(function: &Function<'_>, children: &[Value]) -> String {
    children
        .iter()
        .map(|child| ["[", &write_value(function, *child), "]"].concat())
        .collect()
}

fn write(function: &Function<'_>, origin: &Origin<'_>) -> String {
    match origin {
        Origin::Element(element) => {
            let tag = match element.tag {
                Tag::Name(name) => name.to_owned(),
                Tag::Value(value) => format!("{{{}}}", write_value(function, value)),
            };
            let attributes = element.attributes.iter().map(|attribute| match attribute {
                Attribute::Named { name, value } => format!("{name}={}", write_value(function, *value)),
                Attribute::Spread(value) => format!("...{}", write_value(function, *value)),
            });
            let opening: Vec<_> = std::iter::once(tag).chain(attributes).collect();
            format!("<{}>{}", opening.join(" "), write_children(function, &element.children))
        }
        Origin::Fragment(children) => format!("<>{}", write_children(function, children)),
        Origin::Param(index) => format!("param{index}"),
        Origin::Property { object, name } => format!("{}.{name}", write_value(function, *object)),
        Origin::Rest { object, taken } => {
            format!("rest({} without {})", write_value(function, *object), taken.join(","))
        }
        Origin::Literal(Literal::String(text)) => format!("'{text}'"),
        Origin::Literal(literal) => format!("{literal:?}").to_lowercase(),
        Origin::Unknown => "?".to_owned(),
    }
}

#[test]
fn follows_a_variable_to_the_element() {
    assert_eq!(
        returned("function A() { const node = <button />; return node; }"),
        ["<button>"]
    );
    assert_eq!(
        returned("function A() { const a = <button />; const b = a; let c; c = b; return c; }"),
        ["<button>"]
    );
}

#[test]
fn keeps_every_branch_apart_when_the_tag_is_the_same() {
    assert_eq!(
        returned(
            "function A({ x }) { let node; if (x) node = <button type='submit' />; else node = <button />; return node; }"
        ),
        ["<button type='submit'>", "<button>"],
    );
    assert_eq!(
        returned("const A = ({ x }) => x ? <a href='/' /> : <a />;"),
        ["<a href='/'>", "<a>"]
    );
}

#[test]
fn has_the_initial_value_of_a_variable_that_a_branch_leaves_alone() {
    assert_eq!(
        returned("function A({ x }) { let node = null; if (x) { node = <p />; } return node; }"),
        ["<p>", "null"]
    );
    assert_eq!(
        returned("function A({ x }) { let node; if (x) { node = <p />; } return node; }"),
        ["<p>", "undefined"]
    );
}

#[test]
fn reads_each_return_statement() {
    assert_eq!(
        returned(
            "function A({ v }) { switch (v) { case 'a': return <h1 />; case 'b': return <h2 />; default: return null; } }"
        ),
        ["<h1>", "<h2>", "null"],
    );
    assert_eq!(
        returned("function A({ x }) { if (x) return <p />; }"),
        ["<p>", "undefined"]
    );
}

#[test]
fn leaves_out_a_branch_that_never_runs() {
    assert_eq!(
        returned("function A() { if (false) return <a />; return <button />; }"),
        ["<button>"]
    );
    assert_eq!(
        returned("function A() { const on = 1 > 2; if (on) { return <a />; } return <button />; }"),
        ["<button>"]
    );
}

#[test]
fn keeps_both_branches_of_a_conditional_expression_with_a_constant() {
    assert_eq!(
        returned("const A = () => false ? <a /> : <button />;"),
        ["<a>", "<button>"]
    );
}

#[test]
fn follows_a_prop_to_the_attribute_and_the_child() {
    assert_eq!(
        returned(
            "function A(props) { const label = props.label; return <button aria-label={label}>{props.children}</button>; }"
        ),
        ["<button aria-label=param0.label>[param0.children]"],
    );
    assert_eq!(
        returned("function A({ label: name, children }) { return <button aria-label={name}>{children}</button>; }"),
        ["<button aria-label=param0.label>[param0.children]"],
    );
}

#[test]
fn has_both_the_prop_and_its_default() {
    assert_eq!(
        returned("function A({ type = 'button' }) { return <button type={type} />; }"),
        ["<button type='button'|param0.type>"]
    );
    assert_eq!(
        returned("function A(props) { const { as: Tag = 'a', ...rest } = props; return <Tag {...rest} />; }"),
        ["<{'a'|param0.as} ...rest(param0 without as)>"],
    );
}

#[test]
fn follows_a_spread_to_the_props() {
    assert_eq!(
        returned("function A(props) { return <input {...props} />; }"),
        ["<input ...param0>"]
    );
    assert_eq!(
        returned(
            "function A({ label, 'data-x': x, ...rest }) { const p = rest; return <input {...p} title={label} />; }"
        ),
        ["<input ...rest(param0 without label,data-x) title=param0.label>"],
    );
}

#[test]
fn does_not_support_a_computed_key_in_a_pattern() {
    for source in [
        "function A({ k }, { [k]: v, ...rest }) { return <input {...rest} />; }",
        "function A(props) { const { [props.k]: v, ...rest } = props; return <input {...rest} />; }",
        "function A(props) { let v, rest; ({ [props.k]: v, ...rest } = props); return <input {...rest} />; }",
    ] {
        let result = returned(source);
        assert!(result[0].starts_with("unsupported: "), "{result:?}");
    }
}

#[test]
fn has_both_sides_of_a_logical_expression() {
    assert_eq!(returned("const A = ({ x }) => x && <p />;"), ["param0.x", "<p>"]);
    assert_eq!(returned("const A = ({ x }) => x || <p />;"), ["param0.x", "<p>"]);
    assert_eq!(returned("const A = ({ x }) => x ?? <p />;"), ["param0.x", "<p>"]);
}

#[test]
fn has_what_a_variable_can_be_after_a_try() {
    assert_eq!(
        returned("function A({ f }) { let x = <i />; try { x = f(<b />); x = <b />; } catch { return x; } return x; }"),
        ["<b>", "?", "<i>"]
    );
}

#[test]
fn follows_a_variable_that_a_pattern_assigns() {
    assert_eq!(
        returned("function A(props) { let x = <i />; ({ x } = props); return x; }"),
        ["param0.x"]
    );
}

#[test]
fn does_not_guess_an_element_of_a_list() {
    assert_eq!(returned("function A({ xs }) { const [x] = xs; return x; }"), ["?"]);
    assert_eq!(returned("function A(...args) { return args; }"), ["?"]);
}

#[test]
fn does_not_say_the_value_of_a_number_or_of_half_a_character() {
    assert_eq!(returned("const A = () => <td colSpan={2} />;"), ["<td colSpan=?>"]);
    assert_eq!(returned("const A = () => <p title={'\\uD800'} />;"), ["<p title=?>"]);
}

#[test]
fn keeps_every_case_of_a_switch_with_a_constant() {
    assert_eq!(
        returned("function A() { switch ('a') { case 'a': return <h1 />; default: return <h2 />; } }"),
        ["<h1>", "<h2>"]
    );
}

#[test]
fn visits_the_nested_functions_in_the_order_of_the_source() {
    let source =
        "function A() { const B = () => <b />; function C() { return <i />; } return <p />; } const D = () => <a />;";
    let allocator = Allocator::default();
    let parsed = Source::from_str(source, SourceType::tsx(), &allocator).parse();
    let semantic = SemanticBuilder::new()
        .with_build_nodes(true)
        .build(&parsed.program)
        .semantic;
    let mut visited = vec![];
    for_each_function(&semantic, |span, result| {
        let function = result.expect("each function is supported");
        let origins: Vec<_> = function
            .returned()
            .iter()
            .map(|origin| write(function, origin))
            .collect();
        visited.push((span.source_text(source).to_owned(), origins.concat()));
    });
    let expected = [
        (&source[..source.len() - " const D = () => <a />;".len()], "<p>"),
        ("() => <b />", "<b>"),
        ("function C() { return <i />; }", "<i>"),
        ("() => <a />", "<a>"),
    ];
    assert_eq!(
        visited,
        expected.map(|(text, origin)| (text.to_owned(), origin.to_owned()))
    );
}

#[test]
fn sees_through_the_types_of_typescript() {
    assert_eq!(
        returned(
            "function A<T>({ a }: { a: T }) { const v = a as unknown as string; return <b title={v!} /> satisfies X; }"
        ),
        ["<b title=param0.a>"],
    );
}

#[test]
fn has_the_children_of_a_fragment() {
    assert_eq!(
        returned("const A = props => <><i />{props.x}</>;"),
        ["<>[<i>][param0.x]"]
    );
}

#[test]
fn does_not_guess_a_variable_that_a_closure_writes() {
    assert_eq!(
        returned("function A() { let x = <i />; const f = () => { x = <b />; }; f(); return x; }"),
        ["?"]
    );
}

#[test]
fn does_not_guess_a_property_of_an_object_that_is_written_to() {
    for write in [
        "props.node = <b />;",
        "props['node'] = <b />;",
        "props[props.k] = <b />;",
        "delete props.node;",
        "delete props[props.k];",
        "props.node += 'x';",
        "props.node++;",
        "({ a: props.node } = other);",
        "[props.node] = other;",
        "const p = props; p.node = <b />;",
        "let p = other; if (p.x) { p = props; } p.node = <b />;",
        "const f = () => { props.node = <b />; }; f();",
        "const f = () => () => { const p = props; p.node = <b />; }; f()();",
    ] {
        assert_eq!(
            returned(&format!("function A(props) {{ {write} return props.node; }}")),
            ["?.node"],
            "{write}"
        );
    }
}

#[test]
fn does_not_guess_what_a_spread_has_after_a_write() {
    assert_eq!(
        returned("function A(props) { props.type = 'button'; return <input {...props} />; }"),
        ["<input ...?>"]
    );
    assert_eq!(
        returned("function A({ label, ...rest }) { rest.type = 'button'; return <input {...rest} title={label} />; }"),
        ["<input ...? title=param0.label>"]
    );
}

#[test]
fn keeps_what_a_write_to_an_object_in_the_props_leaves_alone() {
    assert_eq!(
        returned(
            "function A(props) { props.style.color = 'red'; return <b {...props} style={props.style} title={props.label} />; }"
        ),
        ["<b ...param0 style=? title=param0.label>"]
    );
    assert_eq!(
        returned(
            "function A({ boxRef, label }) { useEffect(() => { boxRef.current = 1; }); return <b title={label} />; }"
        ),
        ["<b title=param0.label>"]
    );
}

#[test]
fn does_not_take_a_generator_for_a_function_that_returns_markup() {
    for source in [
        "function* A() { return <p />; }",
        "async function* A() { return <p />; }",
        "function* A() { yield <p />; }",
    ] {
        let result = returned(source);
        assert!(result[0].starts_with("unsupported: "), "{result:?}");
    }
    assert_eq!(returned("async function A() { return <p />; }"), ["<p>"]);
}

#[test]
fn does_not_guess_a_call() {
    assert_eq!(
        returned("function A({ x }) { return x ? <p /> : other(); }"),
        ["<p>", "?"]
    );
}

#[test]
fn ends_on_a_value_that_a_loop_carries() {
    assert_eq!(
        returned("function A({ n }) { let x = <i />; while (n()) { x = n() ? x : <b />; } return x; }"),
        ["<i>", "<b>"]
    );
}

#[test]
fn stays_small_when_every_variable_is_a_choice_of_the_one_before() {
    let steps: Vec<_> = (1..200)
        .map(|i| format!("const v{i} = p.c{i} ? v{} : v{};", i - 1, i - 1))
        .collect();
    let steps = steps.concat();
    assert_eq!(
        returned(&format!("function A(p) {{ const v0 = <i />; {steps} return v199; }}")),
        ["<i>"]
    );
}

#[test]
fn says_what_is_not_supported() {
    let result = returned("function A() { return <p>{this.x}</p>; }");
    assert!(result[0].starts_with("unsupported: "), "{result:?}");
}
