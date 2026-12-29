//! The form that JavaScript gets the results in.

use markuplint_template_code::{
    Framework::{Svelte, Vue},
    called_to_json, nodes_to_json, read_called,
};

use super::{expression, script, units};

#[test]
fn the_props_of_a_script() {
    assert_eq!(
        script(
            Svelte,
            "import b from 'b'; let { a: c, d = 1, [e]: f, ...g } = $props();"
        )
        .to_json(),
        concat!(
            r#"{"locals":[["c","a"]],"objects":["$$props"],"rests":["$$restProps","$$props","g"],"#,
            r#""omitted":[["g",null],["$$restProps",[]]],"#,
            r#""names":[["c",{"prop":"a","hasDefault":false}],["d",{"prop":"d","hasDefault":true}]],"#,
            r#""others":["b"],"imported":["b"],"declared":null}"#
        )
    );
    assert!(script(Vue, "").to_json().ends_with(r#""declared":[]}"#));
}

#[test]
fn an_expression() {
    assert_eq!(
        expression("a ? xs.map(x => [□, 'b']) : null").to_json(),
        concat!(
            r#"{"nodes":[{"type":"markup","markup":0},{"type":"text","text":"b"},{"type":"list","nodes":[0,1]},"#,
            r#"{"type":"repeated","nodes":[2]},{"type":"nothing"},{"type":"one-of","nodes":[3,4]}],"#,
            r#""rendered":[],"declared":["x"]}"#
        )
    );
    assert_eq!(
        nodes_to_json(&expression("f(□)").nodes),
        r#"[{"type":"unknown","markups":[0]}]"#
    );
    assert!(
        expression("xs.map(x => □)")
            .to_json()
            .contains(r#""rendered":[[0,true]]"#)
    );
}

#[test]
fn a_text_with_characters_that_are_escaped() {
    assert_eq!(
        nodes_to_json(&expression(r#"'"\\\n\ud800漢'"#).nodes),
        r#"[{"type":"text","text":"\"\\\u000a\ud800漢"}]"#
    );
}

#[test]
fn a_call() {
    assert_eq!(
        called_to_json(&read_called(&units("(a ? b : c.d || e.f.g)()"))),
        r#"[["b"],["c","d"],null]"#
    );
}
