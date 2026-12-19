//! `RequiredCSP`: the cases of the `checkRequiredCSP` block of
//! `w3c/check-content-security-policy.spec.ts` (`@markuplint/types`) and more, each asserting what TS `check(value, type)` returns.

mod common;

use common::assert_keyword;
use markuplint_types::check::check;
use markuplint_types::check::types::Type;

#[test]
fn valid() {
    for value in [
        "script-src 'none'",
        "script-src 'self'; object-src 'none'; sandbox",
        "not-a-directive https://whatever.not-a-tld",
        "script-src 'none';",
        "a;;b",
        "a; ;b",
        "sandbox; script-src 'none'",
        "default-src 'self' ; img-src *",
        "script-src\t'self'\u{C}'unsafe-inline'",
        "script-src ",
        "a\t;",
        "report-urix /r",
    ] {
        assert_keyword("RequiredCSP", value, r#"{"matched":true}"#);
    }
}

#[test]
fn invalid() {
    for (value, expected) in [
        (
            "",
            r#"{"matched":false,"ref":"https://w3c.github.io/webappsec-cspee/#iframe-csp-valid-attribute-value","raw":"","offset":0,"line":1,"column":1,"reason":"empty-token","partName":null,"expects":[{"type":"format","value":"serialized Content Security Policy"}],"extra":null,"candidate":null}"#,
        ),
        (
            "script-src *\nInjected-Header: XSS!",
            r#"{"matched":false,"ref":"https://w3c.github.io/webappsec-cspee/#iframe-csp-valid-attribute-value","raw":"\n","offset":12,"line":1,"column":13,"reason":"unexpected-newline","partName":null,"expects":[{"type":"format","value":"serialized Content Security Policy"}],"extra":null,"candidate":null}"#,
        ),
        (
            "script-src 'none';\rimg-src *",
            r#"{"matched":false,"ref":"https://w3c.github.io/webappsec-cspee/#iframe-csp-valid-attribute-value","raw":"\r","offset":18,"line":1,"column":19,"reason":"unexpected-newline","partName":null,"expects":[{"type":"format","value":"serialized Content Security Policy"}],"extra":null,"candidate":null}"#,
        ),
        (
            "💩",
            r#"{"matched":false,"ref":"https://w3c.github.io/webappsec-cspee/#iframe-csp-valid-attribute-value","raw":"💩","offset":0,"line":1,"column":1,"reason":"unexpected-token","partName":"directive-name","expects":[{"type":"format","value":"serialized Content Security Policy"}],"extra":null,"candidate":null}"#,
        ),
        (
            "a😀",
            r#"{"matched":false,"ref":"https://w3c.github.io/webappsec-cspee/#iframe-csp-valid-attribute-value","raw":"😀","offset":1,"line":1,"column":2,"reason":"unexpected-token","partName":"directive-name","expects":[{"type":"format","value":"serialized Content Security Policy"}],"extra":null,"candidate":null}"#,
        ),
        (
            "a 'x'😀",
            r#"{"matched":false,"ref":"https://w3c.github.io/webappsec-cspee/#iframe-csp-valid-attribute-value","raw":"😀","offset":5,"line":1,"column":6,"reason":"unexpected-token","partName":null,"expects":[{"type":"format","value":"serialized Content Security Policy"}],"extra":null,"candidate":null}"#,
        ),
        (
            "a\u{0}",
            r#"{"matched":false,"ref":"https://w3c.github.io/webappsec-cspee/#iframe-csp-valid-attribute-value","raw":"\u0000","offset":1,"line":1,"column":2,"reason":"unexpected-token","partName":"directive-name","expects":[{"type":"format","value":"serialized Content Security Policy"}],"extra":null,"candidate":null}"#,
        ),
        (
            "a;\t",
            r#"{"matched":false,"ref":"https://w3c.github.io/webappsec-cspee/#iframe-csp-valid-attribute-value","raw":"\t","offset":2,"line":1,"column":3,"reason":"unexpected-space","partName":null,"expects":[{"type":"format","value":"serialized Content Security Policy"}],"extra":null,"candidate":null}"#,
        ),
        (
            "report-uri",
            r#"{"matched":false,"ref":"https://w3c.github.io/webappsec-cspee/#iframe-csp-valid-attribute-value","raw":"report-uri","offset":0,"line":1,"column":1,"reason":"doesnt-exist-in-enum","partName":"directive-name","expects":[{"type":"common","value":"a directive other than report-uri and report-to"}],"extra":null,"candidate":null}"#,
        ),
        (
            "script-src 'none' ☃",
            r#"{"matched":false,"ref":"https://w3c.github.io/webappsec-cspee/#iframe-csp-valid-attribute-value","raw":"☃","offset":18,"line":1,"column":19,"reason":"unexpected-token","partName":null,"expects":[{"type":"format","value":"serialized Content Security Policy"}],"extra":null,"candidate":null}"#,
        ),
        (
            "script-src\u{B}'none'",
            r#"{"matched":false,"ref":"https://w3c.github.io/webappsec-cspee/#iframe-csp-valid-attribute-value","raw":"\u000b","offset":10,"line":1,"column":11,"reason":"unexpected-token","partName":"directive-name","expects":[{"type":"format","value":"serialized Content Security Policy"}],"extra":null,"candidate":null}"#,
        ),
        (
            " ",
            r#"{"matched":false,"ref":"https://w3c.github.io/webappsec-cspee/#iframe-csp-valid-attribute-value","raw":" ","offset":0,"line":1,"column":1,"reason":"unexpected-space","partName":null,"expects":[{"type":"format","value":"serialized Content Security Policy"}],"extra":null,"candidate":null}"#,
        ),
        (
            " script-src 'none'",
            r#"{"matched":false,"ref":"https://w3c.github.io/webappsec-cspee/#iframe-csp-valid-attribute-value","raw":" ","offset":0,"line":1,"column":1,"reason":"unexpected-space","partName":null,"expects":[{"type":"format","value":"serialized Content Security Policy"}],"extra":null,"candidate":null}"#,
        ),
        (
            "script-src 'none';  ",
            r#"{"matched":false,"ref":"https://w3c.github.io/webappsec-cspee/#iframe-csp-valid-attribute-value","raw":"  ","offset":18,"line":1,"column":19,"reason":"unexpected-space","partName":null,"expects":[{"type":"format","value":"serialized Content Security Policy"}],"extra":null,"candidate":null}"#,
        ),
        (
            ";script-src",
            r#"{"matched":false,"ref":"https://w3c.github.io/webappsec-cspee/#iframe-csp-valid-attribute-value","raw":";","offset":0,"line":1,"column":1,"reason":"missing-token","partName":"directive-name","expects":[{"type":"format","value":"serialized Content Security Policy"}],"extra":null,"candidate":null}"#,
        ),
        (
            "script-src 'none', img-src *",
            r#"{"matched":false,"ref":"https://w3c.github.io/webappsec-cspee/#iframe-csp-valid-attribute-value","raw":",","offset":17,"line":1,"column":18,"reason":"unexpected-comma","partName":null,"expects":[{"type":"format","value":"serialized Content Security Policy"}],"extra":null,"candidate":null}"#,
        ),
        (
            ",script-src 'none'",
            r#"{"matched":false,"ref":"https://w3c.github.io/webappsec-cspee/#iframe-csp-valid-attribute-value","raw":",","offset":0,"line":1,"column":1,"reason":"unexpected-comma","partName":null,"expects":[{"type":"format","value":"serialized Content Security Policy"}],"extra":null,"candidate":null}"#,
        ),
        (
            "script-src'none'",
            r#"{"matched":false,"ref":"https://w3c.github.io/webappsec-cspee/#iframe-csp-valid-attribute-value","raw":"'","offset":10,"line":1,"column":11,"reason":"unexpected-token","partName":"directive-name","expects":[{"type":"format","value":"serialized Content Security Policy"}],"extra":null,"candidate":null}"#,
        ),
        (
            "report-uri /r",
            r#"{"matched":false,"ref":"https://w3c.github.io/webappsec-cspee/#iframe-csp-valid-attribute-value","raw":"report-uri","offset":0,"line":1,"column":1,"reason":"doesnt-exist-in-enum","partName":"directive-name","expects":[{"type":"common","value":"a directive other than report-uri and report-to"}],"extra":null,"candidate":null}"#,
        ),
        (
            "script-src 'none'; REPORT-TO x",
            r#"{"matched":false,"ref":"https://w3c.github.io/webappsec-cspee/#iframe-csp-valid-attribute-value","raw":"REPORT-TO","offset":19,"line":1,"column":20,"reason":"doesnt-exist-in-enum","partName":"directive-name","expects":[{"type":"common","value":"a directive other than report-uri and report-to"}],"extra":null,"candidate":null}"#,
        ),
    ] {
        assert_keyword("RequiredCSP", value, expected);
    }
}

/// The length limit: 4096 UTF-16 code units.
#[test]
fn length() {
    // TS: the first is matched, the second is out of range
    let ty = Type::Keyword("RequiredCSP".into());
    assert!(check(&format!("a {}", "b".repeat(4094)), &ty, None).is_matched());
    assert!(!check(&format!("a {}", "b".repeat(4095)), &ty, None).is_matched());
}
