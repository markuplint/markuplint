//! Regex-based selector matching: a system separate from CSS selectors.
//!
//! Corresponds to `@markuplint/selector/src/match-selector.ts` (regex path).
//!
//! The patterns a config gives are read as JavaScript reads them
//! ([`markuplint_types::check::js_regex::JsRegex`]). One that `RegExp` rejects is an [`UnreadableRegexSelector`] when the
//! matching comes to it, as TS throws there.

use std::collections::HashMap;

use markuplint_core::mlast::{AttrNameFold, ElementType, MLASTAttr, NamespaceURI};
use markuplint_dom::arena::{DomArena, NodeId};
use markuplint_dom::node::{DomNode, ElementData};
use markuplint_types::check::js_regex::{JsRegex, read_literal, reason_of_unread};
use serde::Deserialize;

use crate::ast::Specificity;

// ============================================================
// Types (mirrors TS RegexSelector)
// ============================================================

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RegexSelector {
    #[serde(default)]
    pub node_name: Option<String>,
    #[serde(default)]
    pub attr_name: Option<String>,
    #[serde(default)]
    pub attr_value: Option<String>,
    #[serde(default)]
    pub combination: Option<Box<RegexSelectorCombination>>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RegexSelectorCombination {
    pub combinator: String,
    #[serde(default)]
    pub node_name: Option<String>,
    #[serde(default)]
    pub attr_name: Option<String>,
    #[serde(default)]
    pub attr_value: Option<String>,
    #[serde(default)]
    pub combination: Option<Box<RegexSelectorCombination>>,
}

#[derive(Debug, Clone)]
pub struct RegexMatchResult {
    pub matched: bool,
    /// The markup does not decide the selector: the value of an attribute that it names is known only when it is
    /// rendered. `matched` is false then.
    pub unknown: bool,
    /// Reconstructed CSS-like selector string, e.g. `div[type="email"]`.
    pub selector: String,
    pub specificity: Specificity,
    /// Keyed `$0`, `$1`, … for numbered groups plus any named groups.
    pub data: HashMap<String, String>,
}

impl RegexMatchResult {
    fn unmatched() -> Self {
        Self {
            matched: false,
            unknown: false,
            selector: String::new(),
            specificity: [0, 0, 0],
            data: HashMap::new(),
        }
    }

    fn unknown() -> Self {
        Self {
            unknown: true,
            ..Self::unmatched()
        }
    }
}

/// A part of a `regexSelector` that cannot be read.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct UnreadableRegexSelector {
    /// The pattern or the combinator, as the user wrote it.
    pub written: String,
    pub reason: String,
}

type Outcome = Result<RegexMatchResult, UnreadableRegexSelector>;

// ============================================================
// Public API
// ============================================================

/// # Errors
///
/// When the matching comes to a pattern or a combinator that cannot be read.
pub fn regex_select(
    arena: &DomArena,
    node_id: NodeId,
    selector: &RegexSelector,
) -> Result<RegexMatchResult, UnreadableRegexSelector> {
    let mut targets: Vec<RegexTarget> = Vec::new();
    targets.push(RegexTarget {
        node_name: selector.node_name.as_deref(),
        attr_name: selector.attr_name.as_deref(),
        attr_value: selector.attr_value.as_deref(),
        combined_from: None,
    });

    let mut current_combination = selector.combination.as_deref();
    while let Some(combo) = current_combination {
        let prev_idx = targets.len() - 1;
        targets.push(RegexTarget {
            node_name: combo.node_name.as_deref(),
            attr_name: combo.attr_name.as_deref(),
            attr_value: combo.attr_value.as_deref(),
            combined_from: Some((prev_idx, combo.combinator.as_str())),
        });
        current_combination = combo.combination.as_deref();
    }

    let last_idx = targets.len() - 1;
    // Two phases for a pretended element, as `matcher::match_state`: the pretender identity first, then the original one.
    // An unknown result of the first stands when the original does not match
    let first = match_target(arena, node_id, &targets, last_idx, None)?;
    let pretends = arena
        .get(node_id)
        .and_then(DomNode::as_element)
        .is_some_and(|el| el.pretended().is_some());
    if !pretends || first.matched {
        return Ok(first);
    }
    let second = match_target(arena, node_id, &targets, last_idx, Some(node_id))?;
    Ok(if first.unknown && !second.matched {
        first
    } else {
        second
    })
}

// ============================================================
// Internal matching
// ============================================================

struct RegexTarget<'a> {
    node_name: Option<&'a str>,
    attr_name: Option<&'a str>,
    attr_value: Option<&'a str>,
    combined_from: Option<(usize, &'a str)>,
}

/// TS `SelectorTarget#match`. `original_of` is the element read with its original identity (see [`regex_select`]).
///
/// An element that is not known to match the part of the selector for it does not match when the combinator fails, and is
/// not known to match when it holds.
fn match_target(
    arena: &DomArena,
    node_id: NodeId,
    targets: &[RegexTarget<'_>],
    target_idx: usize,
    original_of: Option<NodeId>,
) -> Outcome {
    let target = &targets[target_idx];
    let unit = uncombined_match(arena, node_id, target, original_of)?;
    let Some((from_idx, combinator)) = target.combined_from.filter(|_| unit.matched || unit.unknown) else {
        return Ok(unit);
    };
    let match_from = |id: NodeId| match_target(arena, id, targets, from_idx, original_of);
    let along = |step: fn(&DomArena, NodeId) -> Option<NodeId>| {
        search(
            std::iter::successors(step(arena, node_id), |&id| step(arena, id)),
            match_from,
        )
    };
    let combined = match combinator {
        " " => along(DomArena::parent_element),
        ">" => search(arena.parent_element(node_id), match_from),
        "+" => search(arena.prev_element_sibling(node_id), match_from),
        "~" => along(DomArena::prev_element_sibling),
        ":has(+)" => search(arena.next_element_sibling(node_id), match_from),
        ":has(~)" => along(DomArena::next_element_sibling),
        _ => Err(UnreadableRegexSelector {
            written: combinator.to_owned(),
            reason: format!("Unsupported {combinator} combinator in selector"),
        }),
    }?;
    if !combined.matched {
        return Ok(combined);
    }
    if unit.unknown {
        return Ok(RegexMatchResult::unknown());
    }
    Ok(merge_results(
        &combined,
        &unit,
        match combinator {
            ">" => " > ",
            "+" => " + ",
            "~" => " ~ ",
            ":has(+)" => ":has(+ ",
            ":has(~)" => ":has(~ ",
            _ => " ",
        },
    ))
}

/// Along the elements that a combinator reaches, the first that matches decides; one that is not known to match makes
/// the result unknown when none does.
fn search(candidates: impl IntoIterator<Item = NodeId>, match_from: impl Fn(NodeId) -> Outcome) -> Outcome {
    let mut unknown = false;
    for candidate in candidates {
        let result = match_from(candidate)?;
        if result.matched {
            return Ok(result);
        }
        unknown |= result.unknown;
    }
    Ok(if unknown {
        RegexMatchResult::unknown()
    } else {
        RegexMatchResult::unmatched()
    })
}

/// TS `uncombinedRegexSelect`.
fn uncombined_match(
    arena: &DomArena,
    node_id: NodeId,
    target: &RegexTarget<'_>,
    original_of: Option<NodeId>,
) -> Outcome {
    let Some(el) = arena.get(node_id).and_then(DomNode::as_element) else {
        return Ok(RegexMatchResult::unmatched());
    };
    let identity = el.identity(original_of == Some(node_id));

    let is_pure_html = *identity.namespace == NamespaceURI::XHTML && *identity.element_type == ElementType::Html;
    let mut data = HashMap::new();
    let mut tag_selector = "";
    let mut is_named = true;
    let mut specificity: Specificity = [0, 0, 0];

    // TS tests each of the three for truthiness: an empty string is no condition at all.
    let node_name = target.node_name.filter(|pattern| !pattern.is_empty());
    let attr_name = target.attr_name.filter(|pattern| !pattern.is_empty());
    let attr_value = target.attr_value.filter(|pattern| !pattern.is_empty());

    if let Some(pattern) = node_name {
        // The same as a type selector: a parser that tells the case of a tag name apart has two names
        let ignore_case = is_pure_html && !arena.settings().tag_name_case_sensitive;
        if let Some(captures) = regex_match(pattern, identity.node_name, ignore_case)? {
            expose(&mut data, captures);
            tag_selector = identity.node_name;
            specificity[2] = 1;
        } else {
            // TS goes on to the attributes, which decide nothing any more but whether it comes to a pattern that
            // cannot be read
            if [attr_name, attr_value]
                .into_iter()
                .flatten()
                .all(|pattern| to_regex(pattern, is_pure_html).is_ok())
            {
                return Ok(RegexMatchResult::unmatched());
            }
            is_named = false;
        }
    }

    // Keyed by the name, as TS keeps them: an attribute that is written twice is counted once
    let mut specified: Vec<(&str, &str)> = Vec::new();
    if attr_name.is_some() || attr_value.is_some() {
        let mut dynamic_value_named = false;
        for attr in identity.attributes {
            let Some(attr) = ReadAttr::of(el, attr) else {
                continue;
            };
            let mut name_captures = HashMap::new();
            if let Some(pattern) = attr_name {
                let Some(captures) = attr.match_name(pattern)? else {
                    continue;
                };
                name_captures = captures;
            }
            let mut value = "";
            let mut value_captures = HashMap::new();
            if let Some(pattern) = attr_value {
                // The regular expression would read the code as the value
                if attr.is_dynamic {
                    dynamic_value_named = true;
                    continue;
                }
                let Some(captures) = regex_match(pattern, attr.value, is_pure_html)? else {
                    continue;
                };
                value = attr.value;
                value_captures = captures;
            }
            expose(&mut data, name_captures);
            expose(&mut data, value_captures);
            match specified.iter_mut().find(|(name, _)| *name == attr.name) {
                Some(entry) => entry.1 = value,
                None => specified.push((attr.name, value)),
            }
        }
        if specified.is_empty() {
            return Ok(if dynamic_value_named && is_named {
                RegexMatchResult::unknown()
            } else {
                RegexMatchResult::unmatched()
            });
        }
    }
    if !is_named {
        return Ok(RegexMatchResult::unmatched());
    }

    specificity[1] = u32::try_from(specified.len()).unwrap_or(u32::MAX);
    let attr_selector: String = specified
        .iter()
        .map(|(name, value)| {
            if value.is_empty() {
                format!("[{name}]")
            } else {
                format!("[{name}=\"{value}\"]")
            }
        })
        .collect();
    Ok(RegexMatchResult {
        matched: true,
        unknown: false,
        selector: format!("{tag_selector}{attr_selector}"),
        specificity,
        data,
    })
}

/// Adds the captures to what a rule reads, without `$0`: it repeats the name or the value.
fn expose(data: &mut HashMap<String, String>, captures: HashMap<String, String>) {
    data.extend(captures.into_iter().filter(|(key, _)| key != "$0"));
}

/// An attribute as the selector reads it.
struct ReadAttr<'a> {
    /// The name as TS `MLAttr#name` has it.
    name: &'a str,
    /// The name that the DOM gives it (TS `MLAttr#domName`).
    dom_name: String,
    fold: AttrNameFold,
    value: &'a str,
    is_dynamic: bool,
}

impl<'a> ReadAttr<'a> {
    /// `None` for an attribute that the framework does not output: it is not an attribute of the DOM.
    fn of(el: &ElementData, attr: &'a MLASTAttr) -> Option<Self> {
        match attr {
            MLASTAttr::HTMLAttr(attr) if markuplint_dom::helpers::is_absent(attr) => None,
            MLASTAttr::HTMLAttr(attr) => Some(Self {
                name: markuplint_dom::helpers::attr_name(attr),
                dom_name: markuplint_dom::helpers::name_key(el, attr),
                fold: markuplint_dom::helpers::name_fold(el, attr),
                value: markuplint_dom::helpers::attr_value(attr),
                is_dynamic: attr.is_dynamic_value == Some(true),
            }),
            MLASTAttr::Spread(spread) => Some(Self {
                name: "#spread",
                dom_name: "#spread".to_owned(),
                fold: AttrNameFold::Exact,
                value: &spread.raw,
                is_dynamic: true,
            }),
        }
    }

    /// A prop that the framework camelizes has two spellings, the one of the DOM and the one written.
    fn match_name(&self, pattern: &str) -> Result<Option<HashMap<String, String>>, UnreadableRegexSelector> {
        let ignore_case = self.fold.is_case_insensitive();
        let by_dom_name = regex_match(pattern, &self.dom_name, ignore_case)?;
        if by_dom_name.is_some() || self.fold != AttrNameFold::VueProp {
            return Ok(by_dom_name);
        }
        regex_match(pattern, self.name, ignore_case)
    }
}

// ============================================================
// Pattern matching helper
// ============================================================

fn regex_match(
    pattern: &str,
    raw: &str,
    ignore_case: bool,
) -> Result<Option<HashMap<String, String>>, UnreadableRegexSelector> {
    // TS `regexSelectorMatches`: `if (!reg) return null`
    if pattern.is_empty() {
        return Ok(None);
    }
    let Some(caps) = to_regex(pattern, ignore_case)?.captures(raw) else {
        return Ok(None);
    };

    let mut result = HashMap::new();
    for (i, group) in caps.numbered.into_iter().enumerate() {
        if let Some(group) = group {
            result.insert(format!("${i}"), group);
        }
    }
    result.extend(caps.named);
    Ok(Some(result))
}

/// The pattern of a config as a regular expression: [`JsRegex::cached`] compiles it once, which
/// matters because a `regexSelector` of `nodeRules` / `childNodeRules` is matched against every
/// element.
fn to_regex(pattern: &str, ignore_case: bool) -> Result<std::rc::Rc<JsRegex>, UnreadableRegexSelector> {
    let (regex, kind) = if let Some(literal) = read_literal(pattern, ignore_case) {
        (literal, " literal")
    } else {
        // TS: new RegExp(`^${pattern.trim()}$`) — a raw regex that matches the whole text, not
        // escaped. Patterns like "^(?<value>.+)$" must work as-is. JS `trim()` strips its own
        // white space set.
        let anchored = format!("^{}$", markuplint_types::js_string::trim(pattern));
        (JsRegex::cached(&anchored, if ignore_case { "i" } else { "" }), "")
    };
    regex.ok_or_else(|| UnreadableRegexSelector {
        written: pattern.to_owned(),
        reason: format!(
            "Invalid regular expression{kind} \"{pattern}\"{}",
            reason_of_unread(pattern)
        ),
    })
}

fn merge_results(a: &RegexMatchResult, b: &RegexMatchResult, sep: &str) -> RegexMatchResult {
    let mut data = a.data.clone();
    data.extend(b.data.clone());

    let close = sep.starts_with(":has(");
    let selector = if close {
        format!("{}{sep}{})", a.selector, b.selector)
    } else {
        format!("{}{sep}{}", a.selector, b.selector)
    };

    RegexMatchResult {
        matched: true,
        unknown: false,
        selector,
        specificity: [
            a.specificity[0] + b.specificity[0],
            a.specificity[1] + b.specificity[1],
            a.specificity[2] + b.specificity[2],
        ],
        data,
    }
}

// ============================================================
// Tests
// ============================================================

#[cfg(test)]
mod tests {
    use super::*;
    use markuplint_core::mlast::{ElementType, MLASTHTMLAttr, MLASTToken};
    use markuplint_dom::arena::DomArenaBuilder;
    use markuplint_dom::node::{DocumentData, DomNode, ElementData, NodeBase};

    /// [`super::regex_match`] of a pattern that can be read.
    fn regex_match(pattern: &str, raw: &str, ignore_case: bool) -> Option<HashMap<String, String>> {
        super::regex_match(pattern, raw, ignore_case).unwrap()
    }

    /// [`super::uncombined_match`] of a selector that can be read.
    fn uncombined_match(
        arena: &DomArena,
        node_id: NodeId,
        target: &RegexTarget<'_>,
        original_of: Option<NodeId>,
    ) -> RegexMatchResult {
        super::uncombined_match(arena, node_id, target, original_of).unwrap()
    }

    /// [`super::regex_select`] of a selector that can be read.
    fn regex_select(arena: &DomArena, node_id: NodeId, selector: &RegexSelector) -> RegexMatchResult {
        super::regex_select(arena, node_id, selector).unwrap()
    }

    fn empty_token() -> MLASTToken {
        MLASTToken {
            uuid: String::new(),
            raw: String::new(),
            offset: 0,
            line: 1,
            col: 1,
        }
    }

    fn make_attr(name: &str, value: &str) -> MLASTAttr {
        MLASTAttr::HTMLAttr(Box::new(MLASTHTMLAttr {
            uuid: String::new(),
            raw: format!("{name}=\"{value}\""),
            offset: 0,
            line: 1,
            col: 1,
            node_name: name.to_string(),
            spaces_before_name: empty_token(),
            name: MLASTToken {
                raw: name.to_string(),
                ..empty_token()
            },
            spaces_before_equal: empty_token(),
            equal: MLASTToken {
                raw: "=".to_string(),
                ..empty_token()
            },
            spaces_after_equal: empty_token(),
            start_quote: MLASTToken {
                raw: "\"".to_string(),
                ..empty_token()
            },
            value: MLASTToken {
                raw: value.to_string(),
                ..empty_token()
            },
            end_quote: MLASTToken {
                raw: "\"".to_string(),
                ..empty_token()
            },
            is_dynamic_value: None,
            is_expression_value: None,
            is_absent: None,
            is_set_through_dom_api: false,
            keeps_last: false,
            value_decoded: None,
            is_spread: None,
            spread_overrides_written: None,
            is_inner_html: None,
            literal_expression: None,
            is_component_name: None,
            decoded_value: None,
            value_decoding: markuplint_core::attr_value::AttrValueDecoding::default(),
            is_unescaped_value: None,
            is_directive: None,
            potential_name: None,
            potential_value: None,
            value_type: None,
            candidate: None,
            is_duplicatable: false,
            name_fold: None,
            directive_key: None,
        }))
    }

    fn make_arena_with_element(tag: &str, attrs: &[(&str, &str)]) -> (DomArena, NodeId) {
        let attributes: Vec<MLASTAttr> = attrs.iter().map(|(n, v)| make_attr(n, v)).collect();
        let mut builder = DomArenaBuilder::new();
        let doc_id = builder.push(DomNode::Document(DocumentData {
            id: 0,
            raw: String::new(),
            is_fragment: true,
            unknown_parse_error: None,
            children: vec![],
        }));
        let el_id = builder.push(DomNode::Element(ElementData {
            pretender_context: None,
            base: NodeBase {
                id: 1,
                uuid: "el-1".to_string(),
                raw: format!("<{tag}>"),
                offset: 0,
                line: 1,
                col: 1,
                node_name: tag.to_string(),
                parent: Some(doc_id),
                children: vec![],
                next_sibling: None,
                prev_sibling: None,
                depth: 1,
            },
            namespace: NamespaceURI::XHTML,
            element_type: ElementType::Html,
            is_fragment: false,
            attributes,
            has_spread_attr: false,
            block_behavior: None,
            rendered_away: None,
            rendered_raw_text: None,
            slot_target: None,
            is_pass_through_component: false,
            is_native_tag: None,
            written_name: None,
            pair_node_id: None,
            tag_open_char: "<".to_string(),
            tag_close_char: ">".to_string(),
            is_ghost: false,
            close_tag: None,
        }));
        if let Some(DomNode::Document(doc)) = builder.get_mut(doc_id) {
            doc.children.push(el_id);
        }
        (builder.finish(), el_id)
    }

    // --- regex_match tests ---

    #[test]
    fn plain_string_exact_match() {
        let result = regex_match("div", "div", false);
        assert!(result.is_some());
        assert_eq!(result.as_ref().unwrap()["$0"], "div");
    }

    #[test]
    fn plain_string_no_match() {
        assert!(regex_match("div", "span", false).is_none());
    }

    #[test]
    fn plain_string_case_insensitive() {
        assert!(regex_match("DIV", "div", true).is_some());
    }

    #[test]
    fn regex_literal_with_captures() {
        let result = regex_match("/^h([1-6])$/", "h3", false);
        assert!(result.is_some());
        let data = result.unwrap();
        assert_eq!(data["$0"], "h3");
        assert_eq!(data["$1"], "3");
    }

    #[test]
    fn regex_literal_with_a_named_group_of_another_syntax_is_unreadable() {
        let result = super::regex_match("/^data-(?P<name>[a-z]+)$/", "data-hoge", false);
        assert!(result.is_err());
    }

    #[test]
    fn a_pattern_that_only_javascript_reads_is_told_from_one_that_is_wrong() {
        let reason_of = |pattern: &str| super::regex_match(pattern, "a", false).unwrap_err().reason;
        let nested = format!("/{}a{}/", "(".repeat(256), ")".repeat(256));
        assert_eq!(
            reason_of(&nested),
            format!(
                "Invalid regular expression literal \"{nested}\": it has more groups, classes or quantifiers than the Rust \
                 engine reads"
            )
        );
        assert_eq!(reason_of("/(/"), "Invalid regular expression literal \"/(/\"");
    }

    #[test]
    fn regex_literal_no_match() {
        assert!(regex_match("/^h[1-6]$/", "div", false).is_none());
    }

    #[test]
    fn regex_literal_case_flag() {
        let result = regex_match("/^div$/i", "DIV", false);
        assert!(result.is_some());
    }

    #[test]
    fn regex_literal_js_named_groups() {
        let result = regex_match("/^data-(?<name>[a-z]+)$/", "data-hoge", false);
        assert!(result.is_some());
        let data = result.unwrap();
        assert_eq!(data["$1"], "hoge");
        assert_eq!(data["name"], "hoge");
    }

    #[test]
    fn empty_pattern_matches_nothing() {
        // TS: `if (!reg) return null`; a selector with an empty pattern has no such condition
        assert!(regex_match("", "", false).is_none());
        assert!(regex_match("", "div", false).is_none());
    }

    // --- uncombined_match tests ---

    #[test]
    fn match_by_node_name() {
        let (arena, id) = make_arena_with_element("div", &[]);
        let target = RegexTarget {
            node_name: Some("div"),
            attr_name: None,
            attr_value: None,
            combined_from: None,
        };
        let result = uncombined_match(&arena, id, &target, None);
        assert!(result.matched);
        assert_eq!(result.specificity, [0, 0, 1]);
    }

    #[test]
    fn plain_node_name_pattern_matches_the_whole_name() {
        // TS: `new RegExp(`^${pattern.trim()}$`)` for a pattern that is not `/…/`
        let target = RegexTarget {
            node_name: Some("div"),
            attr_name: None,
            attr_value: None,
            combined_from: None,
        };
        let (arena, id) = make_arena_with_element("mydiv", &[]);
        assert!(!uncombined_match(&arena, id, &target, None).matched);
        let (arena, id) = make_arena_with_element("divider", &[]);
        assert!(!uncombined_match(&arena, id, &target, None).matched);
    }

    #[test]
    fn empty_patterns_are_no_condition() {
        // TS tests `selector.nodeName`, `attrName` and `attrValue` for truthiness
        let (arena, id) = make_arena_with_element("div", &[("id", "a")]);
        let target = RegexTarget {
            node_name: Some(""),
            attr_name: Some(""),
            attr_value: Some(""),
            combined_from: None,
        };
        let result = uncombined_match(&arena, id, &target, None);
        assert!(result.matched);
        assert_eq!(result.specificity, [0, 0, 0]);
    }

    #[test]
    fn match_by_node_name_regex() {
        let (arena, id) = make_arena_with_element("h3", &[]);
        let target = RegexTarget {
            node_name: Some("/^h([1-6])$/"),
            attr_name: None,
            attr_value: None,
            combined_from: None,
        };
        let result = uncombined_match(&arena, id, &target, None);
        assert!(result.matched);
        assert_eq!(result.data["$1"], "3");
    }

    #[test]
    fn match_by_attr_name() {
        let (arena, id) = make_arena_with_element("div", &[("data-foo", "bar")]);
        let target = RegexTarget {
            node_name: None,
            attr_name: Some("/^data-/"),
            attr_value: None,
            combined_from: None,
        };
        let result = uncombined_match(&arena, id, &target, None);
        assert!(result.matched);
        assert_eq!(result.specificity[1], 1);
    }

    #[test]
    fn match_by_attr_value() {
        let (arena, id) = make_arena_with_element("input", &[("type", "text")]);
        let target = RegexTarget {
            node_name: None,
            attr_name: None,
            attr_value: Some("text"),
            combined_from: None,
        };
        let result = uncombined_match(&arena, id, &target, None);
        assert!(result.matched);
    }

    #[test]
    fn attr_name_matches_subset_of_attrs() {
        let (arena, id) = make_arena_with_element("div", &[("data-foo", "1"), ("class", "bar"), ("data-baz", "2")]);
        let target = RegexTarget {
            node_name: None,
            attr_name: Some("/^data-/"),
            attr_value: None,
            combined_from: None,
        };
        let result = uncombined_match(&arena, id, &target, None);
        assert!(result.matched);
        assert_eq!(result.specificity[1], 2); // 2 data- attrs matched
    }

    #[test]
    fn attr_name_and_value_both_must_match() {
        let (arena, id) = make_arena_with_element("input", &[("type", "text"), ("name", "foo")]);
        let target = RegexTarget {
            node_name: None,
            attr_name: Some("type"),
            attr_value: Some("email"),
            combined_from: None,
        };
        let result = uncombined_match(&arena, id, &target, None);
        // type matches attrName but "text" != "email" for attrValue, name doesn't match attrName
        assert!(!result.matched);
    }

    #[test]
    fn empty_selector_matches_any_element() {
        let (arena, id) = make_arena_with_element("div", &[]);
        let target = RegexTarget {
            node_name: None,
            attr_name: None,
            attr_value: None,
            combined_from: None,
        };
        let result = uncombined_match(&arena, id, &target, None);
        assert!(result.matched);
        assert_eq!(result.specificity, [0, 0, 0]);
    }

    #[test]
    fn no_match_wrong_node_name() {
        let (arena, id) = make_arena_with_element("span", &[]);
        let target = RegexTarget {
            node_name: Some("div"),
            attr_name: None,
            attr_value: None,
            combined_from: None,
        };
        let result = uncombined_match(&arena, id, &target, None);
        assert!(!result.matched);
    }

    #[test]
    fn match_node_name_and_attr() {
        let (arena, id) = make_arena_with_element("input", &[("type", "email")]);
        let target = RegexTarget {
            node_name: Some("input"),
            attr_name: Some("type"),
            attr_value: Some("email"),
            combined_from: None,
        };
        let result = uncombined_match(&arena, id, &target, None);
        assert!(result.matched);
        assert_eq!(result.specificity, [0, 1, 1]);
    }

    // --- regex_select integration ---

    #[test]
    fn regex_select_simple() {
        let (arena, id) = make_arena_with_element("div", &[("class", "foo")]);
        let selector = RegexSelector {
            node_name: Some("div".to_string()),
            attr_name: None,
            attr_value: None,
            combination: None,
        };
        let result = regex_select(&arena, id, &selector);
        assert!(result.matched);
        assert_eq!(result.selector, "div");
    }

    #[test]
    fn regex_select_with_attrs() {
        let (arena, id) = make_arena_with_element("input", &[("type", "email")]);
        let selector = RegexSelector {
            node_name: Some("input".to_string()),
            attr_name: Some("type".to_string()),
            attr_value: Some("email".to_string()),
            combination: None,
        };
        let result = regex_select(&arena, id, &selector);
        assert!(result.matched);
        assert_eq!(result.selector, "input[type=\"email\"]");
        assert_eq!(result.specificity, [0, 1, 1]);
    }

    #[test]
    fn regex_select_empty_matches_any() {
        let (arena, id) = make_arena_with_element("span", &[]);
        let selector = RegexSelector {
            node_name: None,
            attr_name: None,
            attr_value: None,
            combination: None,
        };
        let result = regex_select(&arena, id, &selector);
        assert!(result.matched);
        assert_eq!(result.specificity, [0, 0, 0]);
    }

    #[test]
    fn regex_select_no_match() {
        let (arena, id) = make_arena_with_element("span", &[]);
        let selector = RegexSelector {
            node_name: Some("div".to_string()),
            attr_name: None,
            attr_value: None,
            combination: None,
        };
        let result = regex_select(&arena, id, &selector);
        assert!(!result.matched);
    }

    // --- to_regex tests ---

    #[test]
    fn to_regex_plain_string() {
        // TS: new RegExp("^foo$") — the whole text, not a substring
        let re = to_regex("foo", false).unwrap();
        assert!(re.is_match("foo"));
        assert!(!re.is_match("foobar")); // not a substring match
        assert!(!re.is_match("barfoo")); // not a substring match
    }

    #[test]
    fn to_regex_reads_javascript() {
        // lookahead and a backreference, which the `regex` crate cannot read
        let re = to_regex("/^(?!no)/", false).unwrap();
        assert!(re.is_match("yes"));
        assert!(!re.is_match("no"));
        let re = to_regex(r"(a)\1", false).unwrap();
        assert!(re.is_match("aa"));
        // JS `\d` is ASCII
        let re = to_regex(r"\d", false).unwrap();
        assert!(re.is_match("7"));
        assert!(!re.is_match("\u{661}"));
        // a pattern that cannot be read matches nothing
        assert!(to_regex("(", false).is_err());
    }

    #[test]
    fn regex_match_gives_the_groups_of_javascript() {
        let groups = regex_match("/^data-(?<name>[a-z]+)-(\\d)$/", "data-foo-7", false).unwrap();
        assert_eq!(groups["$0"], "data-foo-7");
        assert_eq!(groups["$1"], "foo");
        assert_eq!(groups["$2"], "7");
        assert_eq!(groups["name"], "foo");
    }

    #[test]
    fn to_regex_trims_the_js_white_space() {
        // TS `pattern.trim()`: U+FEFF is stripped, U+0085 is not
        let re = to_regex("\u{FEFF}div\u{3000}", false).unwrap();
        assert!(re.is_match("div"));
        let re = to_regex("\u{85}div", false).unwrap();
        assert!(!re.is_match("div"));
        assert!(re.is_match("\u{85}div"));
    }

    #[test]
    fn to_regex_literal_flags_are_those_of_javascript() {
        // TS `regexParser`: a letter that is not a flag makes the string a plain pattern
        assert!(to_regex("/div/I", false).unwrap().is_match("/div/I"));
        assert!(!to_regex("/div/I", false).unwrap().is_match("div"));
        assert!(to_regex("/div/gi", false).unwrap().is_match("DIV"));
        assert!(to_regex("/a.b/s", false).unwrap().is_match("a\nb"));
        assert!(!to_regex("/b/y", false).unwrap().is_match("ab"));
        // `new RegExp` throws for a flag that is given twice
        assert!(to_regex("/div/gg", false).is_err());
        // a body-less literal is a plain pattern
        assert!(to_regex("//", false).is_ok());
    }

    #[test]
    fn to_regex_literal() {
        let re = to_regex("/^data-/", false).unwrap();
        assert!(re.is_match("data-foo"));
        assert!(!re.is_match("foo-data"));
    }

    #[test]
    fn to_regex_case_insensitive_flag() {
        let re = to_regex("/^div$/i", false).unwrap();
        assert!(re.is_match("DIV"));
        assert!(re.is_match("div"));
    }

    #[test]
    fn to_regex_case_insensitive_param() {
        let re = to_regex("div", true).unwrap();
        assert!(re.is_match("DIV"));
    }

    // --- serde deserialization ---

    #[test]
    fn deserialize_simple_selector() {
        let json = r#"{"nodeName": "div"}"#;
        let sel: RegexSelector = serde_json::from_str(json).unwrap();
        assert_eq!(sel.node_name.as_deref(), Some("div"));
        assert!(sel.combination.is_none());
    }

    #[test]
    fn deserialize_with_combination() {
        let json = r#"{
            "nodeName": "/^h[1-6]$/",
            "combination": {
                "combinator": ">",
                "nodeName": "section"
            }
        }"#;
        let sel: RegexSelector = serde_json::from_str(json).unwrap();
        assert_eq!(sel.node_name.as_deref(), Some("/^h[1-6]$/"));
        let combo = sel.combination.as_ref().unwrap();
        assert_eq!(combo.combinator, ">");
        assert_eq!(combo.node_name.as_deref(), Some("section"));
    }
}
