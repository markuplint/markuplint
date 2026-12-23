//! Port of `packages/@markuplint/types/src/directive.ts`.

use super::OnUnreadable;
use super::js_regex::read_literal;
use super::types::{CheckResult, DirectiveType, Reason, UnmatchedOpts, UnmatchedResult, matched, unmatched_with};

/// TS `checkDirective`. A literal that cannot be read is told to `on_unreadable`, and matches ([`super::check_with`]).
#[must_use]
pub fn check_directive<F>(
    value: &str,
    type_def: &DirectiveType,
    ref_: Option<&str>,
    on_unreadable: OnUnreadable<'_>,
    check_token: F,
) -> CheckResult
where
    F: Fn(&str) -> CheckResult,
{
    let mut unmatches: Vec<UnmatchedResult> = Vec::new();
    let missing = || {
        let CheckResult::Unmatched(u) = unmatched_with(
            value,
            Reason::MissingToken,
            UnmatchedOpts {
                ref_: ref_.map(str::to_owned).or_else(|| type_def.ref_.clone()),
                ..Default::default()
            },
        ) else {
            unreachable!()
        };
        u
    };

    for directive in &type_def.directive {
        let token_part: String = if let Some(matcher) = read_literal(directive, false) {
            let Some(matcher) = matcher else {
                on_unreadable(directive);
                return matched();
            };
            let Some(caps) = matcher.captures(value) else {
                unmatches.push(missing());
                continue;
            };
            let named = caps.named.into_iter().find(|(name, _)| name == "token");
            named
                .map(|(_, token)| token)
                .or_else(|| caps.numbered.into_iter().nth(1).flatten())
                .unwrap_or_default()
        } else if let Some(rest) = value.strip_prefix(directive.as_str()) {
            rest.to_owned()
        } else {
            unmatches.push(missing());
            continue;
        };

        match check_token(&token_part) {
            CheckResult::Matched => return CheckResult::Matched,
            CheckResult::Unmatched(u) => unmatches.push(u),
        }
    }

    unmatches
        .into_iter()
        .next()
        .map_or_else(matched, CheckResult::Unmatched)
}
