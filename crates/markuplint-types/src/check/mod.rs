pub mod candidate;
pub mod css_defs;
pub mod css_syntax;
pub mod custom;
pub mod directive;
pub mod enum_check;
pub mod js_regex;
pub mod keyword_type;
pub mod list;
pub mod number;
pub mod pattern;
pub mod pattern_syntax;
pub mod types;

use types::{CheckResult, Type};

/// The main entry point, corresponding to TS `check(value, type)`.
///
/// # Examples
///
/// ```
/// use markuplint_types::check::check;
/// use markuplint_types::check::types::Type;
///
/// // Keyword type
/// assert!(check("hello", &Type::Keyword("Any".into()), None).is_matched());
///
/// // Enum type
/// use markuplint_types::check::types::EnumType;
/// let t = Type::Enum(EnumType {
///     enum_values: vec!["foo".into(), "bar".into()],
///     ..Default::default()
/// });
/// assert!(check("foo", &t, None).is_matched());
/// assert!(!check("baz", &t, None).is_matched());
/// ```
#[must_use]
pub fn check(value: &str, type_def: &Type, ref_: Option<&str>) -> CheckResult {
    check_base(value, type_def, ref_, &|_| {})
}

/// [`check`], which calls `on_unreadable` with a regular expression literal of the type that `RegExp` rejects, when the
/// value comes to it. TS throws an `InvalidRegexLiteralError` there. The type does not tell which values it accepts
/// then, so what depends on the literal is taken as matched.
#[must_use]
pub fn check_with(value: &str, type_def: &Type, on_unreadable: OnUnreadable<'_>) -> CheckResult {
    check_base(value, type_def, None, on_unreadable)
}

/// What [`check_with`] calls with a literal that cannot be read.
pub type OnUnreadable<'a> = &'a dyn Fn(&str);

fn check_base(value: &str, type_def: &Type, ref_: Option<&str>, on_unreadable: OnUnreadable<'_>) -> CheckResult {
    match type_def {
        Type::Keyword(keyword) => keyword_type::check_keyword_type(value, keyword),
        Type::Enum(enum_type) => enum_check::check_enum(value, enum_type, ref_),
        Type::Number(number_type) => number::check_number(value, number_type, ref_),
        Type::Pattern(pattern_type) => pattern::check_pattern(value, pattern_type, on_unreadable),
        Type::List(list_type) => list::check_list(value, list_type, ref_, |token| {
            check_base(token, &list_type.token, ref_, on_unreadable)
        }),
        Type::Directive(directive_type) => {
            directive::check_directive(value, directive_type, ref_, on_unreadable, |token| {
                check_base(token, &directive_type.token, ref_, on_unreadable)
            })
        }
    }
}
