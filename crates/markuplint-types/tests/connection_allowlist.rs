//! `ConnectionAllowlist`: the cases of `w3c/check-connection-allowlist.spec.ts`
//! (`@markuplint/types`) and more, of `rfc/structured-field.ts` among them, each asserting what TS `check(value, type)` returns.

mod common;

use common::assert_keyword;
use markuplint_types::check::check;
use markuplint_types::check::types::Type;

#[test]
fn valid() {
    for value in [
        "(response-origin)",
        "(\"https://example.com/*\" response-origin);redirects=block;webrtc=block;report-to=endpoint;x=1",
        "(response-origin);webrtc=block",
        "()",
        "(response-origin;x=1)",
        "(\"https://a.example/*\";p \"b\")",
        "(response-origin);redirects=allow;webrtc=allow;report-to=e;x=\"y\";y",
        "(response-origin);redirects=\"x\";redirects=block",
        "(response-origin);redirects=blokc",
        "(), (\"https://example.com/*\")",
    ] {
        assert_keyword("ConnectionAllowlist", value, r#"{"matched":true}"#);
    }
}

#[test]
fn invalid() {
    for (value, expected) in [
        (
            "",
            r#"{"matched":false,"ref":"https://w3c.github.io/connection-allowlists/#connection-allowlist-valid-connectionallowlist-attribute-value","raw":"","offset":0,"line":1,"column":1,"reason":"empty-token","partName":null,"expects":[{"type":"format","value":"structured header list of inner lists"}],"extra":null,"candidate":null}"#,
        ),
        (
            " ",
            r#"{"matched":false,"ref":"https://w3c.github.io/connection-allowlists/#connection-allowlist-valid-connectionallowlist-attribute-value","raw":"","offset":0,"line":1,"column":1,"reason":"missing-token","partName":null,"expects":[{"type":"common","value":"an inner list"}],"extra":null,"candidate":null}"#,
        ),
        (
            "response-origin",
            r#"{"matched":false,"ref":"https://w3c.github.io/connection-allowlists/#connection-allowlist-valid-connectionallowlist-attribute-value","raw":"response-origin","offset":0,"line":1,"column":1,"reason":"unexpected-token","partName":null,"expects":[{"type":"common","value":"an inner list"}],"extra":null,"candidate":null}"#,
        ),
        (
            "(response-origin), b",
            r#"{"matched":false,"ref":"https://w3c.github.io/connection-allowlists/#connection-allowlist-valid-connectionallowlist-attribute-value","raw":"b","offset":19,"line":1,"column":20,"reason":"unexpected-token","partName":null,"expects":[{"type":"common","value":"an inner list"}],"extra":null,"candidate":null}"#,
        ),
        (
            "(https://example.com/*)",
            r#"{"matched":false,"ref":"https://w3c.github.io/connection-allowlists/#connection-allowlist-valid-connectionallowlist-attribute-value","raw":"https://example.com/*","offset":1,"line":1,"column":2,"reason":"unexpected-token","partName":null,"expects":[{"type":"common","value":"a URL pattern string or response-origin"}],"extra":null,"candidate":null}"#,
        ),
        (
            "(1)",
            r#"{"matched":false,"ref":"https://w3c.github.io/connection-allowlists/#connection-allowlist-valid-connectionallowlist-attribute-value","raw":"1","offset":1,"line":1,"column":2,"reason":"unexpected-token","partName":null,"expects":[{"type":"common","value":"a URL pattern string or response-origin"}],"extra":null,"candidate":null}"#,
        ),
        (
            "(Response-Origin)",
            r#"{"matched":false,"ref":"https://w3c.github.io/connection-allowlists/#connection-allowlist-valid-connectionallowlist-attribute-value","raw":"Response-Origin","offset":1,"line":1,"column":2,"reason":"unexpected-token","partName":null,"expects":[{"type":"common","value":"a URL pattern string or response-origin"}],"extra":null,"candidate":null}"#,
        ),
        (
            "(), b",
            r#"{"matched":false,"ref":"https://w3c.github.io/connection-allowlists/#connection-allowlist-valid-connectionallowlist-attribute-value","raw":"b","offset":4,"line":1,"column":5,"reason":"unexpected-token","partName":null,"expects":[{"type":"common","value":"an inner list"}],"extra":null,"candidate":null}"#,
        ),
        (
            "(\"é\")",
            r#"{"matched":false,"ref":"https://w3c.github.io/connection-allowlists/#connection-allowlist-valid-connectionallowlist-attribute-value","raw":"é","offset":2,"line":1,"column":3,"reason":"unexpected-token","partName":null,"expects":[{"type":"format","value":"structured header list of inner lists"}],"extra":null,"candidate":null}"#,
        ),
        (
            "(response-origin);redirects=\"block\"",
            r#"{"matched":false,"ref":"https://w3c.github.io/connection-allowlists/#connection-allowlist-valid-connectionallowlist-attribute-value","raw":"\"block\"","offset":28,"line":1,"column":29,"reason":"unexpected-token","partName":null,"expects":[{"type":"common","value":"a token"}],"extra":null,"candidate":null}"#,
        ),
        (
            "(response-origin);webrtc",
            r#"{"matched":false,"ref":"https://w3c.github.io/connection-allowlists/#connection-allowlist-valid-connectionallowlist-attribute-value","raw":"webrtc","offset":18,"line":1,"column":19,"reason":"unexpected-token","partName":null,"expects":[{"type":"common","value":"a token"}],"extra":null,"candidate":null}"#,
        ),
        (
            "(response-origin);report-to=1",
            r#"{"matched":false,"ref":"https://w3c.github.io/connection-allowlists/#connection-allowlist-valid-connectionallowlist-attribute-value","raw":"1","offset":28,"line":1,"column":29,"reason":"unexpected-token","partName":null,"expects":[{"type":"common","value":"a token"}],"extra":null,"candidate":null}"#,
        ),
        (
            "(response-origin",
            r#"{"matched":false,"ref":"https://w3c.github.io/connection-allowlists/#connection-allowlist-valid-connectionallowlist-attribute-value","raw":"","offset":16,"line":1,"column":17,"reason":"missing-token","partName":null,"expects":[{"type":"format","value":"structured header list of inner lists"}],"extra":null,"candidate":null}"#,
        ),
        (
            "(response-origin);Redirects=block",
            r#"{"matched":false,"ref":"https://w3c.github.io/connection-allowlists/#connection-allowlist-valid-connectionallowlist-attribute-value","raw":"R","offset":18,"line":1,"column":19,"reason":"unexpected-token","partName":null,"expects":[{"type":"format","value":"structured header list of inner lists"}],"extra":null,"candidate":null}"#,
        ),
        (
            "(a b",
            r#"{"matched":false,"ref":"https://w3c.github.io/connection-allowlists/#connection-allowlist-valid-connectionallowlist-attribute-value","raw":"","offset":4,"line":1,"column":5,"reason":"missing-token","partName":null,"expects":[{"type":"format","value":"structured header list of inner lists"}],"extra":null,"candidate":null}"#,
        ),
        (
            "(a)(b)",
            r#"{"matched":false,"ref":"https://w3c.github.io/connection-allowlists/#connection-allowlist-valid-connectionallowlist-attribute-value","raw":"(","offset":3,"line":1,"column":4,"reason":"unexpected-token","partName":null,"expects":[{"type":"format","value":"structured header list of inner lists"}],"extra":null,"candidate":null}"#,
        ),
        (
            "(a) (b)",
            r#"{"matched":false,"ref":"https://w3c.github.io/connection-allowlists/#connection-allowlist-valid-connectionallowlist-attribute-value","raw":"(","offset":4,"line":1,"column":5,"reason":"missing-comma","partName":null,"expects":[{"type":"format","value":"structured header list of inner lists"}],"extra":null,"candidate":null}"#,
        ),
        (
            "(a) ;x",
            r#"{"matched":false,"ref":"https://w3c.github.io/connection-allowlists/#connection-allowlist-valid-connectionallowlist-attribute-value","raw":" ","offset":3,"line":1,"column":4,"reason":"unexpected-space","partName":null,"expects":[{"type":"format","value":"structured header list of inner lists"}],"extra":null,"candidate":null}"#,
        ),
        (
            "(a),,(b)",
            r#"{"matched":false,"ref":"https://w3c.github.io/connection-allowlists/#connection-allowlist-valid-connectionallowlist-attribute-value","raw":",","offset":4,"line":1,"column":5,"reason":"unexpected-comma","partName":null,"expects":[{"type":"format","value":"structured header list of inner lists"}],"extra":null,"candidate":null}"#,
        ),
        (
            "(a),",
            r#"{"matched":false,"ref":"https://w3c.github.io/connection-allowlists/#connection-allowlist-valid-connectionallowlist-attribute-value","raw":"","offset":4,"line":1,"column":5,"reason":"missing-token","partName":null,"expects":[{"type":"format","value":"structured header list of inner lists"}],"extra":null,"candidate":null}"#,
        ),
        (
            "1.",
            r#"{"matched":false,"ref":"https://w3c.github.io/connection-allowlists/#connection-allowlist-valid-connectionallowlist-attribute-value","raw":"1.","offset":0,"line":1,"column":1,"reason":"syntax-error","partName":null,"expects":[{"type":"format","value":"structured header list of inner lists"}],"extra":null,"candidate":null}"#,
        ),
        (
            "1.2345",
            r#"{"matched":false,"ref":"https://w3c.github.io/connection-allowlists/#connection-allowlist-valid-connectionallowlist-attribute-value","raw":"1.2345","offset":0,"line":1,"column":1,"reason":"syntax-error","partName":null,"expects":[{"type":"format","value":"structured header list of inner lists"}],"extra":null,"candidate":null}"#,
        ),
        (
            "1234567890123.1",
            r#"{"matched":false,"ref":"https://w3c.github.io/connection-allowlists/#connection-allowlist-valid-connectionallowlist-attribute-value","raw":"1234567890123","offset":0,"line":1,"column":1,"reason":"syntax-error","partName":null,"expects":[{"type":"format","value":"structured header list of inner lists"}],"extra":null,"candidate":null}"#,
        ),
        (
            ":AAA=:",
            r#"{"matched":false,"ref":"https://w3c.github.io/connection-allowlists/#connection-allowlist-valid-connectionallowlist-attribute-value","raw":":AAA=:","offset":0,"line":1,"column":1,"reason":"unexpected-token","partName":null,"expects":[{"type":"common","value":"an inner list"}],"extra":null,"candidate":null}"#,
        ),
        (
            ":A:",
            r#"{"matched":false,"ref":"https://w3c.github.io/connection-allowlists/#connection-allowlist-valid-connectionallowlist-attribute-value","raw":":A:","offset":0,"line":1,"column":1,"reason":"syntax-error","partName":null,"expects":[{"type":"format","value":"structured header list of inner lists"}],"extra":null,"candidate":null}"#,
        ),
        (
            ":AA===:",
            r#"{"matched":false,"ref":"https://w3c.github.io/connection-allowlists/#connection-allowlist-valid-connectionallowlist-attribute-value","raw":":AA===:","offset":0,"line":1,"column":1,"reason":"syntax-error","partName":null,"expects":[{"type":"format","value":"structured header list of inner lists"}],"extra":null,"candidate":null}"#,
        ),
        (
            "@1.5",
            r#"{"matched":false,"ref":"https://w3c.github.io/connection-allowlists/#connection-allowlist-valid-connectionallowlist-attribute-value","raw":"@1.5","offset":0,"line":1,"column":1,"reason":"syntax-error","partName":null,"expects":[{"type":"format","value":"structured header list of inner lists"}],"extra":null,"candidate":null}"#,
        ),
        (
            "@-1",
            r#"{"matched":false,"ref":"https://w3c.github.io/connection-allowlists/#connection-allowlist-valid-connectionallowlist-attribute-value","raw":"@-1","offset":0,"line":1,"column":1,"reason":"unexpected-token","partName":null,"expects":[{"type":"common","value":"an inner list"}],"extra":null,"candidate":null}"#,
        ),
        (
            "%\"a%c3%a9\"",
            r#"{"matched":false,"ref":"https://w3c.github.io/connection-allowlists/#connection-allowlist-valid-connectionallowlist-attribute-value","raw":"%\"a%c3%a9\"","offset":0,"line":1,"column":1,"reason":"unexpected-token","partName":null,"expects":[{"type":"common","value":"an inner list"}],"extra":null,"candidate":null}"#,
        ),
        (
            "%\"%ff\"",
            r#"{"matched":false,"ref":"https://w3c.github.io/connection-allowlists/#connection-allowlist-valid-connectionallowlist-attribute-value","raw":"%\"%ff\"","offset":0,"line":1,"column":1,"reason":"syntax-error","partName":null,"expects":[{"type":"format","value":"structured header list of inner lists"}],"extra":null,"candidate":null}"#,
        ),
        (
            "%\"%C3\"",
            r#"{"matched":false,"ref":"https://w3c.github.io/connection-allowlists/#connection-allowlist-valid-connectionallowlist-attribute-value","raw":"C","offset":3,"line":1,"column":4,"reason":"unexpected-token","partName":null,"expects":[{"type":"format","value":"structured header list of inner lists"}],"extra":null,"candidate":null}"#,
        ),
        (
            "?2",
            r#"{"matched":false,"ref":"https://w3c.github.io/connection-allowlists/#connection-allowlist-valid-connectionallowlist-attribute-value","raw":"2","offset":1,"line":1,"column":2,"reason":"unexpected-token","partName":null,"expects":[{"type":"format","value":"structured header list of inner lists"}],"extra":null,"candidate":null}"#,
        ),
        (
            "\"a\\\"b\"",
            r#"{"matched":false,"ref":"https://w3c.github.io/connection-allowlists/#connection-allowlist-valid-connectionallowlist-attribute-value","raw":"\"a\\\"b\"","offset":0,"line":1,"column":1,"reason":"unexpected-token","partName":null,"expects":[{"type":"common","value":"an inner list"}],"extra":null,"candidate":null}"#,
        ),
        (
            "\"a\\x\"",
            r#"{"matched":false,"ref":"https://w3c.github.io/connection-allowlists/#connection-allowlist-valid-connectionallowlist-attribute-value","raw":"x","offset":3,"line":1,"column":4,"reason":"unexpected-token","partName":null,"expects":[{"type":"format","value":"structured header list of inner lists"}],"extra":null,"candidate":null}"#,
        ),
        (
            "(\"x\")\n",
            r#"{"matched":false,"ref":"https://w3c.github.io/connection-allowlists/#connection-allowlist-valid-connectionallowlist-attribute-value","raw":"\n","offset":5,"line":1,"column":6,"reason":"unexpected-newline","partName":null,"expects":[{"type":"format","value":"structured header list of inner lists"}],"extra":null,"candidate":null}"#,
        ),
        (
            "\t(a)",
            r#"{"matched":false,"ref":"https://w3c.github.io/connection-allowlists/#connection-allowlist-valid-connectionallowlist-attribute-value","raw":"\t","offset":0,"line":1,"column":1,"reason":"unexpected-space","partName":null,"expects":[{"type":"format","value":"structured header list of inner lists"}],"extra":null,"candidate":null}"#,
        ),
        (
            "(a)\t, (b)",
            r#"{"matched":false,"ref":"https://w3c.github.io/connection-allowlists/#connection-allowlist-valid-connectionallowlist-attribute-value","raw":"a","offset":1,"line":1,"column":2,"reason":"unexpected-token","partName":null,"expects":[{"type":"common","value":"a URL pattern string or response-origin"}],"extra":null,"candidate":null}"#,
        ),
    ] {
        assert_keyword("ConnectionAllowlist", value, expected);
    }
}

/// The length limit: 4096 UTF-16 code units.
#[test]
fn length() {
    // TS: the first is matched, the second is out of range
    let ty = Type::Keyword("ConnectionAllowlist".into());
    assert!(check(&format!("(\"{}\")", "a".repeat(4092)), &ty, None).is_matched());
    assert!(!check(&format!("(\"{}\")", "a".repeat(4093)), &ty, None).is_matched());
}
