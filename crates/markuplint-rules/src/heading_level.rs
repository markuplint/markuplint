//! The HTML computed heading level of an element and what the markup tells of it, for the heading rules
//! (`require-h1`, `no-duplicate-h1`, `no-skipped-heading-level`).
//!
//! Ports `getPossibleHeadingLevels` and `getPossibleHeadingLevelPairs`
//! (`packages/@markuplint/ml-spec/src/algorithm/html/computed-heading-level.ts`) and `isTopHeading`
//! (`packages/@markuplint/rules/src/heading-level.ts`).
//!
//! The HTML Standard: "To get an element's computed heading offset given an element element: Let offset be 0. Let
//! inclusiveAncestor be element. While inclusiveAncestor is not null: Let nextOffset be 0. If inclusiveAncestor is an
//! HTML element and has a headingoffset attribute, then parse its value using the rules for parsing non-negative
//! integers. If the result of parsing the value is not an error, then set nextOffset to that value. Set offset to
//! offset + nextOffset. If inclusiveAncestor is an HTML element and has a headingreset attribute, then return offset.
//! Set inclusiveAncestor to the parent node of inclusiveAncestor within the flat tree." TS follows the HTML tree and a
//! shadow root to its host, not the flat tree: `headingoffset` on a slot that takes a light child is not read.
//!
//! markuplint does not decide what the markup does not tell: an offset that code may give (a value known only at run
//! time, a spread attribute, a component that no pretender resolved) and the offset of the usage site above a file
//! that is a part of a page or the content of a `template` element are any of 0 to 8 (8 makes every heading level 9).
//! That is a decision of markuplint, not text of the specification. Two headings below the same unknown ancestor
//! share its offset, so a pair is read together with the shared offset taken at 0.
//!
//! Known limitation: TS also takes an attribute that is not written on the element that a component stands for by
//! its `as` attribute (`fromAsAttribute`) and a kebab-case Vue component (`tagNameKind`) as not known; the Rust DOM
//! records neither.
//!
//! <https://html.spec.whatwg.org/multipage/sections.html#get-an-element%27s-computed-heading-offset>
//! <https://html.spec.whatwg.org/multipage/sections.html#get-an-element%27s-computed-heading-level>

use std::collections::BTreeSet;

use markuplint_core::mlast::NamespaceURI;
use markuplint_dom::arena::{DomArena, NodeId};
use markuplint_dom::helpers::{attr_value, get_attr_node_from_el};
use markuplint_dom::node::{DomNode, ElementData};
use markuplint_dom::pretender::PretenderContext;
use markuplint_types::spec::aria::ARIAVersion;
use markuplint_types::spec::types::MLMLSpec;

use crate::aria::computed_props::get_computed_aria_props;
use crate::aria::computed_role::get_computed_role;
use crate::helpers::is_unresolved_component;
use crate::tree_scope::{
    ShadowRootAttachment, TreeRoot, Trees, attribute_may_be_set_by_code, declarative_shadow_root_attachment,
    shadow_host,
};

/// Any offset from this one on gives every heading the level 9 (the lowest rank is 1), so an offset that is not known
/// has nine values to try.
const MAX_OFFSET: u32 = 8;

/// The rank of an HTML `h1`–`h6` element (1–6), or `None` for any other element.
#[must_use]
pub fn heading_rank(el: &ElementData) -> Option<u32> {
    if el.namespace != NamespaceURI::XHTML {
        return None;
    }
    match el.base.node_name.to_ascii_lowercase().as_str() {
        "h1" => Some(1),
        "h2" => Some(2),
        "h3" => Some(3),
        "h4" => Some(4),
        "h5" => Some(5),
        "h6" => Some(6),
        _ => None,
    }
}

/// TS `MLElement#mayHaveUnknownAttribute`: code may set or override the attribute
/// ([`attribute_may_be_set_by_code`]), or the element is a component that no pretender resolved, which renders what
/// the markup does not show.
#[must_use]
pub fn may_have_unknown_attribute(el: &ElementData, name: &str) -> bool {
    if attribute_may_be_set_by_code(el, name) {
        return true;
    }
    let pretended = matches!(el.pretender_context, Some(PretenderContext::Pretender(_)));
    is_unresolved_component(el) && (pretended || !el.is_pass_through_component)
}

/// One inclusive ancestor of the walk, or the top of a tree whose usage site is not known.
#[derive(Clone, Copy, PartialEq, Eq)]
enum Source {
    Element(NodeId),
    Top(TreeRoot),
}

#[derive(Clone, Copy)]
struct WalkStep {
    source: Source,
    /// The `headingoffset` that is known (0 when there is none, or when it is not known).
    known: u32,
    /// The `headingoffset` is not known: any of 0 to 8.
    unknown_offset: bool,
    /// The `headingreset` is not known: the walk may stop here.
    unknown_reset: bool,
}

/// What the walk may add, from the top of the steps down.
#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
struct Outcome {
    offset: u32,
    /// The walk goes on above the top of the steps (no `headingreset` stopped it).
    reaches_above: bool,
}

/// How a tree that is a part of a page is read.
#[derive(Clone, Copy, Default)]
pub struct LevelOptions {
    /// Read a part of a page or the content of a `template` element as a document of its own: the usage site above it
    /// adds no offset (TS `fragmentAsDocument`, for `in-document-fragment` of `no-duplicate-h1`).
    pub fragment_as_document: bool,
}

/// The reader of the heading levels of one document.
pub struct HeadingLevels<'a> {
    arena: &'a DomArena,
    spec: &'a MLMLSpec,
    trees: &'a Trees<'a>,
}

impl<'a> HeadingLevels<'a> {
    #[must_use]
    pub fn new(arena: &'a DomArena, spec: &'a MLMLSpec, trees: &'a Trees<'a>) -> Self {
        Self { arena, spec, trees }
    }

    fn element(&self, id: NodeId) -> Option<&'a ElementData> {
        self.arena.get(id).and_then(DomNode::as_element)
    }

    /// TS `getHeadingOffsetParent`: the parent element in the HTML tree, and the host above a shadow root.
    fn heading_offset_parent(&self, id: NodeId) -> Option<NodeId> {
        if let Some(parent) = self.trees.tree_parent_element(id) {
            return Some(parent);
        }
        match self.trees.root_of(id) {
            TreeRoot::Content(template)
                if declarative_shadow_root_attachment(self.arena, self.spec, template)
                    == ShadowRootAttachment::Attached =>
            {
                shadow_host(self.arena, template)
            }
            _ => None,
        }
    }

    /// TS `collectSteps`: from the element up to the one with a `headingreset` that is known (inclusive), or to the
    /// top of the tree and then the top of a part of a page.
    fn collect_steps(&self, el: NodeId, options: LevelOptions) -> Vec<WalkStep> {
        let mut steps = Vec::new();
        let mut current = Some(el);
        let mut top = el;
        while let Some(id) = current {
            top = id;
            let mut step = WalkStep {
                source: Source::Element(id),
                known: 0,
                unknown_offset: false,
                unknown_reset: false,
            };
            let mut reset = false;
            if let Some(ancestor) = self.element(id)
                && ancestor.namespace == NamespaceURI::XHTML
            {
                let offset = get_attr_node_from_el(ancestor, "headingoffset");
                if may_have_unknown_attribute(ancestor, "headingoffset")
                    || offset.is_some_and(|attr| attr.is_dynamic_value == Some(true))
                {
                    step.unknown_offset = true;
                } else if let Some(attr) = offset {
                    step.known = parse_non_negative_integer(attr_value(attr)).unwrap_or(0);
                }
                let reset_attr = get_attr_node_from_el(ancestor, "headingreset");
                if may_have_unknown_attribute(ancestor, "headingreset")
                    || reset_attr.is_some_and(|attr| attr.is_dynamic_value == Some(true))
                {
                    step.unknown_reset = true;
                } else if reset_attr.is_some() {
                    reset = true;
                }
            }
            steps.push(step);
            if reset {
                return steps;
            }
            current = self.heading_offset_parent(id);
        }
        // The walk reached the top of the tree: a file that is a part of a page has the ancestors of its usage site
        // above it, and so has the content of a `template` element, which is inserted where the markup does not tell
        let root = self.trees.root_of(top);
        let usage_site_unknown = match root {
            TreeRoot::Document | TreeRoot::NoTree(_) => self.arena.is_fragment(),
            TreeRoot::Content(_) => true,
        };
        if !options.fragment_as_document && usage_site_unknown {
            steps.push(WalkStep {
                source: Source::Top(root),
                known: 0,
                unknown_offset: true,
                unknown_reset: false,
            });
        }
        steps
    }

    /// TS `getPossibleHeadingLevels`: the levels from 1 to 9 that an HTML `h1`–`h6` may have, ascending, or `None` for
    /// any other element.
    #[must_use]
    pub fn possible_levels(&self, el: NodeId, options: LevelOptions) -> Option<Vec<u32>> {
        let rank = heading_rank(self.element(el)?)?;
        let levels: BTreeSet<u32> = fold_steps(&self.collect_steps(el, options), false)
            .into_iter()
            .map(|outcome| (rank + outcome.offset).min(9))
            .collect();
        Some(levels.into_iter().collect())
    }

    /// TS `getPossibleHeadingLevelPairs`: the levels that the heading lead and the heading after it may have
    /// together. An offset that the markup does not tell and that both have above them is one value for both, taken
    /// at 0.
    #[must_use]
    pub fn possible_level_pairs(&self, lead: NodeId, heading: NodeId) -> Option<Vec<(u32, u32)>> {
        let lead_rank = heading_rank(self.element(lead)?)?;
        let heading_rank = heading_rank(self.element(heading)?)?;
        let lead_steps = self.collect_steps(lead, LevelOptions::default());
        let heading_steps = self.collect_steps(heading, LevelOptions::default());

        // The inclusive ancestors that both walks go through, from the top down
        let shared_count = lead_steps
            .iter()
            .rev()
            .zip(heading_steps.iter().rev())
            .take_while(|(a, b)| a.source == b.source)
            .count();
        let shared = &lead_steps[lead_steps.len() - shared_count..];
        let lead_own = &lead_steps[..lead_steps.len() - shared_count];
        let heading_own = &heading_steps[..heading_steps.len() - shared_count];

        let shared_at_zero = unique_offsets(&fold_steps(shared, true));
        let shared_any = unique_offsets(&fold_steps(shared, false));

        let mut pairs = BTreeSet::new();
        let mut add = |lead_offset: u32, heading_offset: u32| {
            pairs.insert(((lead_rank + lead_offset).min(9), (heading_rank + heading_offset).min(9)));
        };
        for a in fold_steps(lead_own, false) {
            for b in fold_steps(heading_own, false) {
                match (a.reaches_above, b.reaches_above) {
                    (true, true) => shared_at_zero.iter().for_each(|&s| add(a.offset + s, b.offset + s)),
                    (true, false) => shared_any.iter().for_each(|&s| add(a.offset + s, b.offset)),
                    (false, true) => shared_any.iter().for_each(|&s| add(a.offset, b.offset + s)),
                    (false, false) => add(a.offset, b.offset),
                }
            }
        }
        Some(pairs.into_iter().collect())
    }

    /// TS `isTopHeading`: whether the element counts as a level-1 heading: accessibility heading level 1, or HTML
    /// computed level 1 while the computed role is still `heading`. `None` when the HTML computed level may be 1 and
    /// may be another.
    #[must_use]
    pub fn is_top_heading(&self, el: NodeId, version: ARIAVersion, options: LevelOptions) -> Option<bool> {
        if accessibility_heading_level(self.spec, self.arena, el, version) == Some(1) {
            return Some(true);
        }
        let Some(levels) = self.possible_levels(el, options) else {
            return Some(false);
        };
        if !levels.contains(&1) {
            return Some(false);
        }
        let role = get_computed_role(self.spec, self.arena, el, version, false).role;
        if role.is_none_or(|role| role.name != "heading") {
            return Some(false);
        }
        (levels.len() == 1).then_some(true)
    }
}

/// TS `getAccessibilityHeadingLevel`: the accessibility-exposed heading level when the computed role is `heading`.
/// A native heading gets its tag rank under the current HTML-AAM; a non-native `role="heading"` without a usable
/// `aria-level` has none in ARIA 1.2/1.3.
///
/// <https://w3c.github.io/html-aam/#el-h1-h6>
#[must_use]
pub fn accessibility_heading_level(spec: &MLMLSpec, arena: &DomArena, el: NodeId, version: ARIAVersion) -> Option<u32> {
    let role = get_computed_role(spec, arena, el, version, false).role?;
    if role.name != "heading" {
        return None;
    }
    let props = get_computed_aria_props(spec, arena, el, version);
    let value = props.into_iter().find(|prop| prop.name == "aria-level")?.value?;
    // JS `Number()` of the trimmed text: an integer of 1 or more
    let level: f64 = value.trim().parse().ok()?;
    if level.fract() != 0.0 || level < 1.0 || level > f64::from(u32::MAX) {
        return None;
    }
    #[allow(clippy::cast_possible_truncation, clippy::cast_sign_loss)]
    Some(level as u32)
}

/// TS `foldSteps`: the offsets that the steps may add, summed from the top down; a step with an unknown
/// `headingreset` may stop the walk, so what is above it may also add nothing.
fn fold_steps(steps: &[WalkStep], unknown_offset_as_zero: bool) -> Vec<Outcome> {
    let mut outcomes = BTreeSet::from([Outcome {
        offset: 0,
        reaches_above: true,
    }]);
    for step in steps.iter().rev() {
        let values: Vec<u32> = if !step.unknown_offset {
            vec![step.known]
        } else if unknown_offset_as_zero {
            vec![0]
        } else {
            (0..=MAX_OFFSET).collect()
        };
        let mut next = BTreeSet::new();
        for value in values {
            for outcome in &outcomes {
                next.insert(Outcome {
                    offset: outcome.offset.saturating_add(value).min(MAX_OFFSET),
                    reaches_above: outcome.reaches_above,
                });
            }
            if step.unknown_reset {
                next.insert(Outcome {
                    offset: value.min(MAX_OFFSET),
                    reaches_above: false,
                });
            }
        }
        outcomes = next;
    }
    outcomes.into_iter().collect()
}

fn unique_offsets(outcomes: &[Outcome]) -> Vec<u32> {
    let offsets: BTreeSet<u32> = outcomes.iter().map(|outcome| outcome.offset).collect();
    offsets.into_iter().collect()
}

/// The rules for parsing non-negative integers: leading ASCII whitespace skipped, a sign allowed, what follows the
/// digits ignored. `-0` is 0. A value too large for `u32` is more than any offset that matters.
///
/// <https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#rules-for-parsing-non-negative-integers>
fn parse_non_negative_integer(text: &str) -> Option<u32> {
    let rest = text.trim_start_matches(['\t', '\n', '\x0C', '\r', ' ']);
    let (negative, rest) = match rest.as_bytes().first() {
        Some(b'-') => (true, &rest[1..]),
        Some(b'+') => (false, &rest[1..]),
        _ => (false, rest),
    };
    let digits = &rest[..rest.bytes().take_while(u8::is_ascii_digit).count()];
    if digits.is_empty() {
        return None;
    }
    let value = digits.parse::<u32>().unwrap_or(u32::MAX);
    if negative && value != 0 {
        return None;
    }
    Some(value)
}

#[cfg(test)]
mod tests;
