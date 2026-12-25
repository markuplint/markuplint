use super::returned;

fn branches_of(test: &str) -> Vec<String> {
    returned(&format!("function A() {{ if ({test}) return <a />; return <b />; }}"))
}

/// The values are those that JavaScript has for the expressions.
#[test]
fn has_the_value_that_an_expression_of_constants_has() {
    for (expression, value) in [
        ("1 + 2", "3"),
        ("0.1 + 0.2", "0.30000000000000004"),
        ("'a' + 'b'", "'ab'"),
        ("5 - 7", "-2"),
        ("3 * -4", "-12"),
        ("1 / 4", "0.25"),
        ("-7 % 3", "-1"),
        ("5.5 % 2", "1.5"),
        ("(-2) ** 3", "-8"),
        ("3 ** 33", "5559060566555523"),
        ("9007199254740991 ** 1", "9007199254740991"),
        ("0 ** 0", "1"),
        ("5 | 3", "7"),
        ("4294967295 | 0", "-1"),
        ("1e21 | 0", "-559939584"),
        ("6 & 3", "2"),
        ("-1 & 255", "255"),
        ("5 ^ 3", "6"),
        ("5 << 1", "10"),
        ("1 << 31", "-2147483648"),
        ("1 << 32", "1"),
        ("-9 >> 1", "-5"),
        ("8 >> 33", "4"),
        ("-1 >>> 0", "4294967295"),
        ("-1 >>> 28", "15"),
        ("-(-1)", "1"),
        ("'a\u{1f600}'.length", "3"),
        ("`a`", "'a'"),
        (
            "`${-0},${1e21},${0x10n},${true},${null},${'a'}`",
            "'0,1e+21,16,true,null,a'",
        ),
    ] {
        assert_eq!(
            branches_of(&format!("({expression}) === {value}")),
            ["<a>"],
            "{expression}"
        );
    }
}

#[test]
fn decides_a_comparison_of_constants() {
    for (test, is_true) in [
        ("1 < 2", true),
        ("2 < 2", false),
        ("2 <= 2", true),
        ("3 <= 2", false),
        ("2 > 1", true),
        ("2 > 2", false),
        ("2 >= 2", true),
        ("2 >= 3", false),
        ("0 / 0 >= 0", false),
        ("1 / -0 < 0", true),
        ("-0 === 0", true),
        ("0 / 0 === 0 / 0", false),
        ("0 / 0 == 0 / 0", false),
        ("1n === 0x1n", true),
        ("'1' === 1", false),
        ("'1' !== 1", true),
        ("'1' == 1", true),
        ("' 1e0 ' == 1", true),
        ("'' == 0", true),
        ("'a' == 0", false),
        ("true == 1", true),
        ("'1' == true", true),
        ("null == 0", false),
        ("null != false", true),
    ] {
        let expected = if is_true { "<a>" } else { "<b>" };
        assert_eq!(branches_of(test), [expected], "{test}");
    }
}

#[test]
fn decides_a_test_of_a_constant_as_javascript_does() {
    for test in [
        "true", "'0'", "-1", "1 / 0", "1n", "!0", "!''", "!null", "!(0 / 0)", "!0n",
    ] {
        assert_eq!(branches_of(test), ["<a>"], "{test}");
    }
    for test in [
        "false", "''", "``", "0", "-0", "0 / 0", "0n", "0x0n", "null", "!'0'", "!1n",
    ] {
        assert_eq!(branches_of(test), ["<b>"], "{test}");
    }
}

#[test]
fn has_the_value_of_a_constant_that_is_counted() {
    for (update, values) in [("x++", "1,2"), ("++x", "2,2"), ("x--", "1,0"), ("--x", "0,0")] {
        assert_eq!(
            returned(&format!(
                "function A() {{ let x = 1; const y = {update}; if (`${{y}},${{x}}` === '{values}') return <a />; return <b />; }}"
            )),
            ["<a>"],
            "{update}"
        );
    }
}

#[test]
fn does_not_decide_what_engines_can_have_different_values_for() {
    for test in [
        "1.1 ** 2 > 0",
        "2 ** 0.5 > 0",
        "2 ** -1 > 0",
        "3 ** 34 > 0",
        "2 ** 1024 > 0",
        "1 ** (0 / 0) > 0",
    ] {
        assert_eq!(branches_of(test), ["<a>", "<b>"], "{test}");
    }
}
