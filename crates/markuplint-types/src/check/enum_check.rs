//! Port of `packages/@markuplint/types/src/enum.ts`.

use super::types::{CheckResult, EnumType, Expect, ExpectType, Reason, UnmatchedOpts, matched, unmatched_with};

/// TS `checkEnum`.
///
/// `caseInsensitive` defaults to `true`: HTML's enumerated attributes match their keywords ASCII
/// case-insensitively, and so do the SVG attributes, whose grammars are the CSS Value Definition
/// Syntax by default. A type whose values the specification gives as exact strings sets it to
/// `false` (`xml:space`). Only the ASCII letters fold: the Kelvin sign is not `k`.
///
/// > An ASCII case-insensitive match for one of the conforming keywords for that attribute, with no
/// > leading or trailing whitespace.
///
/// @see <https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#keywords-and-enumerated-attributes>
#[must_use]
pub fn check_enum(value: &str, type_def: &EnumType, ref_: Option<&str>) -> CheckResult {
    let comparable = if type_def.disallow_to_surround_by_spaces {
        value
    } else {
        value.trim_matches(['\t', '\n', '\x0C', '\r', ' '])
    };
    let found = type_def.enum_values.iter().any(|token| {
        if type_def.case_insensitive {
            token.eq_ignore_ascii_case(comparable)
        } else {
            token == comparable
        }
    });
    if found {
        return matched();
    }

    unmatched_with(
        value,
        Reason::DoesntExistInEnum,
        UnmatchedOpts {
            ref_: ref_.map(str::to_owned),
            expects: Some(
                type_def
                    .enum_values
                    .iter()
                    .map(|v| Expect {
                        type_: ExpectType::Const,
                        value: v.clone(),
                    })
                    .collect(),
            ),
            ..Default::default()
        },
    )
}
