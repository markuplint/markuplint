//! The results of the port against those of chrono-node.
//!
//! `expected.ndjson` is written by `packages/@markuplint/rules/src/require-datetime/chrono-port.spec.ts`, which says
//! how to update it.

use std::collections::BTreeMap;

use jiff::Timestamp;
use jiff::tz::TimeZone;
use markuplint_types::js_string::{code_units, from_code_units};
use serde::{Deserialize, Deserializer, de::Error};

use super::{Component, Locale, ParsingComponents, ParsingResult, Reference};

/// The time zone of the results in `expected.ndjson`.
const TIME_ZONE: &str = "America/New_York";

#[derive(Deserialize)]
struct Case {
    lang: String,
    text: String,
    #[serde(deserialize_with = "timestamp")]
    reference: Timestamp,
    results: Vec<ExpectedResult>,
}

#[derive(Debug, Deserialize, PartialEq)]
struct ExpectedResult {
    /// In UTF-16 code units
    index: usize,
    text: String,
    start: ExpectedComponents,
    end: Option<ExpectedComponents>,
}

#[derive(Debug, Deserialize, PartialEq)]
struct ExpectedComponents {
    #[serde(deserialize_with = "timestamp")]
    date: Timestamp,
    known: BTreeMap<String, f64>,
    implied: BTreeMap<String, f64>,
}

fn timestamp<'de, D: Deserializer<'de>>(deserializer: D) -> Result<Timestamp, D::Error> {
    String::deserialize(deserializer)?.parse().map_err(D::Error::custom)
}

fn name(component: Component) -> &'static str {
    match component {
        Component::Year => "year",
        Component::Month => "month",
        Component::Day => "day",
        Component::Weekday => "weekday",
        Component::Hour => "hour",
        Component::Minute => "minute",
        Component::Second => "second",
        Component::Millisecond => "millisecond",
        Component::Meridiem => "meridiem",
        Component::TimezoneOffset => "timezoneOffset",
    }
}

fn components(components: &ParsingComponents) -> ExpectedComponents {
    let (known, implied): (Vec<_>, Vec<_>) = Component::ALL
        .into_iter()
        .filter_map(|component| Some((component, components.get(component)?)))
        .partition(|(component, _)| components.is_certain(*component));
    let by_name = |values: Vec<(Component, f64)>| values.into_iter().map(|(c, value)| (name(c).to_owned(), value));
    ExpectedComponents {
        date: Timestamp::from_millisecond(components.date().time() as i64).unwrap(),
        known: by_name(known).collect(),
        implied: by_name(implied).collect(),
    }
}

fn result(text: &str, result: &ParsingResult) -> ExpectedResult {
    ExpectedResult {
        index: code_units(text)[..result.index].chars().count(),
        text: from_code_units(&result.text).into_owned(),
        start: components(&result.start),
        end: result.end.as_ref().map(components),
    }
}

#[test]
fn v6_chrono_001_the_results_are_those_of_chrono_node() {
    let zone = TimeZone::get(TIME_ZONE).unwrap();
    let cases: Vec<Case> = include_str!("expected.ndjson")
        .lines()
        .map(|line| serde_json::from_str(line).unwrap())
        .collect();
    assert!(!cases.is_empty());
    let different: Vec<_> = cases
        .into_iter()
        .filter_map(|case| {
            let reference = Reference::at(case.reference.as_millisecond() as f64, &zone);
            let results: Vec<ExpectedResult> = Locale::from_name(&case.lang)
                .unwrap()
                .parse(&case.text, &reference)
                .iter()
                .map(|found| result(&case.text, found))
                .collect();
            (results != case.results).then_some((case.lang, case.text, results, case.results))
        })
        .collect();
    assert!(different.is_empty(), "{different:#?}");
}
