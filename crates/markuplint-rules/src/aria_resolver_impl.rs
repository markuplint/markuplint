//! Implements `markuplint-selector`'s `AriaResolver` trait here (rather than in
//! the selector crate) so the selector crate need not depend on this one.

use std::cell::RefCell;

use markuplint_dom::arena::{DomArena, NodeId};
use markuplint_selector::aria_resolver::AriaResolver;
use markuplint_types::spec::aria::ARIAVersion;
use markuplint_types::spec::types::MLMLSpec;

use crate::aria::accname;
use crate::aria::computed_role;
use crate::heading_level::{HeadingLevels, LevelOptions};

pub struct SpecAriaResolver<'a> {
    pub spec: &'a MLMLSpec,
}

/// What `:role()` and `:aria()` ask of an element.
#[derive(Clone, Copy, PartialEq, Eq)]
enum Question {
    Role,
    Name,
    MayHaveName,
}

/// How many times the same question may be open for one element. The spec asks for the name of an element to tell its
/// role (`img:not([alt]):aria(has no name)`), and the name asks for the role once more, where the conditions are read
/// without a resolver (`computed_role`); that is the second time.
const MAX_OPEN: usize = 2;

/// Answers a question of an element, or gives the default when the answer depends on itself: a selector of the data of
/// the specification that is read to answer the question may ask it again (an `#interactive` element told by
/// `:aria(has name)`), and TS does not come back from that.
fn answer<T: Default>(question: Question, node_id: NodeId, compute: impl FnOnce() -> T) -> T {
    thread_local! {
        static OPEN: RefCell<Vec<(Question, NodeId)>> = const { RefCell::new(Vec::new()) };
    }
    /// Closes the question when dropped, so that a panic does not leave it open on the thread.
    struct Opened;
    impl Drop for Opened {
        fn drop(&mut self) {
            OPEN.with(|open| open.borrow_mut().pop());
        }
    }
    let depth = OPEN.with(|open| open.borrow().iter().filter(|&&key| key == (question, node_id)).count());
    if depth >= MAX_OPEN {
        return T::default();
    }
    OPEN.with(|open| open.borrow_mut().push((question, node_id)));
    let _opened = Opened;
    compute()
}

impl AriaResolver for SpecAriaResolver<'_> {
    fn get_computed_role_name(&self, arena: &DomArena, node_id: NodeId, version: ARIAVersion) -> Option<String> {
        answer(Question::Role, node_id, || {
            computed_role::get_computed_role(self.spec, arena, node_id, version, false)
                .role
                .map(|role| role.name)
        })
    }

    fn get_accessible_name(&self, arena: &DomArena, node_id: NodeId, version: ARIAVersion) -> String {
        answer(Question::Name, node_id, || {
            accname::get_accname(self.spec, arena, node_id, version).name
        })
    }

    fn may_have_accessible_name(&self, arena: &DomArena, node_id: NodeId, version: ARIAVersion) -> bool {
        answer(Question::MayHaveName, node_id, || {
            accname::may_have_accessible_name(self.spec, arena, node_id, version)
        })
    }

    fn has_unknown_aria_condition(&self, arena: &DomArena, node_id: NodeId) -> bool {
        crate::aria::conditions::has_unknown_aria_condition(self.spec, arena, node_id)
    }

    fn possible_heading_levels(&self, arena: &DomArena, node_id: NodeId) -> Option<Vec<u32>> {
        HeadingLevels::new(arena, self.spec).possible_levels(node_id, LevelOptions::default())
    }

    fn unreadable_model_entry(&self, category: &str, entry: &str, reason: &str) {
        crate::diagnostic::report_unreadable_selector(&format!("spec content model #{category}"), entry, reason);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::aria::may_be_focusable::tests::make_arena;
    use markuplint_selector::matcher;
    use markuplint_selector::parser;
    use markuplint_types::spec::load_spec;

    fn spec() -> MLMLSpec {
        load_spec(include_str!("../../../packages/@markuplint/html-spec/index.json")).unwrap()
    }

    // ============================================================
    // :role() tests
    // ============================================================

    #[test]
    fn role_matches_implicit_button() {
        let s = spec();
        let (arena, id) = make_arena("button", &[]);
        let resolver = SpecAriaResolver { spec: &s };
        let sel = parser::parse(":role(button)").unwrap();
        assert!(matcher::matches(&sel, &arena, id, None, Some(&s), Some(&resolver)));
    }

    #[test]
    fn role_does_not_match_wrong_role() {
        let s = spec();
        let (arena, id) = make_arena("button", &[]);
        let resolver = SpecAriaResolver { spec: &s };
        let sel = parser::parse(":role(link)").unwrap();
        assert!(!matcher::matches(&sel, &arena, id, None, Some(&s), Some(&resolver)));
    }

    #[test]
    fn role_matches_explicit_role() {
        let s = spec();
        let (arena, id) = make_arena("div", &[("role", "navigation")]);
        let resolver = SpecAriaResolver { spec: &s };
        let sel = parser::parse(":role(navigation)").unwrap();
        assert!(matcher::matches(&sel, &arena, id, None, Some(&s), Some(&resolver)));
    }

    #[test]
    fn role_case_insensitive() {
        let s = spec();
        let (arena, id) = make_arena("button", &[]);
        let resolver = SpecAriaResolver { spec: &s };
        let sel = parser::parse(":role(BUTTON)").unwrap();
        assert!(matcher::matches(&sel, &arena, id, None, Some(&s), Some(&resolver)));
    }

    #[test]
    fn role_with_version() {
        let s = spec();
        let (arena, id) = make_arena("button", &[]);
        let resolver = SpecAriaResolver { spec: &s };
        let sel = parser::parse(":role(button|1.2)").unwrap();
        assert!(matcher::matches(&sel, &arena, id, None, Some(&s), Some(&resolver)));
    }

    #[test]
    fn role_no_resolver_returns_false() {
        let s = spec();
        let (arena, id) = make_arena("button", &[]);
        let sel = parser::parse(":role(button)").unwrap();
        // Without resolver, :role() never matches
        assert!(!matcher::matches(&sel, &arena, id, None, Some(&s), None));
    }

    #[test]
    fn role_div_implicit_generic() {
        let s = spec();
        let (arena, id) = make_arena("div", &[]);
        let resolver = SpecAriaResolver { spec: &s };
        let sel = parser::parse(":role(generic)").unwrap();
        // div's implicit role is "generic" in ARIA 1.2+
        assert!(matcher::matches(&sel, &arena, id, None, Some(&s), Some(&resolver)));
    }

    #[test]
    fn role_a_with_href_is_link() {
        let s = spec();
        let (arena, id) = make_arena("a", &[("href", "https://example.com")]);
        let resolver = SpecAriaResolver { spec: &s };
        let sel = parser::parse(":role(link)").unwrap();
        assert!(matcher::matches(&sel, &arena, id, None, Some(&s), Some(&resolver)));
    }

    #[test]
    fn role_combined_with_tag_selector() {
        let s = spec();
        let (arena, id) = make_arena("nav", &[]);
        let resolver = SpecAriaResolver { spec: &s };
        let sel = parser::parse("nav:role(navigation)").unwrap();
        assert!(matcher::matches(&sel, &arena, id, None, Some(&s), Some(&resolver)));
    }

    #[test]
    fn not_role_presentation() {
        let s = spec();
        let (arena, id) = make_arena("button", &[]);
        let resolver = SpecAriaResolver { spec: &s };
        let sel = parser::parse(":not(:role(presentation))").unwrap();
        assert!(matcher::matches(&sel, &arena, id, None, Some(&s), Some(&resolver)));
    }

    #[test]
    fn role_empty_string_is_an_unknown_role() {
        let list = parser::parse(":role()").unwrap();
        assert!(markuplint_selector::extended::validate_arguments(&list, &spec()).is_err());
    }

    // ============================================================
    // :aria() tests
    // ============================================================

    #[test]
    fn aria_has_name_with_aria_label() {
        let s = spec();
        let (arena, id) = make_arena("button", &[("aria-label", "Submit")]);
        let resolver = SpecAriaResolver { spec: &s };
        let sel = parser::parse(":aria(has name)").unwrap();
        assert!(matcher::matches(&sel, &arena, id, None, Some(&s), Some(&resolver)));
    }

    #[test]
    fn aria_has_no_name_without_label() {
        let s = spec();
        let (arena, id) = make_arena("div", &[("role", "button")]);
        let resolver = SpecAriaResolver { spec: &s };
        let sel = parser::parse(":aria(has no name)").unwrap();
        assert!(matcher::matches(&sel, &arena, id, None, Some(&s), Some(&resolver)));
    }

    #[test]
    fn aria_has_name_fails_without_label() {
        let s = spec();
        let (arena, id) = make_arena("div", &[("role", "button")]);
        let resolver = SpecAriaResolver { spec: &s };
        let sel = parser::parse(":aria(hasName)").unwrap();
        assert!(!matcher::matches(&sel, &arena, id, None, Some(&s), Some(&resolver)));
    }

    #[test]
    fn aria_no_resolver_returns_false() {
        let s = spec();
        let (arena, id) = make_arena("button", &[("aria-label", "Submit")]);
        let sel = parser::parse(":aria(has name)").unwrap();
        assert!(!matcher::matches(&sel, &arena, id, None, Some(&s), None));
    }

    #[test]
    fn aria_with_version() {
        let s = spec();
        let (arena, id) = make_arena("button", &[("aria-label", "Submit")]);
        let resolver = SpecAriaResolver { spec: &s };
        let sel = parser::parse(":aria(hasName|1.2)").unwrap();
        assert!(matcher::matches(&sel, &arena, id, None, Some(&s), Some(&resolver)));
    }

    #[test]
    fn aria_unknown_query_is_parse_error() {
        // Typo: "hasNmae" is caught at parse time (matches TS SyntaxError behavior)
        assert!(parser::parse(":aria(hasNmae)").is_err());
    }

    #[test]
    fn aria_has_name_with_title() {
        let s = spec();
        let (arena, id) = make_arena("button", &[("title", "Submit form")]);
        let resolver = SpecAriaResolver { spec: &s };
        let sel = parser::parse(":aria(hasName)").unwrap();
        assert!(matcher::matches(&sel, &arena, id, None, Some(&s), Some(&resolver)));
    }

    #[test]
    fn aria_is_combined_with_role() {
        let s = spec();
        let (arena, id) = make_arena("div", &[("role", "button"), ("aria-label", "Close")]);
        let resolver = SpecAriaResolver { spec: &s };
        let sel = parser::parse(":role(button):aria(hasName)").unwrap();
        assert!(matcher::matches(&sel, &arena, id, None, Some(&s), Some(&resolver)));
    }

    // ============================================================
    // A question that the data of the specification asks again
    // ============================================================

    /// `img:not([alt]):aria(has no name)` is a condition of the role of `<img>`, which its name is computed from.
    #[test]
    fn v6_aria_resolver_001_img_condition_asks_for_the_name_it_is_read_for() {
        let s = spec();
        let resolver = SpecAriaResolver { spec: &s };
        let has_no_name = parser::parse(":aria(has no name)").unwrap();
        for (attrs, expected, expected_role) in [
            (&[][..], true, "img"),
            (&[("title", "a")][..], false, "img"),
            (&[("aria-label", "a")][..], false, "img"),
            (&[("alt", "")][..], true, "presentation"),
            (&[("alt", "a")][..], false, "img"),
        ] {
            let (arena, id) = make_arena("img", attrs);
            assert_eq!(
                matcher::matches(&has_no_name, &arena, id, None, Some(&s), Some(&resolver)),
                expected,
                "{attrs:?}"
            );
            let role = resolver.get_computed_role_name(&arena, id, ARIAVersion::V1_2);
            assert_eq!(role.as_deref(), Some(expected_role), "{attrs:?}");
        }
    }

    #[test]
    fn v6_aria_resolver_002_a_question_that_depends_on_itself_ends() {
        fn ask(depth: &std::cell::Cell<usize>, node_id: NodeId) -> bool {
            answer(Question::Name, node_id, || {
                depth.set(depth.get() + 1);
                !ask(depth, node_id)
            })
        }
        let (_, id) = make_arena("img", &[]);
        let depth = std::cell::Cell::new(0);
        // The innermost question gets the default (`false`), and each of the two open ones negates its answer.
        assert!(!ask(&depth, id));
        assert_eq!(depth.get(), MAX_OPEN);
        // Every question is closed again.
        depth.set(0);
        ask(&depth, id);
        assert_eq!(depth.get(), MAX_OPEN);
    }

    #[test]
    fn v6_aria_resolver_003_questions_of_other_kinds_and_elements_are_counted_apart() {
        let (_, id) = make_arena("img", &[]);
        let other = id + 1;
        let nested = answer(Question::Name, id, || {
            answer(Question::Name, id, || {
                (
                    answer(Question::Name, id, || true),
                    answer(Question::Role, id, || true),
                    answer(Question::Name, other, || true),
                )
            })
        });
        assert_eq!(nested, (false, true, true));
    }
}
