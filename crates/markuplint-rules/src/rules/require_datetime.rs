//! `require-datetime` rule: `<time>` elements must have a `datetime` attribute.
//!
//! When a `<time>` element lacks the `datetime` attribute, this rule reads the text content as a date or a time in
//! natural language, with [`chrono`], and suggests the value of `datetime` that the text tells.

mod chrono;

use markuplint_core::i18n::Primitive as Kw;
use markuplint_dom::arena::{DomArena, NodeId};
use markuplint_dom::node::DomNode;
use markuplint_dom::tree::queried_descendants;
use markuplint_types::spec::types::MLMLSpec;
use markuplint_types::whatwg::datetime::is_datetime;

use crate::helpers::{has_mutable_children, is_unresolved_component};
use crate::rule::{Rule, RuleConfigSet};
use crate::violation::Violation;
use chrono::{Component, Locale, ParsingComponents, Reference};

pub struct RequireDatetime;

impl Rule for RequireDatetime {
    fn id(&self) -> &'static str {
        "require-datetime"
    }

    fn verify(&self, arena: &DomArena, spec: &MLMLSpec, config: &RuleConfigSet) -> Vec<Violation> {
        let tr = config.translator();
        let mut violations = Vec::new();
        let Some(selector) = crate::diagnostic::parse_selector("require-datetime", "time:not([datetime])", spec) else {
            return violations;
        };

        for (node_id, el) in arena.queried_elements() {
            let rule_config = config.get(node_id);
            if rule_config.disabled {
                continue;
            }
            if !crate::matching::matches(&selector, arena, node_id, spec) {
                continue;
            }

            // The text of the element is the text of its descendants, which a component may render.
            if has_mutable_children(arena, node_id, false) || has_unresolved_component_descendant(arena, spec, node_id)
            {
                continue;
            }

            let text = crate::decode::text_content(arena, node_id);
            let text = text.trim_ascii();

            if is_datetime(text) {
                continue;
            }

            let langs = read_langs(&rule_config.options);

            let candidate = candidate_datetime_string(text, &langs, &Reference::now());

            let message = if let Some(ref dt) = candidate {
                tr.finish(&tr.t("need {0*}", &[Kw::S(&format!("datetime=\"{dt}\""))]))
            } else {
                tr.finish(&tr.t(
                    "need {0}",
                    &[Kw::S(
                        &tr.t("the \"{0*}\" {1}", &[Kw::S("datetime"), Kw::S("attribute")]),
                    )],
                ))
            };

            violations.push(Violation {
                spec_conformance: None,
                rule_id: self.id().to_string(),
                name: None,
                severity: rule_config.severity,
                message,
                line: el.base.line,
                col: el.base.col,
                raw: el.base.raw.clone(),
                reason: rule_config.reason.clone(),
                fix: None,
            });
        }

        violations
    }
}

/// TS `[...time.querySelectorAll('*')].some(el => el.isUnresolvedComponent())`: the descendants include
/// those in the branches of a block of template syntax.
fn has_unresolved_component_descendant(arena: &DomArena, spec: &MLMLSpec, node_id: NodeId) -> bool {
    queried_descendants(arena, Some(spec), node_id).into_iter().any(|id| {
        arena
            .get(id)
            .and_then(DomNode::as_element)
            .is_some_and(is_unresolved_component)
    })
}

/// The languages of the option `langs`, or every language when it is not set.
fn read_langs(options: &serde_json::Value) -> Vec<Locale> {
    options.get("langs").and_then(serde_json::Value::as_array).map_or_else(
        || Locale::ALL.to_vec(),
        |langs| {
            langs
                .iter()
                .filter_map(|lang| Locale::from_name(lang.as_str()?))
                .collect()
        },
    )
}

/// The value of `datetime` that the text tells (TS `getCandidateDatetimeString`), read in the first of the languages
/// that finds one in it. What a language finds is none when it is a range, or when `datetime` has no valid value for it
/// (a year before 1, a day of the week alone).
fn candidate_datetime_string(text: &str, langs: &[Locale], reference: &Reference) -> Option<String> {
    langs.iter().find_map(|locale| {
        let first = locale.parse(text, reference).into_iter().next()?;
        if first.end.is_some() {
            return None;
        }
        datetime_string(&first.start).filter(|value| is_datetime(value))
    })
}

fn certain(components: &ParsingComponents, component: Component) -> Option<f64> {
    components
        .is_certain(component)
        .then(|| components.get(component))
        .flatten()
}

/// TS `parseADatetime` and `toDatetimeString`: the string of the components that are certain, `None` when they are not
/// those of a value of `datetime` (a year alone, a day of the week).
fn datetime_string(start: &ParsingComponents) -> Option<String> {
    let certain = |component| certain(start, component);
    let date = match (
        certain(Component::Year),
        certain(Component::Month),
        certain(Component::Day),
    ) {
        (Some(year), Some(month), Some(day)) => Some(format!("{}-{}-{}", pad(year, 4), pad(month, 2), pad(day, 2))),
        (Some(year), Some(month), None) => Some(format!("{}-{}", pad(year, 4), pad(month, 2))),
        (None, Some(month), Some(day)) => Some(format!("{}-{}", pad(month, 2), pad(day, 2))),
        (None, None, None) => None,
        _ => return None,
    };
    let time = match (
        certain(Component::Hour),
        certain(Component::Second),
        certain(Component::Millisecond),
    ) {
        (Some(hour), second, millisecond) => {
            // The minute that the text does not write (`5pm`) is 0
            let minute = start.get(Component::Minute).unwrap_or(0.0);
            let mut time = format!("{}:{}", pad(hour, 2), pad(minute, 2));
            if let Some(second) = second {
                time.push(':');
                time.push_str(&pad(second, 2));
                if let Some(millisecond) = millisecond {
                    time.push('.');
                    time.push_str(&pad(millisecond, 3));
                }
            } else if millisecond.is_some() {
                return None;
            }
            Some(time)
        }
        (None, None, None) => None,
        _ => return None,
    };
    match (date, time) {
        // A time goes with a whole date only
        (Some(date), Some(time)) => {
            (certain(Component::Year).is_some() && certain(Component::Day).is_some()).then(|| {
                let zone = certain(Component::TimezoneOffset).map_or_else(String::new, zone_string);
                format!("{date}T{time}{zone}")
            })
        }
        // A date alone and a time alone have no time zone
        (date, time) => date.or(time),
    }
}

/// The time-zone offset string of an offset in minutes.
fn zone_string(offset: f64) -> String {
    let sign = if offset < 0.0 { '-' } else { '+' };
    let offset = offset.abs();
    format!("{sign}{}{}", pad((offset / 60.0).floor(), 2), pad(offset % 60.0, 2))
}

/// JS `number.toString().padStart(length, '0')`
fn pad(number: f64, length: usize) -> String {
    // Adding 0 makes the negative zero of JS, which is written `0`, a zero in Rust as well
    format!("{:0>length$}", (number + 0.0).to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::rule::{RuleConfig, RuleConfigSet};
    use crate::rules::no_duplicate_attr::tests::make_element_with_attrs;
    use markuplint_types::spec::load_spec;

    fn spec() -> MLMLSpec {
        load_spec(include_str!("../../../../packages/@markuplint/html-spec/index.json")).unwrap()
    }

    #[test]
    fn time_with_datetime_no_violation() {
        let arena = make_element_with_attrs("time", &[("datetime", "2024-01-01")]);
        let s = spec();
        let rule = RequireDatetime;
        let violations = rule.verify(&arena, &s, &RuleConfigSet::global_only(RuleConfig::default()));
        assert!(violations.is_empty());
    }

    #[test]
    fn time_without_datetime_empty_text_reported() {
        // make_element_with_attrs creates element with no child text nodes → empty text is not a datetime → reported
        let arena = make_element_with_attrs("time", &[]);
        let s = spec();
        let rule = RequireDatetime;
        let violations = rule.verify(&arena, &s, &RuleConfigSet::global_only(RuleConfig::default()));
        assert_eq!(violations.len(), 1);
    }

    #[test]
    fn non_time_element_no_violation() {
        let arena = make_element_with_attrs("span", &[]);
        let s = spec();
        let rule = RequireDatetime;
        let violations = rule.verify(&arena, &s, &RuleConfigSet::global_only(RuleConfig::default()));
        assert!(violations.is_empty());
    }

    // --- Unit tests for helper functions ---

    /// Friday, 20 January 2023, as the test of TS `parseADatetime` has it.
    fn candidate(text: &str, langs: &[Locale]) -> Option<String> {
        let zone = jiff::tz::TimeZone::UTC;
        candidate_datetime_string(text, langs, &Reference::at(1_674_172_800_000.0, &zone))
    }

    /// The values of TS `utils.spec.ts`
    #[test]
    fn v6_require_datetime_001_candidates_of_the_ts_tests() {
        for (text, expected) in [
            ("2000/1/1", "2000-01-01"),
            ("1/2/2011", "2011-01-02"),
            ("2000/1/2 12:15", "2000-01-02T12:15"),
            ("3000/12/31 23:59:59.999", "3000-12-31T23:59:59.999"),
            ("Sat Aug 17 2013 18:40:39 GMT+0900 (JST)", "2013-08-17T18:40:39+0900"),
            ("2014-11-30T08:15:30-05:30", "2014-11-30T08:15:30-0530"),
            ("6:15PM, June 13, 2022", "2022-06-13T18:15"),
            ("昭和60年7月9日", "1985-07-09"),
            ("Le 5 juin 2001", "2001-06-05"),
            ("3:00PM", "15:00"),
            ("5 days ago", "2023-01-15"),
            ("午後2時", "14:00"),
        ] {
            assert_eq!(candidate(text, &Locale::ALL).as_deref(), Some(expected), "{text}");
        }
        assert_eq!(candidate("2015", &[Locale::En]), None);
        assert_eq!(candidate("令和5年", &[Locale::Ja]), None);
    }

    #[test]
    fn v6_require_datetime_002_candidate_of_an_english_date() {
        assert_eq!(
            candidate("January 1, 2024", &[Locale::En]).as_deref(),
            Some("2024-01-01")
        );
    }

    #[test]
    fn v6_require_datetime_003_candidate_of_a_japanese_era() {
        assert_eq!(candidate("令和5年1月3日", &[Locale::Ja]).as_deref(), Some("2023-01-03"));
    }

    #[test]
    fn v6_require_datetime_004_no_candidate_of_another_text() {
        assert_eq!(candidate("Content", &Locale::ALL), None);
    }

    #[test]
    fn v6_require_datetime_005_candidate_of_a_date_without_a_year() {
        // The year is implied, and what is implied is not in the value
        assert_eq!(candidate("1月3日", &[Locale::Ja]).as_deref(), Some("01-03"));
    }

    /// A month or a day of the week alone, and words that only imply a time.
    #[test]
    fn v6_require_datetime_006_no_candidate_of_other_components() {
        for text in ["June", "Friday", "this evening", "in the morning"] {
            assert_eq!(candidate(text, &[Locale::En]), None, "{text}");
        }
    }

    /// `datetime` has a time zone only with a date and a time, no year before 1, and a fraction of a second.
    #[test]
    fn v6_require_datetime_007_a_candidate_is_a_valid_value() {
        for (text, expected) in [
            ("20 January 2023 5pm JST", Some("2023-01-20T17:00+0900")),
            ("5pm JST", Some("17:00")),
            ("10 August 234 BC", None),
            ("2012-08-10T10:20:30.005Z", Some("2012-08-10T10:20:30.005+0000")),
        ] {
            assert_eq!(candidate(text, &[Locale::En]).as_deref(), expected, "{text}");
        }
    }

    #[test]
    fn v6_require_datetime_008_a_language_that_finds_no_value_gives_way_to_the_next() {
        // English reads the day and the month only
        assert_eq!(candidate("10. August 2012", &[Locale::En]), None);
        assert_eq!(
            candidate("10. August 2012", &[Locale::En, Locale::De]).as_deref(),
            Some("2012-08-10")
        );
        assert_eq!(candidate("Tuesday, 5 May", &Locale::ALL).as_deref(), Some("05-05"));
    }

    /// The date is read against now, in the time zone of the system.
    #[test]
    fn v6_require_datetime_009_a_relative_date_is_read_against_now() {
        let tomorrow = || {
            let now = jiff::tz::TimeZone::system().to_datetime(jiff::Timestamp::now());
            now.date().tomorrow().unwrap().to_string()
        };
        let message = |date: &str| format!("Need datetime=\"{date}\"");
        let before = tomorrow();
        let violations = crate::test_util::lint_html(
            "<time>tomorrow</time>",
            serde_json::json!({ "rules": { "require-datetime": true } }),
        );
        let after = tomorrow();
        assert_eq!(violations.len(), 1);
        // The day may change in between
        assert!([message(&before), message(&after)].contains(&violations[0].message));
    }

    #[test]
    fn v6_require_datetime_010_no_candidate_of_a_range() {
        assert_eq!(candidate("5 - 7 June 2001", &[Locale::En]), None);
    }

    #[test]
    fn v6_require_datetime_011_numbers_are_padded_as_in_js() {
        assert_eq!(pad(7.0, 2), "07");
        assert_eq!(pad(-44.0, 4), "0-44");
        assert_eq!(pad(-0.0, 2), "00");
    }

    #[test]
    fn read_langs_default() {
        let options = serde_json::Value::Null;
        let langs = read_langs(&options);
        assert_eq!(langs.len(), 8);
    }

    #[test]
    fn read_langs_custom() {
        let options = serde_json::json!({"langs": ["en", "ja"]});
        assert_eq!(read_langs(&options), [Locale::En, Locale::Ja]);
    }

    #[test]
    fn v6_require_datetime_012_read_langs_empty() {
        let options = serde_json::json!({"langs": []});
        assert_eq!(read_langs(&options), []);
    }

    #[test]
    fn valid_datetime_text_no_violation() {
        // Text "2000-01-01" is a valid WHATWG datetime → no violation expected
        // (This requires integration test with HTML parser for text node support)
        assert!(is_datetime("2000-01-01"));
    }

    /// TS: `[require-datetime-015]` the content is read with its character references decoded
    #[test]
    fn require_datetime_015() {
        const _ID: &str = "require-datetime-015";
        assert_eq!(
            crate::test_util::lint_brief(
                "require-datetime",
                "<time>2024&#x2D;01&#x2D;01</time>",
                serde_json::json!({ "rules": { "require-datetime": true } })
            ),
            []
        );
    }
}
