//! What an expression of a template renders, told by its form.

use markuplint_template_code::{
    Framework::{Astro, Svelte, Vue},
    Node, read_expression,
};

use super::{declared, expression, interpolation, rendered, units, value};

#[test]
fn a_literal_is_the_text_that_it_renders() {
    for (code, expected) in [
        ("'b'", "b"),
        ("`c`", "c"),
        ("1", "1"),
        ("1.0", "1"),
        (".5", "0.5"),
        ("0x10", "16"),
        ("1_000", "1000"),
        ("1e21", "1e+21"),
        ("1E400", "Infinity"),
        (r"'\u{1F600}\x41'", "\u{1F600}A"),
        ("`a\r\nb`", "a\nb"),
    ] {
        assert_eq!(value(code), format!("{expected:?}"), "{code}");
    }
}

#[test]
fn a_surrogate_without_its_other_half_is_kept() {
    assert_eq!(expression(r"'\ud800'").nodes, [Node::Text(vec![0xD800])]);
    assert_eq!(
        expression(r"['\ud83d', '\ude00']").nodes,
        [Node::Text(vec![0xD83D, 0xDE00])]
    );
}

#[test]
fn what_is_rendered_as_nothing() {
    for code in [
        "",
        " ",
        "/* a */",
        "// a",
        "null",
        "true",
        "false",
        "undefined",
        "''",
        "``",
        "[]",
        "[, null]",
        "(null)!",
        "a,,",
    ] {
        assert_eq!(value(code), "-", "{code}");
    }
}

#[test]
fn what_the_code_does_not_tell_is_unknown() {
    for code in [
        "a",
        "a.b",
        "a()",
        "-1",
        "1n",
        "1 + 1",
        "void 0",
        "/a/",
        "{}",
        "...a",
        "a`b`",
        "<a>'b'",
        "new A('b')",
        "await 'b'",
        "() => 'b'",
        "a = 'b'",
        "import('b')",
        "async",
    ] {
        assert_eq!(value(code), "?", "{code}");
    }
}

#[test]
fn wrappers_say_nothing() {
    for code in ["(□)", "□!", "(□ as a)", "(□ satisfies a)!", "((□)! as a)"] {
        assert_eq!(value(code), "#0", "{code}");
    }
}

#[test]
fn a_condition_is_one_of_its_branches() {
    for (code, expected) in [
        ("a ? □ : □", "(#0|#1)"),
        ("a ? □ : b ? □ : null", "(#0|(#1|-))"),
        ("a && □", "(#0|-)"),
        ("□ && a", "(?|-)"),
        ("a || □", "(?|#0)"),
        ("a ?? □", "(?|#0)"),
        ("a || b && □", "(?|(#0|-))"),
        ("(a, □)", "#0"),
        ("a, □", "#0"),
        ("(a, (b, 'c'))", "\"c\""),
    ] {
        assert_eq!(value(code), expected, "{code}");
    }
}

#[test]
fn a_list_has_its_texts_put_together() {
    for (code, expected) in [
        ("['a', 'b', □, ['c', , null, 'd']]", "[\"ab\" #0 \"cd\"]"),
        ("['a', (b, 'c')]", "\"ac\""),
        ("[...a, □]", "[? #0]"),
        ("[...[□]]", "?#0"),
        ("[a && 'b', 'c']", "[(\"b\"|-) \"c\"]"),
    ] {
        assert_eq!(value(code), expected, "{code}");
    }
}

#[test]
fn a_string_that_is_put_together() {
    for (code, expected) in [
        ("`a${'b'}c${1}`", "\"abc1\""),
        ("`a${b}c`", "[\"a\" ? \"c\"]"),
        ("`a${null}`", "[\"a\" ?]"),
        ("`a${true}${undefined}`", "[\"a\" ? ?]"),
        ("`${a ? 'b' : 'c'}`", "(\"b\"|\"c\")"),
        ("'a' + 'b' + 1", "\"ab1\""),
        ("'a' + null", "[\"a\" ?]"),
        ("1 + 2 + 'a'", "[? \"a\"]"),
        ("1 + (2 + 'a')", "\"12a\""),
        ("a + `b`", "[? \"b\"]"),
        ("'a' + □", "[\"a\" #0]"),
        ("'a' - 'b'", "?"),
    ] {
        assert_eq!(value(code), expected, "{code}");
    }
}

#[test]
fn what_the_functions_given_to_a_call_return_is_repeated() {
    for (code, expected) in [
        ("xs.map(x => □)", "{#0}*"),
        ("xs?.map(x => □)", "{#0}*"),
        ("xs!.map((x => □) as a)", "{#0}*"),
        ("xs.map(function (x) { return □; })", "{#0}*"),
        ("xs.map(x => { return □ })", "{#0}*"),
        ("xs.map(x => { a(); })", "{-}*"),
        ("xs.map(x => { if (x) return □; })", "{(#0|-)}*"),
        ("xs.map(x => { if (x) return □; return null })", "{(#0|-)}*"),
        ("f(x => □, a, y => □)", "{#0 #1}*"),
        ("xs.map(x => ys.map(y => □))", "{{#0}*}*"),
        ("xs.map(x => □).join('')", "?#0"),
        ("f(□)", "?#0"),
        ("f(...□)", "?#0"),
        ("new A(x => □)", "?#0"),
    ] {
        assert_eq!(value(code), expected, "{code}");
    }
}

#[test]
fn a_function_that_is_called_where_it_is_written_gives_what_it_returns() {
    for (code, expected) in [
        ("(() => □)()", "#0"),
        ("(() => □)?.()", "#0"),
        ("(function () { return □ })(x => □)", "#0"),
        ("(() => {})()", "-"),
        (
            "(() => { switch (a) { case 1: return □; default: { return 'b' } } })()",
            "(#0|\"b\"|-)",
        ),
        (
            "(() => { try { return □ } catch { return □ } finally { a() } })()",
            "(#0|#1|-)",
        ),
        ("(() => { for (const a of b) return □; return })()", "(#0|-)"),
        ("(() => { if (a) return; return □ })()", "(#0|-)"),
        ("(() => { if (a) { return; } return □ })()", "(#0|-)"),
        ("(() => { const b = () => { return; }; return □ })()", "#0"),
    ] {
        assert_eq!(value(code), expected, "{code}");
    }
}

#[test]
fn what_a_function_in_a_function_returns_is_not_what_that_returns() {
    for inner in [
        "function a() { return □ }",
        "const a = () => { return □ };",
        "const a = function () { return □ };",
        "class A { b() { return □ } }",
        "a({ b() { return □ } });",
    ] {
        assert_eq!(
            value(&format!("(() => {{ {inner} return 'a'; }})()")),
            "\"a\"",
            "{inner}"
        );
    }
}

#[test]
fn unknown_code_tells_the_markup_in_it_in_the_order_of_the_code() {
    assert_eq!(value("{ a: □, b: [□], c() { return □ } }"), "?#0#1#2");
    assert_eq!(value("a ? f(□) : g(h(□), □)"), "(?#0|?#1#2)");
    // A name in a comment or a string is none
    assert_eq!(value("f(/* □ */ □ // □\n)"), "?#1");
    assert_eq!(value("f('□')"), "?");
}

#[test]
fn a_name_of_the_source_never_stands_for_markup() {
    let own = "__markup0__";
    assert_eq!(value(own), "?");
    assert_eq!(value(&format!("a ? {own} : □")), "(?|#0)");
    assert_eq!(value(&format!("f({own}, □, {own})")), "?#0");
    assert_eq!(rendered(&format!("{own} || __markup1__ || □")), "0");
    // Without anything between them, the markup and a word are one name
    assert_eq!(value("a□"), "?");
    assert_eq!(value("□0"), "?");
}

#[test]
fn the_markup_that_an_expression_renders_itself() {
    for (code, expected) in [
        ("□", "0"),
        ("a ? □ : (□)", "0 1"),
        ("a && □", "0"),
        ("□ && a", ""),
        ("□ || □", "0 1"),
        ("□ ?? □", "0 1"),
        ("(□, □)", "1"),
        ("xs.map(x => □)", "0*"),
        ("xs.map(x => { if (x) return □; return x ? □ : null })", "0* 1*"),
        ("(() => □)()", "0"),
        ("xs.map(x => (() => □)())", "0*"),
        ("(() => xs.map(x => □))()", "0*"),
        ("[□]", ""),
        ("f(□)", ""),
        ("'a' + □", ""),
        ("...□", ""),
        ("xs.map(x => □).join('')", ""),
    ] {
        assert_eq!(rendered(code), expected, "{code}");
    }
}

#[test]
fn the_names_that_the_functions_around_the_markup_declare() {
    for (code, expected) in [
        ("a", ""),
        ("xs.map(item => item.a)", ""),
        (
            "xs.map(({ a, b: c, d: { e } = f, ...g }, [h, , i]) => □)",
            "a c e g h i",
        ),
        ("xs.map((a = b, ...c) => □)", "a c"),
        (
            "xs.map(a => { const b = a; let [c] = b; for (const d of c) {} try {} catch (e) {} })",
            "",
        ),
        (
            "xs.map(a => { const b = a; let [c] = b; for (const d of c) {} try {} catch (e) {} return □ })",
            "a b c d e",
        ),
        ("xs.filter(a => a.b).map(c => d.some(e => e) && □)", "c"),
        ("a => b => { c(d => d); return □ }", "a b"),
        ("xs.map(function a(b) { function c(d) {} class e {} })", ""),
        ("xs.map(function a(b) { function c(d) {} return □ })", "b"),
        ("a(function (this: b, c: (d: e) => f, g: { [h: string]: i }) {})", ""),
        (
            "a(function (this: b, c: (d: e) => f, g: { [h: string]: i }) { return □ })",
            "this c d g h",
        ),
        ("{ a: b, c(d) {} }", ""),
        ("{ a: b, c(d) { return □ } }", "d"),
    ] {
        assert_eq!(declared(code), expected, "{code}");
    }
}

#[test]
fn an_interpolation_is_the_text_of_a_literal() {
    for (code, expected) in [
        ("'b'", "\"b\""),
        (" `c` ", "\"c\""),
        ("1", "\"1\""),
        ("(null)", "-"),
        ("", "-"),
        ("/* a */", "-"),
        ("`a${b}`", "[\"a\" ?]"),
        ("a", "?"),
        ("a ? 'b' : 'c'", "?"),
        ("'a' + 'b'", "?"),
        ("false", "?"),
        ("undefined", "?"),
        ("['a']", "?"),
        ("...a", "?"),
        ("'a',,", "?"),
        ("'a'; ", "?"),
    ] {
        for framework in [Vue, Svelte] {
            assert_eq!(interpolation(framework, code), expected, "{code}");
        }
    }
}

#[test]
fn several_expressions_are_one_value_but_for_vue() {
    assert_eq!(interpolation(Svelte, "'a', 'b'"), "\"b\"");
    assert_eq!(interpolation(Astro, "'a', 'b'"), "\"b\"");
    assert_eq!(interpolation(Vue, "'a', 'b'"), "?");
    assert_eq!(interpolation(Vue, "'a',"), "\"a\"");
}

#[test]
fn code_that_cannot_be_read_is_unknown_with_all_of_the_markup_in_it() {
    for code in [
        "a b □ □",
        "f(□, □",
        "□ □",
        "□], [□",
        "□]; [□",
        "if (a) { □ } else { □ }",
    ] {
        let read = expression(code);
        assert_eq!(value(code), "?#0#1", "{code}");
        assert_eq!(read.rendered, [], "{code}");
    }
    // Each name can be one that the code declares
    assert_eq!(declared("é.map(a$ => □ __markup0__"), "é map a$ __markup0__");
}

#[test]
fn a_surrogate_without_its_other_half_in_the_source_leaves_the_places_as_they_are() {
    let before = [units("'"), vec![0xD800], units("' ? ")].concat();
    let read = read_expression(&[&before, &units(" : "), &[]]);
    assert_eq!(super::show(&read.nodes), "(#0|#1)");
}
