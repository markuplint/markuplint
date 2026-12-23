//! Reports of input a rule could not evaluate.
//!
//! What cannot be read is the fault of whoever wrote it, and who that is decides what becomes of the lint:
//!
//! - A selector or a regular expression literal of the data of the specification (a spec that extends the data at run
//!   time). The author of the document did not write it, so the lint goes on: what depends on it is not judged, and one
//!   warning says so ([`crate::lint::lint`] makes it a `config-error`). TS fails the whole file, which takes every other
//!   violation with it. Without the warning, an element that the selector covers silently stops being checked.
//! - An option of a rule ([`Diagnostic::fatal`]): the file fails, as it does in TS.
//! - A selector of `nodeRules`, `childNodeRules` or a pretender, or a regular expression literal of a `regexSelector`:
//!   the file fails before any rule runs, so it is not reported here ([`ConfigFailure`]).
//!
//! The sink is thread-local rather than a parameter because the selectors are parsed
//! deep inside helpers (`aria_check`, `attr_check`, `content_model`) that receive the
//! spec but no config, and over 100 rules would otherwise change signature. `lint()`
//! installs it; a rule called outside `lint()` (a unit test) reports into nothing
//! unless the caller wraps the call in [`collect`].

use std::cell::RefCell;
use std::collections::HashMap;
use std::sync::{Arc, LazyLock, Mutex, PoisonError};

use markuplint_selector::ast::SelectorList;
use markuplint_types::spec::types::MLMLSpec;
use serde::Serialize;

/// Input the engine could not use, and where it came from.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Diagnostic {
    /// The rule that was running, `None` outside a rule (a `:model()` of `nodeRules`).
    pub rule_id: Option<String>,
    /// Where the input was read from, e.g. `spec content model #palpable`.
    pub origin: String,
    /// The input as it is written: a selector, or what [`Self::message`] is about.
    pub selector: String,
    /// Why it could not be used: the error of the parser of selectors, when it is a selector.
    pub reason: String,
    /// The input is an option of a rule that the user wrote: the TS rule fails on it (with an
    /// `InvalidSelectorError` when it creates the selector), which fails the whole file, so the
    /// engine fails as well ([`crate::lint::LintResult::fatal_error`]).
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub fatal: bool,
    /// What is wrong with input that is not a selector, in place of the message for a selector: an option that a rule
    /// throws on (TS throws an `Error`, which `MLEngine` reports as the error of the file), or a regular expression
    /// literal.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub message: Option<String>,
}

impl Diagnostic {
    /// Whether `reason` names the selector as a whole: that of a syntax error does, and that of a part the engine does
    /// not support (`Unsupported pseudo :foo selector.`) does not.
    pub(crate) fn reason_names_selector(&self) -> bool {
        self.reason.starts_with("Invalid selector: ")
    }
}

thread_local! {
    static SINK: RefCell<Option<Vec<Diagnostic>>> = const { RefCell::new(None) };
    static RULE: RefCell<Option<String>> = const { RefCell::new(None) };
}

/// Puts the previous sink back when dropped, so a panic inside the collected closure
/// cannot leave a half-filled sink installed on the thread.
struct SinkGuard {
    outer: Option<Vec<Diagnostic>>,
}

impl SinkGuard {
    fn install() -> Self {
        Self {
            outer: SINK.with(|s| s.borrow_mut().replace(Vec::new())),
        }
    }
}

impl Drop for SinkGuard {
    fn drop(&mut self) {
        SINK.with(|s| *s.borrow_mut() = self.outer.take());
    }
}

/// Puts the previous rule id back when dropped.
struct RuleGuard {
    previous: Option<String>,
}

impl Drop for RuleGuard {
    fn drop(&mut self) {
        RULE.with(|r| *r.borrow_mut() = self.previous.take());
    }
}

/// Runs `f` and returns what it reported. Nests: an inner call's reports stay with it.
pub fn collect<T>(f: impl FnOnce() -> T) -> (T, Vec<Diagnostic>) {
    let guard = SinkGuard::install();
    let result = f();
    let items = SINK.with(|s| s.borrow_mut().take()).unwrap_or_default();
    drop(guard);
    (result, items)
}

/// Attributes everything reported while `f` runs to `rule_id`.
pub(crate) fn in_rule<T>(rule_id: &str, f: impl FnOnce() -> T) -> T {
    let _guard = RuleGuard {
        previous: RULE.with(|r| r.borrow_mut().replace(rule_id.to_string())),
    };
    f()
}

/// Reports a selector the parser rejected. The same selector from the same origin in
/// the same rule is reported once, however many elements it was tried against.
pub(crate) fn report_unreadable_selector(origin: &str, selector: &str, reason: &str) {
    report(origin, selector, reason, false, None);
}

/// Reports a selector of a rule's options that the parser rejected: it fails the whole file
/// ([`Diagnostic::fatal`]).
pub(crate) fn report_option_selector(origin: &str, selector: &str, reason: &str) {
    report(origin, selector, reason, true, None);
}

/// Reports an option of a rule that the TS rule throws on (a plain `Error`): it fails the whole
/// file with `message`, as [`Diagnostic::fatal`]. `origin` and `value` say which option it is, so
/// the same one is reported once.
pub(crate) fn report_option_error(origin: &str, value: &str, message: &str) {
    report(origin, value, message, true, Some(message.to_owned()));
}

/// Reports a regular expression literal of the data of the specification that `RegExp` rejects.
pub(crate) fn report_unreadable_literal(origin: &str, literal: &str) {
    let message = unreadable_literal(literal);
    report(origin, literal, &message, false, Some(message.clone()));
}

/// Reports a regular expression literal of a rule's options that `RegExp` rejects: it fails the whole file
/// ([`Diagnostic::fatal`]).
pub(crate) fn report_option_literal(origin: &str, literal: &str) {
    report_option_error(origin, literal, &unreadable_literal(literal));
}

/// The message of TS `InvalidRegexLiteralError`, without what the JavaScript engine says of the literal. One that is
/// valid in JavaScript and too large to be read here has that as its reason.
fn unreadable_literal(literal: &str) -> String {
    let reason = markuplint_types::check::js_regex::reason_of_unread(literal);
    format!("Invalid regular expression literal \"{literal}\"{reason}")
}

fn report(origin: &str, selector: &str, reason: &str, fatal: bool, message: Option<String>) {
    SINK.with(|s| {
        let mut sink = s.borrow_mut();
        let Some(items) = sink.as_mut() else {
            return;
        };
        RULE.with(|r| {
            let rule_id = r.borrow();
            let seen = items
                .iter()
                .any(|d| d.rule_id.as_deref() == rule_id.as_deref() && d.origin == origin && d.selector == selector);
            if !seen {
                items.push(Diagnostic {
                    rule_id: rule_id.clone(),
                    origin: origin.to_string(),
                    selector: selector.to_string(),
                    reason: reason.to_string(),
                    fatal,
                    message,
                });
            }
        });
    });
}

/// A selector (`nodeRules`, `childNodeRules`, a pretender) or a regular expression literal (`regexSelector`) of the
/// configuration that cannot be read. TS throws while it builds the document, when an element is matched against it, so
/// no rule runs and this is all there is to report.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) struct ConfigFailure {
    /// The selector or the literal, as the user wrote it.
    pub written: String,
    pub message: String,
}

/// A selector of `nodeRules`, `childNodeRules` or a pretender, read as [`read_selector`] does. An empty one is `None`: it
/// matches nothing (TS `matchSelector`).
pub(crate) fn parse_config_selector(
    selector: &str,
    spec: &MLMLSpec,
) -> Result<Option<Arc<SelectorList>>, ConfigFailure> {
    if selector.is_empty() {
        return Ok(None);
    }
    read_selector(selector, spec)
        .map(Some)
        .map_err(|message| ConfigFailure {
            written: selector.to_owned(),
            message,
        })
}

/// TS `createSelector` with the spec: the selector is parsed, and what its `:model()` and `:role()` name must be in the
/// spec.
pub(crate) fn read_selector(selector: &str, spec: &MLMLSpec) -> Result<Arc<SelectorList>, String> {
    parse_cached(selector)
        .and_then(|list| markuplint_selector::extended::validate_arguments(&list, spec).map(|()| list))
}

/// [`read_selector`] of a selector of the data of the specification, reporting a
/// rejection before returning `None`, on every call: the sink and the running rule differ from one
/// call to another.
pub(crate) fn parse_selector(origin: &str, selector: &str, spec: &MLMLSpec) -> Option<Arc<SelectorList>> {
    read_selector(selector, spec)
        .inspect_err(|reason| report_unreadable_selector(origin, selector, reason))
        .ok()
}

/// The selectors of the spec's ARIA and attribute conditions and of `nodeRules` are asked for
/// again for every element they are matched against, and parsing them took a large share of a
/// lint; a selector is parsed once per process ([`PARSED`]).
fn parse_cached(selector: &str) -> Result<Arc<SelectorList>, String> {
    // A poisoned lock only means another thread panicked while it held it; the entries are whole.
    let found = PARSED
        .lock()
        .unwrap_or_else(PoisonError::into_inner)
        .get(selector)
        .cloned();
    found.unwrap_or_else(|| {
        let parsed = markuplint_selector::parser::parse(selector).map(Arc::new);
        PARSED
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .insert(selector.to_owned(), parsed.clone());
        parsed
    })
}

/// What [`parse_cached`] has parsed, by the selector. The selectors come from the spec and the
/// configs, so they are few.
static PARSED: LazyLock<Mutex<SelectorCache>> = LazyLock::new(Mutex::default);

type SelectorCache = HashMap<String, Result<Arc<SelectorList>, String>>;

/// [`read_selector`] of a selector of a rule's options. A rejection is reported as [`Diagnostic::fatal`] before
/// returning `None`.
pub(crate) fn parse_option_selector(origin: &str, selector: &str, spec: &MLMLSpec) -> Option<Arc<SelectorList>> {
    read_selector(selector, spec)
        .inspect_err(|reason| report_option_selector(origin, selector, reason))
        .ok()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::test_util::spec;

    #[test]
    fn v6_diagnostic_001_reports_a_rejected_selector_once() {
        let (parsed, diagnostics) = collect(|| {
            let first = parse_selector("spec", "x-foo:not-a-supported-pseudo", &spec());
            let second = parse_selector("spec", "x-foo:not-a-supported-pseudo", &spec());
            (first, second)
        });
        assert!(parsed.0.is_none() && parsed.1.is_none());
        assert_eq!(diagnostics.len(), 1);
        assert_eq!(diagnostics[0].origin, "spec");
        assert_eq!(diagnostics[0].selector, "x-foo:not-a-supported-pseudo");
        assert_eq!(diagnostics[0].rule_id, None);
    }

    #[test]
    fn v6_diagnostic_002_attributes_a_report_to_the_running_rule() {
        let ((), diagnostics) = collect(|| {
            in_rule("some-rule", || {
                parse_selector("spec", ":unknown(", &spec());
            });
            parse_selector("spec", ":unknown(", &spec());
        });
        assert_eq!(diagnostics.len(), 2);
        assert_eq!(diagnostics[0].rule_id.as_deref(), Some("some-rule"));
        assert_eq!(diagnostics[1].rule_id, None);
    }

    #[test]
    fn v6_diagnostic_003_a_readable_selector_reports_nothing() {
        let (parsed, diagnostics) = collect(|| parse_selector("spec", "div > span", &spec()));
        assert!(parsed.is_some());
        assert!(diagnostics.is_empty());
    }

    #[test]
    fn v6_diagnostic_005_a_panic_does_not_leave_the_sink_installed() {
        let outcome = std::panic::catch_unwind(|| {
            collect(|| {
                in_rule("panicking-rule", || {
                    parse_selector("spec", ":unknown(", &spec());
                    panic!("rule failed");
                });
            })
        });
        assert!(outcome.is_err());
        // Nothing is installed any more, and the rule id did not leak.
        assert!(parse_selector("spec", ":unknown(", &spec()).is_none());
        let ((), diagnostics) = collect(|| {
            parse_selector("spec", ":unknown(", &spec());
        });
        assert_eq!(diagnostics.len(), 1);
        assert_eq!(diagnostics[0].rule_id, None);
    }

    #[test]
    fn v6_diagnostic_006_a_nested_collect_keeps_its_reports_and_the_outer_rule() {
        let (inner, outer) = collect(|| {
            in_rule("outer-rule", || {
                let ((), inner) = collect(|| {
                    parse_selector("spec", ":inner(", &spec());
                });
                parse_selector("spec", ":outer(", &spec());
                inner
            })
        });
        assert_eq!(inner.len(), 1);
        assert_eq!(inner[0].selector, ":inner(");
        assert_eq!(inner[0].rule_id.as_deref(), Some("outer-rule"));
        assert_eq!(outer.len(), 1);
        assert_eq!(outer[0].selector, ":outer(");
        assert_eq!(outer[0].rule_id.as_deref(), Some("outer-rule"));
    }

    #[test]
    fn v6_diagnostic_004_reports_outside_collect_are_dropped() {
        assert!(parse_selector("spec", ":unknown(", &spec()).is_none());
        let ((), diagnostics) = collect(|| {});
        assert!(diagnostics.is_empty());
    }
}
