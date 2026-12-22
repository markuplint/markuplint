//! The `parse-error` violations of the errors that the parser reported without giving up on the document
//! (TS `MLCore#pushNonFatalParseErrors`).
//!
//! `severity.parseError` of the configuration turns the channel on, for every code or code by code; unset, it reports
//! nothing. A code that a rule reports by itself ([`Rule::mirrored_parse_error_codes`]) is left to the rule when the
//! configuration mentions the rule with any value, `false` included: the author has decided about that check.

use std::collections::{HashMap, HashSet};

use markuplint_dom::arena::DomArena;
use serde::Deserialize;
use serde::de::IgnoredAny;

use crate::rule::Rule;
use crate::violation::{Severity, Violation};

/// `ruleId` of the violations of a document that the parser found errors in.
pub(crate) const PARSE_ERROR_RULE_ID: &str = "parse-error";

/// The part of TS `SeverityOptions` that the engine reads.
#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SeverityOptions {
    #[serde(default)]
    pub parse_error: Option<ParseErrorSeverity>,
}

/// TS `SeverityOptions['parseError']`.
#[derive(Debug, Clone, Deserialize)]
#[serde(untagged)]
pub enum ParseErrorSeverity {
    /// A severity for each code; a code that is not there is not reported.
    PerCode(HashMap<String, SeverityValue>),
    /// One severity for every code.
    Uniform(SeverityValue),
}

/// TS `Severity | 'off' | boolean`. A value that is none of them does not keep the document from being linted.
#[derive(Debug, Clone, Deserialize)]
#[serde(untagged)]
pub enum SeverityValue {
    Switch(bool),
    Name(SeverityName),
    Unknown(IgnoredAny),
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum SeverityName {
    Error,
    Warning,
    Info,
    Off,
}

impl SeverityValue {
    /// TS `resolveUniformSeverity`; `None` is not reported.
    fn resolve(&self) -> Option<Severity> {
        match self {
            Self::Switch(true) | Self::Name(SeverityName::Error) => Some(Severity::Error),
            Self::Name(SeverityName::Warning) => Some(Severity::Warning),
            Self::Name(SeverityName::Info) => Some(Severity::Info),
            Self::Switch(false) | Self::Name(SeverityName::Off) | Self::Unknown(_) => None,
        }
    }
}

impl ParseErrorSeverity {
    fn of(&self, code: &str) -> Option<Severity> {
        match self {
            Self::Uniform(value) => value.resolve(),
            Self::PerCode(codes) => codes.get(code)?.resolve(),
        }
    }
}

/// `is_mentioned` tells whether the configuration has an entry for the rule, under its name or an alias of it.
pub(crate) fn violations(
    arena: &DomArena,
    severity: &SeverityOptions,
    rules: &[Box<dyn Rule>],
    is_mentioned: impl Fn(&dyn Rule) -> bool,
) -> Vec<Violation> {
    let Some(severity) = &severity.parse_error else {
        return Vec::new();
    };
    let mirrored: HashSet<&str> = rules
        .iter()
        .filter(|rule| !rule.mirrored_parse_error_codes().is_empty() && is_mentioned(rule.as_ref()))
        .flat_map(|rule| rule.mirrored_parse_error_codes().iter().copied())
        .collect();
    arena
        .parse_errors()
        .iter()
        .filter(|error| !mirrored.contains(error.code.as_str()))
        .filter_map(|error| {
            Some(Violation {
                spec_conformance: None,
                rule_id: PARSE_ERROR_RULE_ID.to_owned(),
                name: None,
                severity: severity.of(&error.code)?,
                message: format!("Parser conformance error: {}", error.code),
                line: error.start_line,
                col: error.start_col,
                raw: error.raw.clone(),
                reason: None,
                fix: None,
            })
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use serde_json::{Value, json};

    use crate::lint::{LintConfig, lint};
    use crate::test_util::{html_arena, spec};
    use crate::violation::Severity;

    /// The `parse-error` violations of a source with two errors: a duplicate attribute and an unknown reference.
    fn run(parse_error: &Value, rules: &Value) -> Vec<(Severity, String)> {
        let config: LintConfig =
            serde_json::from_value(json!({ "severity": { "parseError": parse_error }, "rules": rules })).unwrap();
        lint(&html_arena("<p a a>&xyz;</p>"), &spec(), &config)
            .violations
            .into_iter()
            .filter(|v| v.rule_id == super::PARSE_ERROR_RULE_ID)
            .map(|v| (v.severity, v.message.replace("Parser conformance error: ", "")))
            .collect()
    }

    fn both(severity: Severity) -> Vec<(Severity, String)> {
        vec![
            (severity, "duplicate-attribute".to_owned()),
            (severity, "unknown-named-character-reference".to_owned()),
        ]
    }

    #[test]
    fn one_severity_is_for_every_code() {
        assert_eq!(run(&json!("warning"), &json!({})), both(Severity::Warning));
        assert_eq!(run(&json!("info"), &json!({})), both(Severity::Info));
        assert_eq!(run(&json!(true), &json!({})), both(Severity::Error));
        for off in [json!("off"), json!(false), Value::Null, json!("warn"), json!(1)] {
            assert_eq!(run(&off, &json!({})), [], "{off}");
        }
    }

    #[test]
    fn a_code_that_the_configuration_does_not_name_is_not_reported() {
        assert_eq!(
            run(
                &json!({ "duplicate-attribute": "error", "no-such-code": "error" }),
                &json!({})
            ),
            [(Severity::Error, "duplicate-attribute".to_owned())]
        );
    }

    #[test]
    fn an_unknown_severity_of_a_code_leaves_the_others() {
        assert_eq!(
            run(
                &json!({ "duplicate-attribute": null, "unknown-named-character-reference": "info" }),
                &json!({})
            ),
            [(Severity::Info, "unknown-named-character-reference".to_owned())]
        );
    }

    #[test]
    fn a_code_is_left_to_the_rule_that_the_configuration_mentions() {
        let rest = [(Severity::Error, "unknown-named-character-reference".to_owned())];
        for value in [json!(true), json!(false), json!({ "severity": "info" })] {
            assert_eq!(
                run(&json!("error"), &json!({ "no-duplicate-attr": value })),
                rest,
                "{value}"
            );
        }
    }

    /// The configuration mentions the rule when a named group runs it, or when it sets the name of a named node rule
    /// that runs it.
    #[test]
    fn a_code_is_left_to_a_rule_with_another_name() {
        let rest = [(Severity::Error, "unknown-named-character-reference".to_owned())];
        let group = json!({ "x/foo": { "rules": { "no-duplicate-attr": true } } });
        assert_eq!(run(&json!("error"), &group), rest);

        let with_node_rule = |rules: Value| -> usize {
            let config: LintConfig = serde_json::from_value(json!({
                "severity": { "parseError": "error" },
                "rules": rules,
                "nodeRules": [{ "name": "x/foo", "selector": "p", "rules": { "no-duplicate-attr": true } }]
            }))
            .unwrap();
            let violations = lint(&html_arena("<p a a>&xyz;</p>"), &spec(), &config).violations;
            violations
                .iter()
                .filter(|v| v.rule_id == super::PARSE_ERROR_RULE_ID)
                .count()
        };
        assert_eq!(with_node_rule(json!({ "x/foo": false })), 1);
        assert_eq!(with_node_rule(json!({})), 2);
    }

    #[test]
    fn the_errors_of_the_parser_are_before_those_of_the_configuration() {
        let config: LintConfig = serde_json::from_value(json!({
            "severity": { "parseError": { "duplicate-attribute": "error" } },
            "nodeRules": [{ "selector": "p", "rules": { "x/*": true, "require-attr": "title" } }]
        }))
        .unwrap();
        let result = lint(&html_arena("<p b b></p>"), &spec(), &config);
        let ids: Vec<&str> = result.violations.iter().map(|v| v.rule_id.as_str()).collect();
        assert_eq!(ids, ["parse-error", "config-error", "require-attr"]);
        assert!(!result.is_unparsable);
    }
}
