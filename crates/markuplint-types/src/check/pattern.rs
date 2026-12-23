//! Port of `packages/@markuplint/types/src/pattern.ts`.

use super::OnUnreadable;
use super::js_regex::read_literal;
use super::types::{CheckResult, Expect, ExpectType, PatternType, Reason, UnmatchedOpts, matched, unmatched_with};

/// TS `checkPattern`: `/.../flags` is a regular expression the value is tested against, and any
/// other pattern is the value itself. A literal that cannot be read is told to `on_unreadable`, and
/// matches ([`super::check_with`]).
#[must_use]
pub fn check_pattern(value: &str, type_def: &PatternType, on_unreadable: OnUnreadable<'_>) -> CheckResult {
    let pattern = &type_def.pattern;
    let is_matched = match read_literal(pattern, false) {
        Some(Some(regex)) => regex.is_match(value),
        Some(None) => {
            on_unreadable(pattern);
            true
        }
        None => value == pattern,
    };
    if is_matched {
        return matched();
    }

    unmatched_with(
        value,
        Reason::SyntaxError,
        UnmatchedOpts {
            expects: Some(vec![Expect {
                type_: ExpectType::Regexp,
                value: pattern.clone(),
            }]),
            ..Default::default()
        },
    )
}
