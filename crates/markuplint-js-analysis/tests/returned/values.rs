use super::{returned, returned_by};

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
    assert_eq!(
        returned("function A() { let i = 0; i++; if (i === 0) { return <a />; } return <button />; }"),
        ["<button>"]
    );
    assert_eq!(
        returned("function A(p) { let on; on = false; while (p.f()); if (on) return <a />; return <button />; }"),
        ["<button>"]
    );
}

#[test]
fn keeps_both_branches_when_a_variable_can_have_two_values() {
    for (first, second, test) in [
        ("1", "2", "x === 1"),
        ("0", "-0", "1 / x > 0"),
        ("null", "undefined", "x === null"),
        ("0", "p.b", "x"),
    ] {
        assert_eq!(
            returned(&format!(
                "function A(p) {{ let x = {first}; if (p.a) x = {second}; if ({test}) return <a />; return <b />; }}"
            )),
            ["<a>", "<b>"],
            "{first}, {second}"
        );
    }
}

#[test]
fn leaves_out_the_branch_of_a_conditional_expression_that_a_constant_never_takes() {
    assert_eq!(returned("const A = () => false ? <a /> : <button />;"), ["<button>"]);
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
    assert_eq!(
        returned("function A({ ...rest }) { return <input {...rest} />; }"),
        ["<input ...rest(param0 without )>"]
    );
    assert_eq!(
        returned("function A(props) { let a, b, rest; ({ a, x: b, ...rest } = props); return <input {...rest} />; }"),
        ["<input ...rest(param0 without a,x)>"]
    );
}

/// The names are those that the pattern reads when JavaScript runs it.
#[test]
fn has_the_name_that_a_key_is() {
    for (key, name) in [
        ("label", "label"),
        ("'a-b'", "a-b"),
        ("['a-b']", "a-b"),
        ("1.50", "1.5"),
        ("0x10", "16"),
        ("1e21", "1e+21"),
        ("0.1e-6", "1e-7"),
        ("100000000000000000000", "100000000000000000000"),
        ("0x10n", "16"),
    ] {
        assert_eq!(
            returned(&format!("function A({{ {key}: x }}) {{ return x; }}")),
            [format!("param0.{name}")],
            "{key}"
        );
    }
}

#[test]
fn does_not_say_what_a_rest_has_after_a_computed_key() {
    for source in [
        "function A({ k }, { [k]: v, ...rest }) { return <input {...rest} />; }",
        "function A(props) { const { [props.k]: v, ...rest } = props; return <input {...rest} />; }",
        "function A(props) { let v, rest; ({ [props.k]: v, ...rest } = props); return <input {...rest} />; }",
    ] {
        assert_eq!(returned(source), ["<input ...?>"], "{source}");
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
    assert_eq!(
        returned("function A(props) { let x = <i />; ({ x = 'a' } = props); return x; }"),
        ["'a'", "param0.x"]
    );
}

#[test]
fn keeps_the_value_of_a_constant_that_is_assigned() {
    for assignment in [
        "x = <b />;",
        "x++;",
        "x += 1;",
        "[x] = [<b />];",
        "({ x } = { x: <b /> });",
        "for (x of [<b />]) {}",
    ] {
        assert_eq!(
            returned(&format!(
                "function A() {{ const x = <a />; try {{ {assignment} }} catch {{}} return x; }}"
            )),
            ["<a>"],
            "{assignment}"
        );
    }
    // The name that a function expression has inside is one too
    assert_eq!(
        returned("const A = function B() { try { B = <a />; } catch {} return B; };"),
        ["?"]
    );
}

#[test]
fn does_not_guess_an_element_of_a_list() {
    assert_eq!(returned("function A({ xs }) { const [x] = xs; return x; }"), ["?"]);
    assert_eq!(returned("function A(...args) { return args; }"), ["?"]);
    for source in [
        "function A(...[x = <a />]) { return x; }",
        "function A({ xs }) { const [, ...[x = <a />]] = xs; return x; }",
        "function A({ xs }) { let x; [, ...[x = <a />]] = xs; return x; }",
    ] {
        assert_eq!(returned(source), ["<a>", "?"], "{source}");
    }
}

#[test]
fn does_not_say_the_value_of_a_number_or_of_half_a_character() {
    assert_eq!(returned("const A = () => <td colSpan={2} />;"), ["<td colSpan=?>"]);
    assert_eq!(returned("const A = () => <p title={'\\uD800'} />;"), ["<p title=?>"]);
    assert_eq!(
        returned("const A = () => <p title='&#xD800;'>&#xD800;</p>;"),
        ["<p title=?>[?]"]
    );
}

#[test]
fn leaves_out_a_case_of_a_switch_that_never_runs() {
    assert_eq!(
        returned("function A() { switch ('a') { case 'a': return <h1 />; default: return <h2 />; } }"),
        ["<h1>"]
    );
}

#[test]
fn analyses_each_function_by_itself() {
    let source =
        "function A() { const B = () => <b />; function C() { return <i />; } return <p />; } const D = () => <a />;";
    let expected = [
        (&source[..source.len() - " const D = () => <a />;".len()], "<p>"),
        ("() => <b />", "<b>"),
        ("function C() { return <i />; }", "<i>"),
        ("() => <a />", "<a>"),
    ];
    assert_eq!(
        returned_by(source, usize::MAX),
        expected.map(|(text, origin)| (text.to_owned(), vec![origin.to_owned()]))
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
fn has_the_list_that_is_spread_into_children() {
    assert_eq!(
        returned("const A = props => <p>a{...props.x}<b /></p>;"),
        ["<p>['a'][param0.x][<b>]"]
    );
}

#[test]
fn does_not_guess_a_property_of_an_object_that_is_written_to() {
    for write in [
        "props.node = <b />;",
        "props['node'] = <b />;",
        "delete props.node;",
        "delete props?.node;",
        "props.node += 'x';",
        "props.node++;",
        "({ a: props.node } = other);",
        "[props.node] = other;",
        "const p = props; p.node = <b />;",
        "let p = other; if (p.x) { p = props; } p.node = <b />;",
        "const f = () => { props.node = <b />; }; f();",
        "const f = () => () => { const p = props; p.node = <b />; }; f()();",
        // There can be another way to the object
        "const a = [props]; a[0].node = <b />;",
        "props[props.k].node = <b />;",
        "delete other.node;",
    ] {
        assert_eq!(
            returned(&format!("function A(props) {{ {write} return props.node; }}")),
            ["?"],
            "{write}"
        );
    }
    for write in [
        "props[props.k] = <b />;",
        "delete props[props.k];",
        "delete props?.[props.k];",
    ] {
        assert_eq!(
            returned(&format!("function A(props) {{ {write} return props.node; }}")),
            ["?.node"],
            "{write}"
        );
    }
}

#[test]
fn does_not_take_a_read_of_an_object_for_a_write_to_it() {
    for read in [
        "props.f();",
        "props?.f();",
        "props?.f!();",
        "props.f?.();",
        "props?.a!.b;",
        "typeof props?.a;",
        "delete props.a.b;",
        "delete props?.a.b;",
        "const { a } = props;",
    ] {
        assert_eq!(
            returned(&format!("function A(props) {{ {read} return props.node; }}")),
            ["param0.node"],
            "{read}"
        );
    }
    assert_eq!(
        returned("function A(props) { return props?.a!.b; }"),
        ["param0.a.b", "undefined"]
    );
}

#[test]
fn does_not_guess_what_a_spread_has_after_a_write() {
    assert_eq!(
        returned("function A(props) { Object.assign(props, a); return <input {...props} />; }"),
        ["<input ...?>"]
    );
    assert_eq!(
        returned("function A(props) { props.type = 'button'; return <input {...props} />; }"),
        ["<input ...?>"]
    );
    assert_eq!(
        returned("function A({ label, ...rest }) { rest.type = 'button'; return <input {...rest} title={label} />; }"),
        ["<input ...{...?} title=param0.label>"]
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
        assert_eq!(returned(source), ["?"], "{source}");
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
