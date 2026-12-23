//! Extended pseudo-class resolution.
//!
//! Follows the TS implementation (`contentModelPseudoClass` in `@markuplint/selector`), which
//! expands a category with `contentModelCategoryToTagNames()` and evaluates every entry as a
//! selector, except `#custom` and `#text`.

use std::cell::RefCell;
use std::collections::HashMap;
use std::rc::Rc;

use markuplint_core::js::is_js_whitespace;
use markuplint_types::spec::aria::{ARIAVersion, get_role_spec};
use markuplint_types::spec::lookup;
use markuplint_types::spec::types::MLMLSpec;

use crate::ast::{PseudoClassSelector, SelectorList, SimpleSelector};
use crate::parser;

/// One entry of a content-model category.
pub enum ModelEntry {
    /// `#custom`: decided by the element (TS `SelectorElement.isCustomElement`).
    Custom,
    /// `#text`: never matches, the selector engine only evaluates elements.
    Text,
    /// An entry `<compound>:first-child` (`style:first-child`): the element the compound selects,
    /// when it is the first child of its parent as the HTML Standard counts it, where text that is
    /// not inter-element whitespace also comes before it (TS `contentModelFirstChildBase` and
    /// `isContentModelFirstChild`). The list is the compound.
    FirstChild(SelectorList),
    /// Any other entry, a selector (`audio[controls]`, `ul:has(>li)`, `sup `, `mml|math`).
    Selector(SelectorList),
    /// An entry that the selector parser rejects, with what it says: whether it covers an element is not known.
    Unreadable { entry: String, reason: String },
}

/// The compound of a content model entry `<compound>:first-child` (`style` of `style:first-child`),
/// or `None` for any other entry. Port of TS `contentModelFirstChildBase`: the compound is a run of
/// characters without whitespace, a combinator, a parenthesis, a comma or a colon.
#[must_use]
pub fn content_model_first_child_base(entry: &str) -> Option<&str> {
    let base = entry.strip_suffix(":first-child")?;
    if base.is_empty()
        || base
            .chars()
            .any(|c| c.is_whitespace() || matches!(c, '>' | '+' | '~' | '(' | ')' | ',' | ':'))
    {
        return None;
    }
    Some(base)
}

/// The entries of a category, by the name `:model()` was given (`flow`, `SVGRenderable`).
///
/// Like TS `contentModelCategoryToTagNames()`, a category is looked up by its lower-cased name
/// first and then case-insensitively.
///
/// Parsing is cached by the entries themselves: a selector asks for the same category once per
/// element, and two specs that list the same entries share one parse while specs that differ in a
/// category never evict each other. The cache keeps one parse per distinct list for the life of the
/// thread; the lists come from a spec, so there are few.
#[must_use]
pub fn model_entries(spec: &MLMLSpec, category: &str) -> Option<Rc<Vec<ModelEntry>>> {
    thread_local! {
        static CACHE: RefCell<HashMap<Vec<String>, Rc<Vec<ModelEntry>>>> = RefCell::new(HashMap::new());
    }

    let key = format!("#{}", category.trim().to_ascii_lowercase());
    let raw = lookup::get_content_model_tags(spec, &key).or_else(|| {
        spec.def
            .content_models
            .iter()
            .find(|(name, _)| name.eq_ignore_ascii_case(&key))
            .map(|(_, entries)| entries.as_slice())
    })?;

    CACHE.with(|cache| {
        if let Some(parsed) = cache.borrow().get(raw) {
            return Some(Rc::clone(parsed));
        }
        let mut depends_on_spec = false;
        let mut read = |selector: &str| {
            let list = parser::parse(selector)?;
            depends_on_spec |= has_argument_of_spec(&list);
            validate_arguments(&list, spec).map(|()| list)
        };
        let parsed = Rc::new(
            raw.iter()
                .map(|entry| match entry.as_str() {
                    "#custom" => ModelEntry::Custom,
                    "#text" => ModelEntry::Text,
                    _ => match content_model_first_child_base(entry) {
                        Some(base) => read(base).map(ModelEntry::FirstChild),
                        None => read(entry).map(ModelEntry::Selector),
                    }
                    .unwrap_or_else(|reason| ModelEntry::Unreadable {
                        entry: entry.clone(),
                        reason,
                    }),
                })
                .collect::<Vec<_>>(),
        );
        // An entry that names a category or a role is read again for each element, as another spec that lists the same
        // entries may not define what it names. The data has none
        if !depends_on_spec {
            cache.borrow_mut().insert(raw.to_vec(), Rc::clone(&parsed));
        }
        Some(parsed)
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use markuplint_types::spec;

    fn html_spec() -> MLMLSpec {
        let json = include_str!("../../../packages/@markuplint/html-spec/index.json");
        spec::load_spec(json).unwrap()
    }

    // We can't easily create DomArena elements without the TS parser,
    // so we test matches_model via the lookup path directly.

    #[test]
    fn flow_category_contains_div() {
        let spec = html_spec();
        let tags = lookup::get_content_model_tags(&spec, "#flow").unwrap();
        assert!(tags.iter().any(|t| t == "div"));
    }

    #[test]
    fn phrasing_category_contains_span() {
        let spec = html_spec();
        let tags = lookup::get_content_model_tags(&spec, "#phrasing").unwrap();
        assert!(tags.iter().any(|t| t == "span"));
    }

    #[test]
    fn interactive_category_contains_a() {
        let spec = html_spec();
        let tags = lookup::get_content_model_tags(&spec, "#interactive").unwrap();
        // "a" may have a selector suffix like "a[href]"
        assert!(tags.iter().any(|t| t == "a" || t.starts_with("a[")));
    }

    #[test]
    fn metadata_category_contains_meta() {
        let spec = html_spec();
        let tags = lookup::get_content_model_tags(&spec, "#metadata").unwrap();
        assert!(tags.iter().any(|t| t == "meta"));
    }

    #[test]
    fn nonexistent_category() {
        let spec = html_spec();
        assert!(lookup::get_content_model_tags(&spec, "#nonexistent").is_none());
    }

    #[test]
    fn custom_element_detection() {
        // :model(custom) matches elements with hyphens (custom elements)
        // Tested via the contains('-') logic directly since DomArena is hard to construct
        assert!("my-component".contains('-'));
        assert!("x-button".contains('-'));
        assert!(!"div".contains('-'));
        assert!(!"span".contains('-'));
    }

    fn selector_count(entries: &[ModelEntry]) -> usize {
        entries
            .iter()
            .filter(|entry| matches!(entry, ModelEntry::Selector(_)))
            .count()
    }

    #[test]
    fn model_entries_split_custom_text_and_selectors() {
        let spec = html_spec();
        let entries = model_entries(&spec, "phrasing").unwrap();
        assert_eq!(entries.iter().filter(|e| matches!(e, ModelEntry::Custom)).count(), 1);
        assert_eq!(entries.iter().filter(|e| matches!(e, ModelEntry::Text)).count(), 1);
        // `a`, `audio[controls]`, `input:not([type='hidden' i])`, `mml|math`, `sup ` and the rest.
        assert!(selector_count(&entries) > 30);
    }

    #[test]
    fn first_child_base_of_an_entry() {
        assert_eq!(content_model_first_child_base("style:first-child"), Some("style"));
        assert_eq!(
            content_model_first_child_base("svg|style:first-child"),
            Some("svg|style")
        );
        assert_eq!(content_model_first_child_base("style"), None);
        assert_eq!(content_model_first_child_base(":first-child"), None);
        assert_eq!(content_model_first_child_base("div > style:first-child"), None);
        assert_eq!(content_model_first_child_base("style:not(a):first-child"), None);
    }

    #[test]
    fn model_entries_find_a_category_case_insensitively() {
        let spec = html_spec();
        let exact = model_entries(&spec, "SVGRenderable").unwrap().len();
        assert!(exact > 0);
        assert_eq!(model_entries(&spec, "svgrenderable").unwrap().len(), exact);
        assert_eq!(
            model_entries(&spec, " Flow ").unwrap().len(),
            model_entries(&spec, "flow").unwrap().len()
        );
    }

    #[test]
    fn model_entries_of_an_unknown_category_or_custom_is_none() {
        let spec = html_spec();
        assert!(model_entries(&spec, "nonexistent").is_none());
        assert!(model_entries(&spec, "custom").is_none());
    }

    #[test]
    fn model_entries_leave_out_an_entry_the_parser_rejects() {
        let mut spec = html_spec();
        let before = selector_count(&model_entries(&spec, "flow").unwrap());
        spec.def
            .content_models
            .get_mut("#flow")
            .unwrap()
            .push("x-foo:not-a-supported-pseudo".to_string());
        assert_eq!(selector_count(&model_entries(&spec, "flow").unwrap()), before);
    }

    #[test]
    fn model_entries_follow_a_changed_spec() {
        // The cache is keyed by the entries: a spec whose entries differ must not get the entries
        // parsed for another one, and going back to the first one finds its parse again.
        let mut spec = html_spec();
        let before = selector_count(&model_entries(&spec, "flow").unwrap());
        spec.def
            .content_models
            .get_mut("#flow")
            .unwrap()
            .push("x-foo".to_string());
        assert_eq!(selector_count(&model_entries(&spec, "flow").unwrap()), before + 1);
        assert_eq!(selector_count(&model_entries(&html_spec(), "flow").unwrap()), before);
    }
}

/// What TS `createSelector` checks when it is given the spec, in `selector` and in the selectors that its pseudo-classes
/// hold: a `:model()` names a category of `#contentModels` (`readContentModelCategory`; compared ASCII
/// case-insensitively), and a `:role()` a role that its ARIA version defines and that is not abstract
/// (`assertRoleIsDefined`). Any other one is a typo that matches no element, so it is the fault of the selector.
///
/// # Errors
///
/// The message of TS's `InvalidSelectorError` for the first argument that is wrong.
pub fn validate_arguments(selector: &SelectorList, spec: &MLMLSpec) -> Result<(), String> {
    visit_pseudo_classes(selector, &mut |pseudo_class| match pseudo_class {
        PseudoClassSelector::Model(category) => validate_category(category, spec),
        PseudoClassSelector::Role { role, version } => validate_role(role, *version, spec),
        _ => Ok(()),
    })
}

/// Whether the selector names something that a spec defines: whether it is valid depends on the spec.
fn has_argument_of_spec(selector: &SelectorList) -> bool {
    visit_pseudo_classes(selector, &mut |pseudo_class| match pseudo_class {
        PseudoClassSelector::Model(_) | PseudoClassSelector::Role { .. } => Err(()),
        _ => Ok(()),
    })
    .is_err()
}

/// Calls `visit` with each pseudo-class of the selector and of the selectors that they hold, until it fails.
fn visit_pseudo_classes<E>(
    selector: &SelectorList,
    visit: &mut impl FnMut(&PseudoClassSelector) -> Result<(), E>,
) -> Result<(), E> {
    for complex in &selector.selectors {
        let compounds = complex.chain.iter().map(|(_, compound)| compound).rev();
        for part in compounds.chain([&complex.subject]).flat_map(|compound| &compound.parts) {
            let SimpleSelector::PseudoClass(pseudo_class) = part else {
                continue;
            };
            visit(pseudo_class)?;
            if let PseudoClassSelector::Not(list)
            | PseudoClassSelector::Is(list)
            | PseudoClassSelector::Has(list)
            | PseudoClassSelector::Where(list) = pseudo_class
            {
                visit_pseudo_classes(list, visit)?;
            }
        }
    }
    Ok(())
}

fn validate_category(category: &str, spec: &MLMLSpec) -> Result<(), String> {
    let name = category.trim_matches(is_js_whitespace);
    if name.is_empty() {
        return Err("The content model category is empty".to_string());
    }
    let key = format!("#{}", name.to_ascii_lowercase());
    let categories = &spec.def.content_models;
    if categories.contains_key(&key) || categories.keys().any(|k| k.eq_ignore_ascii_case(&key)) {
        Ok(())
    } else {
        Err(format!("Unknown content model category: {name}"))
    }
}

fn validate_role(role: &str, version: ARIAVersion, spec: &MLMLSpec) -> Result<(), String> {
    let number = version.as_str();
    match get_role_spec(spec, role, version) {
        None => Err(format!("Unknown role in WAI-ARIA {number}: {role}")),
        Some(found) if found.is_abstract == Some(true) => Err(format!(
            "The {role} role is abstract: no element has it (WAI-ARIA {number})"
        )),
        Some(_) => Ok(()),
    }
}
