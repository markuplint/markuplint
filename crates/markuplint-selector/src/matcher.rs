//! CSS selector matcher.
//!
//! Corresponds to the matching logic in `@markuplint/selector/src/selector.ts`.

use std::borrow::Cow;
use std::cell::Cell;

use markuplint_core::mlast::{ElementType, MLASTAttr, MLASTHTMLAttr, NamespaceURI};
use markuplint_dom::arena::{DomArena, NodeId};
use markuplint_dom::node::{DomNode, ElementData};
use markuplint_dom::pretender::ElementIdentity;
use markuplint_types::spec::aria::ARIAVersion;
use markuplint_types::spec::lookup::get_spec_by_tag_name;
use markuplint_types::spec::types::MLMLSpec;

use crate::aria_resolver::AriaResolver;
use crate::ast::{
    AttrOperator, AttributeSelector, Combinator, ComplexSelector, CompoundSelector, DisplaySizeOperator,
    PseudoClassSelector, SelectorList, SimpleSelector, Specificity,
};
use crate::extended::{self, ModelEntry};

#[derive(Debug, Clone)]
pub struct MatchResult {
    pub matched: bool,
    pub specificity: Specificity,
    /// The selector does not match, and the markup does not decide whether it would (TS
    /// `SelectorUnmatchedResult#unknown`): see [`MatchState::Unknown`]. Never set with `matched`.
    pub unknown: bool,
}

impl MatchResult {
    fn matched(specificity: Specificity) -> Self {
        Self {
            matched: true,
            specificity,
            unknown: false,
        }
    }

    fn unmatched() -> Self {
        Self {
            matched: false,
            specificity: [0, 0, 0],
            unknown: false,
        }
    }

    fn unknown(specificity: Specificity) -> Self {
        Self {
            matched: false,
            specificity,
            unknown: true,
        }
    }
}

/// The three outcomes of a selector (TS `Selector#matchWithUnknown`, `MLElement#matchState`): it holds, it does
/// not, or the markup does not decide it.
///
/// The markup does not decide a condition on the value of an attribute that is known only when it is rendered
/// (`type={t}`, `is_dynamic_value`), nor one on an attribute that code may set or override
/// ([`markuplint_dom::helpers::attribute_may_be_set_by_code`]: a spread attribute, a component that its `as`
/// attribute makes stand for an element). The same holds for `.class`, `#id`, `:display-size()`, `:model()`, `:role()`
/// and `:heading()`. The parts combine as three-valued logic does: a compound selector fails when any part fails,
/// `:not()` of what is not decided is not decided, and a list, `:is()`, `:where()`, `:has()` and `:model()` hold when
/// any item holds.
///
/// [`matches`] and [`match_specificity`] read [`MatchState::Unknown`] as not matched, as TS `Selector#match` does; a
/// reader whose match means that nothing is to be reported asks [`may_match`].
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum MatchState {
    /// The selector holds, with the highest specificity of the selectors of the list that hold.
    Matched(Specificity),
    /// The markup does not decide the selector, with the highest specificity of the ones that are not decided.
    Unknown(Specificity),
    /// The selector does not hold.
    Unmatched,
}

/// The outcome of one part of a selector.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Tri {
    Yes,
    No,
    Unknown,
}

/// What one selector evaluation reads besides the element under test.
#[derive(Clone, Copy)]
struct Ctx<'a> {
    arena: &'a DomArena,
    scope: NodeId,
    spec: Option<&'a MLMLSpec>,
    aria: Option<&'a dyn AriaResolver>,
    /// The element read with its original identity (TS `matchMLSelector`'s second
    /// phase, which hides the pretender of the element under test only).
    original_of: Option<NodeId>,
    /// The element under test, and whether the first phase asked for its accessible name. An element has one name (TS
    /// `MLElement#getAccessibleName` computes it once), so the second phase reads the one that the first did.
    name_read: Option<(NodeId, &'a Cell<bool>)>,
}

impl<'a> Ctx<'a> {
    /// Compared by arena index: `base.id` is a separately stored copy that hand-built arenas
    /// do not keep in step with the index.
    fn identity(&self, el: &'a ElementData, node_id: NodeId) -> ElementIdentity<'a> {
        el.identity(self.original_of == Some(node_id))
    }

    /// What `read` reads of the document that this phase of the match sees.
    fn read_document<R>(&self, read: impl FnOnce(&DomArena) -> R) -> R {
        match self.original_of {
            Some(id) => self.arena.with_original(id, read),
            None => read(self.arena),
        }
    }
}

/// `scope` is the element for `:scope` resolution; when `None`, the queried
/// element is its own scope. `spec` enables `:model()`; `aria` enables
/// `:role()`, `:aria()` and `:heading()`. When a required source is absent, the dependent
/// pseudo-class never matches.
///
/// A pretended element matches with either identity, as TS `Element#matches`
/// does (see [`match_specificity`]).
pub fn matches(
    selector: &SelectorList,
    arena: &DomArena,
    node_id: NodeId,
    scope: Option<NodeId>,
    spec: Option<&MLMLSpec>,
    aria: Option<&dyn AriaResolver>,
) -> bool {
    match_specificity(selector, arena, node_id, scope, spec, aria).is_some()
}

/// The highest specificity among the matching selectors of the list.
///
/// Mirrors TS `MLElement#matchMLSelector`: an element that pretends to be another
/// is matched first with the pretender identity (so `button` matches an
/// `<x-btn>` pretending to be a button), then, when that fails, with its
/// original identity (so `x-btn` still matches it). Only the element under test
/// changes identity in the second phase; its ancestors and siblings keep the
/// pretender identity, as TS hides the pretender of that element alone. `:role()`
/// and `:aria()` read the whole document, so they are computed on one in which
/// the element does not pretend ([`DomArena::with_original`]).
///
/// See [`matches`] for parameter semantics.
pub fn match_specificity(
    selector: &SelectorList,
    arena: &DomArena,
    node_id: NodeId,
    scope: Option<NodeId>,
    spec: Option<&MLMLSpec>,
    aria: Option<&dyn AriaResolver>,
) -> Option<Specificity> {
    match match_state(selector, arena, node_id, scope, spec, aria) {
        MatchState::Matched(specificity) => Some(specificity),
        MatchState::Unknown(_) | MatchState::Unmatched => None,
    }
}

/// The outcome of the selector for the element, telling a selector that the markup does not decide from one that
/// does not hold (see [`MatchState`]). A pretended element is matched with either identity as
/// [`match_specificity`] does; it is not decided when it does not match with either and is not decided with one.
///
/// See [`matches`] for parameter semantics.
pub fn match_state(
    selector: &SelectorList,
    arena: &DomArena,
    node_id: NodeId,
    scope: Option<NodeId>,
    spec: Option<&MLMLSpec>,
    aria: Option<&dyn AriaResolver>,
) -> MatchState {
    let is_name_read = Cell::new(false);
    let mut ctx = Ctx {
        arena,
        scope: scope.unwrap_or(node_id),
        spec,
        aria,
        original_of: None,
        name_read: Some((node_id, &is_name_read)),
    };
    let pretends = arena
        .get(node_id)
        .and_then(DomNode::as_element)
        .is_some_and(|el| el.pretended().is_some());
    let first = best_state(selector, node_id, &ctx);
    if !pretends || matches!(first, MatchState::Matched(_)) {
        return first;
    }
    ctx.original_of = Some(node_id);
    match (first, best_state(selector, node_id, &ctx)) {
        (_, second @ MatchState::Matched(_)) => second,
        (MatchState::Unknown(a), MatchState::Unknown(b)) => MatchState::Unknown(a.max(b)),
        (unknown @ MatchState::Unknown(_), _) | (_, unknown @ MatchState::Unknown(_)) => unknown,
        _ => MatchState::Unmatched,
    }
}

/// TS `MLElement#mayMatch`: whether the element matches the selector, or the markup does not decide it
/// ([`MatchState::Unknown`]). A reader whose match means that nothing is to be reported (an element that is
/// required, a permitted ancestor) asks this, so that what the markup does not tell is not reported.
///
/// See [`matches`] for parameter semantics.
pub fn may_match(
    selector: &SelectorList,
    arena: &DomArena,
    node_id: NodeId,
    scope: Option<NodeId>,
    spec: Option<&MLMLSpec>,
    aria: Option<&dyn AriaResolver>,
) -> bool {
    !matches!(
        match_state(selector, arena, node_id, scope, spec, aria),
        MatchState::Unmatched
    )
}

fn best_state(selector: &SelectorList, node_id: NodeId, ctx: &Ctx<'_>) -> MatchState {
    let mut matched: Option<Specificity> = None;
    let mut unknown: Option<Specificity> = None;
    for sel in &selector.selectors {
        let result = match_complex(sel, node_id, ctx);
        if result.matched {
            matched = Some(matched.map_or(result.specificity, |best| best.max(result.specificity)));
        } else if result.unknown {
            unknown = Some(unknown.map_or(result.specificity, |best| best.max(result.specificity)));
        }
    }
    match (matched, unknown) {
        (Some(specificity), _) => MatchState::Matched(specificity),
        (None, Some(specificity)) => MatchState::Unknown(specificity),
        (None, None) => MatchState::Unmatched,
    }
}

/// The outcome of a list inside a pseudo-class argument, in the same phase (identity) as the outer match: it holds when any item holds, and is not decided when none
/// holds and one is not decided.
fn list_state(selector: &SelectorList, node_id: NodeId, ctx: &Ctx<'_>) -> Tri {
    let mut state = Tri::No;
    for sel in &selector.selectors {
        let result = match_complex(sel, node_id, ctx);
        if result.matched {
            return Tri::Yes;
        }
        if result.unknown {
            state = Tri::Unknown;
        }
    }
    state
}

/// A complex selector: the subject, then each compound to its left through its combinator. A compound that the
/// markup does not decide makes the selector not decided, unless another part fails (TS `SelectorTarget#match`, which
/// keeps `unknown` through a combinator only when the combinator does not fail).
fn match_complex(selector: &ComplexSelector, node_id: NodeId, ctx: &Ctx<'_>) -> MatchResult {
    let result = match_compound(&selector.subject, node_id, ctx);
    if !result.matched && !result.unknown {
        return result;
    }
    combine(&result, &match_chain(&selector.chain, node_id, ctx))
}

/// The result of a compound joined to what the compounds to the left of it give: it fails when either fails, is
/// not decided when either is not, and its specificity is the sum.
fn combine(compound: &MatchResult, rest: &MatchResult) -> MatchResult {
    if !rest.matched && !rest.unknown {
        return MatchResult::unmatched();
    }
    let mut specificity = compound.specificity;
    add_specificity(&mut specificity, &rest.specificity);
    if compound.unknown || rest.unknown {
        MatchResult::unknown(specificity)
    } else {
        MatchResult::matched(specificity)
    }
}

/// TS `#matchCombinator`: whether the compounds of `chain` (the nearest first) match leftward from `current`, an
/// element that the compound to the right of them matches or may match. A descendant or subsequent-sibling
/// combinator tries every element that it relates, each with the compounds to the left of it, as TS does
/// (`target.match` of each ancestor or sibling): the first that matches decides, and when none does, one that the
/// markup does not decide makes the result not decided.
fn match_chain(chain: &[(Combinator, CompoundSelector)], current: NodeId, ctx: &Ctx<'_>) -> MatchResult {
    let Some(((combinator, compound), rest)) = chain.split_first() else {
        return MatchResult::matched([0, 0, 0]);
    };
    // One candidate: the compound at it, joined to the rest of the chain from it
    let try_at = |id: NodeId| {
        let r = match_compound(compound, id, ctx);
        if !r.matched && !r.unknown {
            return r;
        }
        combine(&r, &match_chain(rest, id, ctx))
    };
    // The scope at the top of a tree, as a parent ([`scope_as_parent`]), with the rest of the chain from it
    let try_scope =
        |top: NodeId| scope_as_parent(compound, top, ctx).map(|r| combine(&r, &match_chain(rest, ctx.scope, ctx)));
    match combinator {
        Combinator::Descendant | Combinator::SubsequentSibling => {
            let step = |id: NodeId| match combinator {
                Combinator::Descendant => tree_parent(ctx, id),
                _ => ctx.arena.prev_element_sibling(id),
            };
            let mut undecided: Option<MatchResult> = None;
            let mut last = current;
            let mut next = step(current);
            while let Some(id) = next {
                let r = try_at(id);
                if r.matched {
                    return r;
                }
                if r.unknown && undecided.is_none() {
                    undecided = Some(r);
                }
                last = id;
                next = step(id);
            }
            if *combinator == Combinator::Descendant
                && let Some(r) = try_scope(last).filter(|r| r.matched)
            {
                return r;
            }
            undecided.unwrap_or_else(MatchResult::unmatched)
        }
        Combinator::Child => match tree_parent(ctx, current) {
            Some(parent_id) => try_at(parent_id),
            None => try_scope(current).unwrap_or_else(MatchResult::unmatched),
        },
        Combinator::NextSibling => ctx
            .arena
            .prev_element_sibling(current)
            .map_or_else(MatchResult::unmatched, try_at),
    }
}

fn match_compound(compound: &CompoundSelector, node_id: NodeId, ctx: &Ctx<'_>) -> MatchResult {
    let Some(node) = ctx.arena.get(node_id) else {
        return MatchResult::unmatched();
    };
    let Some(el) = node.as_element() else {
        return MatchResult::unmatched();
    };
    let read = ReadElement {
        el,
        identity: ctx.identity(el, node_id),
    };
    let identity = read.identity;

    if compound.parts.is_empty() && node_id != ctx.scope {
        return MatchResult::unmatched();
    }

    let mut specificity: Specificity = [0, 0, 0];
    // Whether a part tested so far is not decided by the markup. A part that fails makes the compound selector fail,
    // whatever the others are.
    let mut unknown = false;

    for part in &compound.parts {
        let state = match part {
            // Universal matches everything — no specificity contribution
            SimpleSelector::Universal => Tri::Yes,
            SimpleSelector::Type(name) => {
                specificity[2] += 1;
                if type_name_matches(name, &identity, ctx) {
                    Tri::Yes
                } else {
                    Tri::No
                }
            }
            SimpleSelector::Id(id) => {
                specificity[0] += 1;
                read.id_state(id)
            }
            SimpleSelector::Class(class) => {
                specificity[1] += 1;
                read.class_state(class)
            }
            SimpleSelector::Attribute(attr_sel) => {
                specificity[1] += 1;
                read.attr_state(attr_sel)
            }
            SimpleSelector::PseudoClass(pseudo) => {
                let r = match_pseudo_class(pseudo, node_id, ctx);
                add_specificity(&mut specificity, &r.specificity);
                if r.matched {
                    Tri::Yes
                } else if r.unknown {
                    Tri::Unknown
                } else {
                    Tri::No
                }
            }
            SimpleSelector::Namespace(ns) => {
                let expected = if ns == "svg" {
                    NamespaceURI::SVG
                } else {
                    NamespaceURI::MathML
                };
                // Namespace doesn't contribute to specificity
                if *identity.namespace == expected {
                    Tri::Yes
                } else {
                    Tri::No
                }
            }
        };
        match state {
            Tri::Yes => {}
            Tri::No => return MatchResult::unmatched(),
            Tri::Unknown => unknown = true,
        }
    }

    if unknown {
        MatchResult::unknown(specificity)
    } else {
        MatchResult::matched(specificity)
    }
}

/// Whether the type name of a selector stands for the element. Port of TS `typeNameMatches`.
///
/// HTML names its elements case-insensitively, but a document that tells the case of a tag name
/// apart (JSX) has `<foobar>` and `<FooBar>` as two names, and a foreign element or a component
/// keeps the case it is written in. A document that resolves a component by any spelling of its
/// name (Vue) compares a component's name as Vue does ([`vue_tag_name_matches`]), a native element
/// only by its name in lower case, and an HTML element it does not know by any case of a name of one
/// word. What is native is what the parser says of the name as written, else what the spec has.
/// `:display-size()`: whether the element is a `<select>` of HTML (not a component named so) whose
/// display size compares to `value` as `operator` says. The attributes are read as written; one the
/// framework does not output is not there.
fn display_size_state(node_id: NodeId, ctx: &Ctx<'_>, operator: DisplaySizeOperator, value: f64) -> Tri {
    let Some(el) = ctx.arena.get(node_id).and_then(DomNode::as_element) else {
        return Tri::No;
    };
    let identity = ctx.identity(el, node_id);
    let component = ctx.arena.settings().component_name_variants
        && matches!(identity.namespace, NamespaceURI::XHTML)
        && !matches!(identity.element_type, ElementType::Html);
    if component || !matches!(identity.namespace, NamespaceURI::XHTML) || !type_name_matches("select", &identity, ctx) {
        return Tri::No;
    }
    let mut size: Option<&str> = None;
    let mut has_multiple = false;
    // TS `readDisplaySize`: the `size` that is read is the first one, and its code is not the value
    let mut unknown = false;
    for attr in identity.attributes {
        let MLASTAttr::HTMLAttr(attr) = attr else {
            continue;
        };
        if markuplint_dom::helpers::is_absent(attr) {
            continue;
        }
        if markuplint_dom::helpers::is_named_by(el, attr, "size") {
            if size.is_none() && attr.is_dynamic_value == Some(true) {
                unknown = true;
            }
            size = size.or(Some(markuplint_dom::helpers::attr_value(attr)));
        } else if markuplint_dom::helpers::is_named_by(el, attr, "multiple") {
            has_multiple = true;
        }
    }
    let read = ReadElement { el, identity };
    if unknown || read.may_be_set("size") || read.may_be_set("multiple") {
        return Tri::Unknown;
    }
    let display_size = select_display_size(size, has_multiple);
    let holds = match operator {
        DisplaySizeOperator::Equal => (display_size - value).abs() < f64::EPSILON,
        DisplaySizeOperator::Greater => display_size > value,
        DisplaySizeOperator::GreaterOrEqual => display_size >= value,
        DisplaySizeOperator::Less => display_size < value,
        DisplaySizeOperator::LessOrEqual => display_size <= value,
    };
    if holds { Tri::Yes } else { Tri::No }
}

/// TS `getSelectDisplaySize` of `@markuplint/ml-spec`: the `size` of a `<select>` parsed by the
/// rules for parsing non-negative integers, else 4 with `multiple` and 1 without.
///
/// See <https://html.spec.whatwg.org/multipage/form-elements.html#concept-select-size>.
#[must_use]
pub fn select_display_size(size: Option<&str>, has_multiple: bool) -> f64 {
    parse_non_negative_integer(size.unwrap_or("")).unwrap_or(if has_multiple { 4.0 } else { 1.0 })
}

/// TS `parseNonNegativeInteger`: leading ASCII whitespace, an optional sign and the digits that
/// follow; anything after them is ignored, and a negative value other than zero is none.
fn parse_non_negative_integer(text: &str) -> Option<f64> {
    let rest = text.trim_start_matches(['\t', '\n', '\x0C', '\r', ' ']);
    let (negative, rest) = match rest.as_bytes().first() {
        Some(b'-') => (true, &rest[1..]),
        Some(b'+') => (false, &rest[1..]),
        _ => (false, rest),
    };
    let digits: &str = &rest[..rest.bytes().take_while(u8::is_ascii_digit).count()];
    if digits.is_empty() {
        return None;
    }
    let value = digits.parse::<f64>().ok()?;
    if negative && value != 0.0 {
        return None;
    }
    Some(value)
}

/// Whether the type name of a selector, or a name a user writes for an element, stands for the
/// element (see [`type_name_matches`]), read with its effective identity or with `original` the one
/// it had before it pretended.
#[must_use]
pub fn type_name_matches_node(
    name: &str,
    arena: &DomArena,
    node_id: NodeId,
    spec: Option<&MLMLSpec>,
    original: bool,
) -> bool {
    let Some(el) = arena.get(node_id).and_then(DomNode::as_element) else {
        return false;
    };
    let ctx = Ctx {
        arena,
        scope: node_id,
        spec,
        aria: None,
        original_of: original.then_some(node_id),
        name_read: None,
    };
    type_name_matches(name, &ctx.identity(el, node_id), &ctx)
}

fn type_name_matches(name: &str, identity: &ElementIdentity<'_>, ctx: &Ctx<'_>) -> bool {
    let settings = ctx.arena.settings();
    let html_namespace = matches!(identity.namespace, NamespaceURI::XHTML);
    let html_element = html_namespace && matches!(identity.element_type, ElementType::Html);
    if settings.component_name_variants && html_namespace {
        if !html_element {
            return vue_tag_name_matches(name, identity.node_name);
        }
        let native = identity.is_native_tag.unwrap_or_else(|| {
            ctx.spec.is_some_and(|spec| {
                get_spec_by_tag_name(spec, identity.node_name, "http://www.w3.org/1999/xhtml").is_some()
            })
        });
        if native {
            return name == identity.node_name;
        }
        return !has_camel_hump(name) && name.eq_ignore_ascii_case(identity.node_name);
    }
    if html_element && !settings.tag_name_case_sensitive {
        return identity.node_name.eq_ignore_ascii_case(name);
    }
    identity.node_name == name
}

/// TS `/[a-z\d][A-Z]/`: a lower-case letter or a digit followed by an upper-case letter.
fn has_camel_hump(name: &str) -> bool {
    name.as_bytes()
        .windows(2)
        .any(|pair| (pair[0].is_ascii_lowercase() || pair[0].is_ascii_digit()) && pair[1].is_ascii_uppercase())
}

/// TS `vueTagNameMatches` of `@markuplint/shared`: whether a name written for a component (a
/// selector, the `tag` of a rule) stands for a tag of a Vue template. A name of more than one word
/// stands for every spelling Vue resolves to it (`FooBar`, `fooBar`, `foo-bar`); a name of one word
/// for itself and its capitalized form. A member tag (`Tabs.Root`) compares the part after the dot
/// as it is.
#[must_use]
pub fn vue_tag_name_matches(selector_name: &str, tag_name: &str) -> bool {
    let split = |tag: &str| -> (String, Option<String>) {
        match tag.find('.') {
            Some(dot) => (tag[..dot].to_string(), Some(tag[dot + 1..].to_string())),
            None => (tag.to_string(), None),
        }
    };
    let (selector_head, selector_rest) = split(selector_name);
    let (tag_head, tag_rest) = split(tag_name);
    if selector_rest != tag_rest {
        return false;
    }
    let multi_word = |name: &str| name.contains('-') || has_camel_hump(name);
    if multi_word(&selector_head) || multi_word(&tag_head) {
        return pascalize(&selector_head) == pascalize(&tag_head);
    }
    selector_head == tag_head || selector_head == capitalize(&tag_head)
}

fn capitalize(name: &str) -> String {
    let mut chars = name.chars();
    match chars.next() {
        Some(first) => first.to_uppercase().chain(chars).collect(),
        None => String::new(),
    }
}

fn pascalize(name: &str) -> String {
    capitalize(&markuplint_dom::helpers::camelize(name))
}

fn match_pseudo_class(pseudo: &PseudoClassSelector, node_id: NodeId, ctx: &Ctx<'_>) -> MatchResult {
    let arena = ctx.arena;
    match pseudo {
        PseudoClassSelector::Not(inner) => {
            // :not() specificity = most specific selector in the argument list
            // (regardless of which arguments matched); :not() of what is not decided is not decided
            match list_state(inner, node_id, ctx) {
                Tri::Yes => MatchResult::unmatched(),
                Tri::Unknown => MatchResult::unknown(max_specificity_of_list(inner)),
                Tri::No => MatchResult::matched(max_specificity_of_list(inner)),
            }
        }
        PseudoClassSelector::Is(inner) => {
            // :is() specificity = most specific selector in the argument list
            // (regardless of which arguments matched)
            tri_result(list_state(inner, node_id, ctx), max_specificity_of_list(inner))
        }
        PseudoClassSelector::Has(inner) => {
            let mut state = Tri::No;
            for sel in &inner.selectors {
                match relative_state(sel, node_id, ctx) {
                    Tri::Yes => {
                        state = Tri::Yes;
                        break;
                    }
                    Tri::Unknown => state = Tri::Unknown,
                    Tri::No => {}
                }
            }
            // :has() specificity = most specific selector in the argument list
            tri_result(state, max_specificity_of_list(inner))
        }
        PseudoClassSelector::Where(inner) => {
            // :where() = same as :is() but zero specificity
            tri_result(list_state(inner, node_id, ctx), [0, 0, 0])
        }
        PseudoClassSelector::Scope => {
            if node_id == ctx.scope {
                MatchResult::matched([0, 1, 0])
            } else {
                MatchResult::unmatched()
            }
        }
        PseudoClassSelector::Root => {
            // :root matches the html element, as TS does (`el.localName === 'html'`): not an element
            // that merely has no parent, such as one at the top of a fragment.
            let is_html = arena
                .get(node_id)
                .and_then(DomNode::as_element)
                .is_some_and(|el| type_name_matches("html", &ctx.identity(el, node_id), ctx));
            if is_html {
                MatchResult::matched([0, 1, 0])
            } else {
                MatchResult::unmatched()
            }
        }
        PseudoClassSelector::FirstChild => {
            if arena.prev_element_sibling(node_id).is_none() {
                MatchResult::matched([0, 1, 0])
            } else {
                MatchResult::unmatched()
            }
        }
        PseudoClassSelector::DisplaySize(operator, value) => {
            tri_result(display_size_state(node_id, ctx, *operator, *value), [0, 1, 0])
        }
        PseudoClassSelector::Model(category) => tri_result(model_state(category, node_id, ctx), [0, 1, 0]),
        PseudoClassSelector::Heading(levels) => tri_result(heading_state(levels.as_deref(), node_id, ctx), [0, 1, 0]),
        PseudoClassSelector::Role { role, version } => match_role(role, *version, node_id, ctx),
        PseudoClassSelector::Aria { has_name, version } => match_aria(*has_name, *version, node_id, ctx),
    }
}

// ============================================================
// :role() / :aria() matching helpers
// ============================================================

/// `:model()`: whether the element is one of a content model category.
fn model_state(category: &str, node_id: NodeId, ctx: &Ctx<'_>) -> Tri {
    let Some(entries) = ctx.spec.and_then(|spec| extended::model_entries(spec, category)) else {
        return Tri::No;
    };
    let mut state = Tri::No;
    for entry in entries.iter() {
        let entry_state = match entry {
            ModelEntry::Custom => {
                if is_custom_element(node_id, ctx) {
                    Tri::Yes
                } else {
                    Tri::No
                }
            }
            ModelEntry::Text => Tri::No,
            ModelEntry::FirstChild(base) => {
                if is_content_model_first_child(ctx.arena, node_id) {
                    list_state(base, node_id, ctx)
                } else {
                    Tri::No
                }
            }
            ModelEntry::Selector(list) => list_state(list, node_id, ctx),
            ModelEntry::Unreadable { entry, reason } => {
                if let Some(aria) = ctx.aria {
                    aria.unreadable_model_entry(category.trim(), entry, reason);
                }
                Tri::Unknown
            }
        };
        match entry_state {
            Tri::Yes => {
                state = Tri::Yes;
                break;
            }
            Tri::Unknown => state = Tri::Unknown,
            Tri::No => {}
        }
    }
    state
}

/// `:heading`, and `:heading(<integer>#)` for the levels that it lists. An element whose level the markup does not tell
/// has several: it matches when all of them are listed, and is not decided when only some are.
fn heading_state(levels: Option<&[i64]>, node_id: NodeId, ctx: &Ctx<'_>) -> Tri {
    let Some(possible) = ctx
        .aria
        .and_then(|aria| ctx.read_document(|arena| aria.possible_heading_levels(arena, node_id)))
    else {
        return Tri::No;
    };
    let Some(levels) = levels else {
        return Tri::Yes;
    };
    let listed = possible
        .iter()
        .filter(|level| levels.contains(&i64::from(**level)))
        .count();
    match listed {
        0 => Tri::No,
        listed if listed == possible.len() => Tri::Yes,
        _ => Tri::Unknown,
    }
}

fn match_role(role: &str, version: ARIAVersion, node_id: NodeId, ctx: &Ctx<'_>) -> MatchResult {
    let Some(aria) = ctx.aria else {
        return MatchResult::unmatched();
    };
    if role_undecided(node_id, ctx, aria) {
        return MatchResult::unknown([0, 1, 0]);
    }
    let computed = ctx.read_document(|arena| aria.get_computed_role_name(arena, node_id, version));
    if computed.as_deref() == Some(role) {
        MatchResult::matched([0, 1, 0])
    } else {
        MatchResult::unmatched()
    }
}

/// TS `ariaRolePseudoClass`: the role that is computed is the one of the markup as written. The markup does not
/// decide it when the `role` attribute is known only when it is rendered or may be set by code, or, when no `role`
/// is written, when an attribute that decides the implicit role is (`input[type={t}]`): the role that is computed is
/// then one of the roles that the element may have, and neither a match nor a mismatch is known.
fn role_undecided(node_id: NodeId, ctx: &Ctx<'_>, aria: &dyn AriaResolver) -> bool {
    let Some(el) = ctx.arena.get(node_id).and_then(|node| node.as_element()) else {
        return false;
    };
    let read = ReadElement {
        el,
        identity: ctx.identity(el, node_id),
    };
    let mut role_attrs = read.attrs_of_name("role").peekable();
    let is_written = role_attrs.peek().is_some();
    if role_attrs.any(|attr| attr.is_dynamic_value == Some(true)) {
        return true;
    }
    read.may_be_set("role")
        || (!is_written && ctx.read_document(|arena| aria.has_unknown_aria_condition(arena, node_id)))
}

/// `:aria(has name)`, or `:aria(has no name)` when `expected` is `false`.
fn match_aria(expected: bool, version: ARIAVersion, node_id: NodeId, ctx: &Ctx<'_>) -> MatchResult {
    let Some(aria) = ctx.aria else {
        return MatchResult::unmatched();
    };
    // TS `!!name || el.mayHaveAccessibleName(version)`: a name that some branch has, or that a reference to what the
    // markup does not tell may give, is a name
    let has_name_in = |arena: &DomArena| {
        !aria.get_accessible_name(arena, node_id, version).is_empty()
            || aria.may_have_accessible_name(arena, node_id, version)
    };
    let name_read = ctx.name_read.filter(|&(tested, _)| tested == node_id);
    let has_name = match name_read {
        Some((_, is_read)) if ctx.original_of.is_none() => {
            is_read.set(true);
            has_name_in(ctx.arena)
        }
        Some((_, is_read)) if is_read.get() => has_name_in(ctx.arena),
        _ => ctx.read_document(has_name_in),
    };
    if has_name == expected {
        MatchResult::matched([0, 1, 0])
    } else {
        MatchResult::unmatched()
    }
}

fn tri_result(state: Tri, specificity: Specificity) -> MatchResult {
    match state {
        Tri::Yes => MatchResult::matched(specificity),
        Tri::Unknown => MatchResult::unknown(specificity),
        Tri::No => MatchResult::unmatched(),
    }
}

// ============================================================
// Attribute matching
// ============================================================

/// An element as a selector reads it: with its effective identity, or with the one it had before it pretended.
#[derive(Clone, Copy)]
struct ReadElement<'a> {
    el: &'a ElementData,
    identity: ElementIdentity<'a>,
}

impl<'a> ReadElement<'a> {
    /// TS `SelectorElement#attributeMayBeSetByCode`.
    fn may_be_set(&self, name: &str) -> bool {
        markuplint_dom::helpers::attribute_may_be_set_by_code(
            self.el,
            self.identity.attributes,
            self.identity.from_as_attribute,
            name,
        )
    }

    /// The attributes that a selector sees: not one that the framework does not output (TS `SelectorAttr#absent`), nor
    /// one that another of its name overrides (`#overridden`), as the DOM has neither.
    fn attrs_that(&self, is_selected: impl Fn(&MLASTHTMLAttr) -> bool) -> impl Iterator<Item = &'a MLASTHTMLAttr> {
        let Self { el, identity } = *self;
        identity.attributes.iter().filter_map(move |attr| match attr {
            MLASTAttr::HTMLAttr(attr)
                if is_selected(attr)
                    && !markuplint_dom::helpers::is_absent(attr)
                    && !markuplint_dom::helpers::is_overridden_among(
                        el,
                        identity.element_type,
                        identity.attributes,
                        attr,
                    ) =>
            {
                Some(&**attr)
            }
            _ => None,
        })
    }

    fn attrs_of_name(&self, name: &str) -> impl Iterator<Item = &'a MLASTHTMLAttr> {
        let el = self.el;
        self.attrs_that(move |attr| markuplint_dom::helpers::is_selected_by(el, attr, name))
    }

    /// TS `attrMatch`: whether the element has the attribute that a selector names, with the value that it gives.
    ///
    /// - An attribute that the markup tells decides: its value is compared as it is rendered, and a condition on its
    ///   presence holds for a value that is known only when it is rendered (`type={t}`), as the attribute is there.
    /// - The value of such an attribute is not what the selector would compare (`is_dynamic_value`): a condition on the
    ///   value is not decided, and so is one that holds or fails for the attribute that the markup tells when code may
    ///   set or override the attribute ([`Self::may_be_set`]).
    fn attr_state(&self, selector: &AttributeSelector) -> Tri {
        let mut dynamic = false;
        for attr in self.attrs_that(|attr| self.is_attr_named(attr, selector)) {
            let Some(expected) = &selector.value else {
                // The attribute is there, whatever its value is
                return Tri::Yes;
            };
            if attr.is_dynamic_value == Some(true) {
                dynamic = true;
            } else if attr_value_matches(markuplint_dom::helpers::attr_value(attr), expected, selector) {
                return if self.may_be_set(&selector.name) {
                    Tri::Unknown
                } else {
                    Tri::Yes
                };
            }
        }
        if dynamic || self.may_be_set(&selector.name) {
            Tri::Unknown
        } else {
            Tri::No
        }
    }

    /// A prefixed attribute (`xlink:href`) is also named by its local name, which is what the namespace of a selector
    /// (`[xlink|href]`, `[*|href]`) qualifies. An attribute without a prefix belongs to no named namespace.
    fn is_attr_named(&self, attr: &MLASTHTMLAttr, selector: &AttributeSelector) -> bool {
        let namespace = markuplint_dom::helpers::attr_namespace(attr);
        let is_named = markuplint_dom::helpers::is_selected_by(self.el, attr, &selector.name)
            || namespace.is_some_and(|(_, local_name)| {
                local_name == selector.name
                    || (markuplint_dom::helpers::name_fold(self.el, attr).is_case_insensitive()
                        && local_name.eq_ignore_ascii_case(&selector.name))
            });
        is_named
            && selector
                .namespace
                .as_ref()
                .is_none_or(|expected| namespace.is_some_and(|(prefix, _)| prefix == expected))
    }

    /// TS `idState`: whether the element has the id that a selector names. A value that is known only when it is
    /// rendered (`id={i}`), or code that may set the attribute, makes it not decided.
    fn id_state(&self, value: &str) -> Tri {
        if self.attrs_of_name("id").any(|attr| attr.is_dynamic_value == Some(true)) || self.may_be_set("id") {
            return Tri::Unknown;
        }
        let id =
            markuplint_dom::helpers::find_deciding_attr(self.identity.element_type, self.identity.attributes, |attr| {
                markuplint_dom::helpers::is_named_by(self.el, attr, "id")
            });
        // TS `value === el.id`, which is empty for an element without the attribute
        if id.map_or("", markuplint_dom::helpers::attr_value) == value {
            Tri::Yes
        } else {
            Tri::No
        }
    }

    /// TS `classState`: whether the element has the class that a selector names, as [`Self::id_state`] does for an id. A
    /// class is a token of the value, so one that is written in an attribute whose value is known holds whatever
    /// another attribute of the name (`:class`) is.
    fn class_state(&self, class_name: &str) -> Tri {
        let mut dynamic = false;
        let mut written = false;
        for attr in self.attrs_of_name("class") {
            if attr.is_dynamic_value == Some(true) {
                dynamic = true;
            } else if markuplint_dom::helpers::attr_value(attr)
                .split_ascii_whitespace()
                .any(|c| c == class_name)
            {
                written = true;
            }
        }
        match (written, dynamic || self.may_be_set("class")) {
            (true, _) if !self.may_be_set("class") => Tri::Yes,
            (true, _) | (false, true) => Tri::Unknown,
            (false, false) => Tri::No,
        }
    }
}

/// TS `attrValueMatch`.
fn attr_value_matches(actual: &str, expected: &str, selector: &AttributeSelector) -> bool {
    let (actual, expected) = if selector.case_insensitive {
        (
            Cow::Owned(actual.to_ascii_lowercase()),
            Cow::Owned(expected.to_ascii_lowercase()),
        )
    } else {
        (Cow::Borrowed(actual), Cow::Borrowed(expected))
    };
    let (actual, expected) = (&*actual, &*expected);
    match selector.operator {
        None => true,
        Some(AttrOperator::Equals) => actual == expected,
        Some(AttrOperator::Includes) => actual.split_ascii_whitespace().any(|w| w == expected),
        Some(AttrOperator::DashMatch) => actual
            .strip_prefix(expected)
            .is_some_and(|rest| rest.is_empty() || rest.starts_with('-')),
        Some(AttrOperator::PrefixMatch) => actual.starts_with(expected),
        Some(AttrOperator::SuffixMatch) => actual.ends_with(expected),
        Some(AttrOperator::SubstringMatch) => actual.contains(expected),
    }
}

// ============================================================
// Tree navigation helpers
// ============================================================

/// TS `getParentElement` of the selector engine: the parent element in the tree of the element
/// (`treeParentElement`), so that a combinator does not reach out of the content of an HTML
/// `template` element. Siblings are not bounded by the tree, as in TS (`getSiblings`).
fn tree_parent(ctx: &Ctx<'_>, node_id: NodeId) -> Option<NodeId> {
    markuplint_dom::tree::tree_parent_element(ctx.arena, ctx.spec, node_id)
}

/// TS `getCombinatorParent` and `matchCombinatorTarget`: at the top of a tree whose parent node is
/// the scope but not an element (the document `querySelectorAll` of a document asks), the scope
/// stands where the parent element would, and only `:scope` itself matches it. So `:scope > p`
/// matches a `p` at the top of the document.
fn scope_as_parent(compound: &CompoundSelector, top: NodeId, ctx: &Ctx<'_>) -> Option<MatchResult> {
    let is_scope = matches!(
        compound.parts.as_slice(),
        [SimpleSelector::PseudoClass(PseudoClassSelector::Scope)]
    );
    let scope_is_parent = ctx.arena.get(top).and_then(DomNode::parent_id) == Some(ctx.scope);
    let scope_is_element = ctx.arena.get(ctx.scope).is_some_and(|node| node.as_element().is_some());
    (is_scope && scope_is_parent && !scope_is_element).then(|| MatchResult::matched([0, 1, 0]))
}

/// TS `getDescendants` of the selector engine: the elements a `:has()` is tried against.
fn tree_descendants(ctx: &Ctx<'_>, node_id: NodeId) -> Vec<NodeId> {
    markuplint_dom::tree::descendant_elements(ctx.arena, ctx.spec, node_id)
}

/// Whether the selector matches the element with one identity only, or the markup does not decide it, as TS
/// `createSelector(selector).search(el)` tells: the effective one, or with `original` the one the
/// element had before it pretended (TS hides the pretender of the element for the call). Unlike
/// [`matches`], a pretended element is not tried with the other identity.
#[must_use]
pub fn identity_state(
    selector: &SelectorList,
    arena: &DomArena,
    node_id: NodeId,
    spec: Option<&MLMLSpec>,
    aria: Option<&dyn AriaResolver>,
    original: bool,
) -> MatchState {
    let ctx = Ctx {
        arena,
        scope: node_id,
        spec,
        aria,
        original_of: original.then_some(node_id),
        name_read: None,
    };
    best_state(selector, node_id, &ctx)
}

/// What makes the element fail the selector, read off a `:not()` of its subject whose argument
/// matched: the element the argument matched, or, through a `:has()` in it, the descendant that
/// the `:has()` found. `None` when the element matches, or when nothing but a `:not()` can name it.
/// The identity is read as [`identity_state`] reads it.
///
/// Port of the `not` of the TS `SelectorResult` as `permitted-contents` reads it (`matches` and
/// `descendants` in its `utils.ts`): of each result in `not`, the nodes of the last entry of its
/// `has` that has no `has` of its own, or else its own nodes; the first such node.
///
/// Known limitation: the `not` of a compound to the left of a combinator is not followed (TS
/// follows it), so a `:not()` names an element only in the subject.
#[must_use]
pub fn unmatched_not_node(
    selector: &SelectorList,
    arena: &DomArena,
    node_id: NodeId,
    spec: Option<&MLMLSpec>,
    aria: Option<&dyn AriaResolver>,
    original: bool,
) -> Option<NodeId> {
    let ctx = Ctx {
        arena,
        scope: node_id,
        spec,
        aria,
        original_of: original.then_some(node_id),
        name_read: None,
    };
    if matches!(best_state(selector, node_id, &ctx), MatchState::Matched(_)) {
        return None;
    }
    selector
        .selectors
        .iter()
        .flat_map(|sel| compound_not(&sel.subject, node_id, &ctx))
        .flat_map(|result| {
            let mut nodes = result.nodes;
            for dep in result.has {
                if dep.has.is_empty() {
                    nodes = dep.nodes;
                }
            }
            nodes
        })
        .next()
}

/// A matched result as TS keeps it for `not` and `has`: the matched elements and what the
/// `:has()` (and the selectors that pass it on) inside the match found.
struct Matched {
    nodes: Vec<NodeId>,
    has: Vec<Matched>,
}

/// The `not` of a compound the element fails: the matches of the argument of each `:not()` that
/// fails. A part other than a pseudo-class that fails leaves the pseudo-classes unevaluated, as
/// in TS.
fn compound_not(compound: &CompoundSelector, node_id: NodeId, ctx: &Ctx<'_>) -> Vec<Matched> {
    let without_pseudo = CompoundSelector {
        parts: compound
            .parts
            .iter()
            .filter(|part| !matches!(part, SimpleSelector::PseudoClass(_)))
            .cloned()
            .collect(),
    };
    if !match_compound(&without_pseudo, node_id, ctx).matched {
        return Vec::new();
    }
    let mut not = Vec::new();
    for part in &compound.parts {
        let SimpleSelector::PseudoClass(PseudoClassSelector::Not(inner)) = part else {
            continue;
        };
        for sel in &inner.selectors {
            if match_complex(sel, node_id, ctx).matched {
                not.push(Matched {
                    nodes: vec![node_id],
                    has: compound_has(&sel.subject, node_id, ctx),
                });
            }
        }
    }
    not
}

/// The `has` of a compound that matched the element.
fn compound_has(compound: &CompoundSelector, node_id: NodeId, ctx: &Ctx<'_>) -> Vec<Matched> {
    let mut has = Vec::new();
    for part in &compound.parts {
        let SimpleSelector::PseudoClass(pseudo) = part else {
            continue;
        };
        match pseudo {
            PseudoClassSelector::Has(inner) => {
                for subject in has_candidates(ctx, node_id) {
                    for sel in &inner.selectors {
                        if relative_subjects(ctx, node_id, sel).contains(&subject)
                            && relative_subject_state(sel, node_id, subject, ctx) == Tri::Yes
                        {
                            has.push(Matched {
                                nodes: vec![subject],
                                has: compound_has(&sel.subject, subject, &Ctx { scope: node_id, ..*ctx }),
                            });
                        }
                    }
                }
            }
            PseudoClassSelector::Is(inner) | PseudoClassSelector::Where(inner) => {
                for sel in &inner.selectors {
                    if match_complex(sel, node_id, ctx).matched {
                        has.extend(compound_has(&sel.subject, node_id, ctx));
                    }
                }
            }
            PseudoClassSelector::Model(category) => {
                let Some(entries) = ctx.spec.and_then(|spec| extended::model_entries(spec, category)) else {
                    continue;
                };
                for entry in entries.iter() {
                    let (ModelEntry::Selector(list) | ModelEntry::FirstChild(list)) = entry else {
                        continue;
                    };
                    for sel in &list.selectors {
                        if match_complex(sel, node_id, ctx).matched {
                            has.extend(compound_has(&sel.subject, node_id, ctx));
                        }
                    }
                }
            }
            _ => {}
        }
    }
    has
}

/// The elements a `:has()` of `anchor` is tried against, in the order TS tries them: the
/// descendants in document order, then the following siblings with their descendants.
fn has_candidates(ctx: &Ctx<'_>, anchor: NodeId) -> Vec<NodeId> {
    let arena = ctx.arena;
    let descendant_elements = |id: NodeId| -> Vec<NodeId> { tree_descendants(ctx, id) };
    let mut candidates = descendant_elements(anchor);
    for sibling in arena.following_element_siblings(anchor) {
        candidates.push(sibling);
        candidates.extend(descendant_elements(sibling));
    }
    candidates
}

/// TS `isInterElementWhitespace` of `@markuplint/selector`: whether text consists of ASCII
/// whitespace only, with a character reference to such a character counted as the character.
#[must_use]
pub fn is_inter_element_whitespace(data: &str) -> bool {
    let mut rest = data;
    while let Some(c) = rest.chars().next() {
        if c == '&' {
            match whitespace_reference_len(rest) {
                Some(len) => rest = &rest[len..],
                None => return false,
            }
        } else if matches!(c, '\t' | '\n' | '\x0C' | '\r' | ' ') {
            rest = &rest[1..];
        } else {
            return false;
        }
    }
    true
}

/// The length of the character reference to an ASCII whitespace character at the start of `text`
/// (which starts with `&`), the pattern of TS `isInterElementWhitespace`:
/// `&(?:#[xX]0*(?:[9aAcCdD]|20);?|#0*(?:9|10|12|13|32);?|Tab;|NewLine;)`.
///
/// A zero run is taken whole: no alternative after it starts with `0`, so a shorter run could
/// not match where the whole one does not.
fn whitespace_reference_len(text: &str) -> Option<usize> {
    let body = text.strip_prefix('&')?;
    if body.starts_with("Tab;") {
        return Some(1 + "Tab;".len());
    }
    if body.starts_with("NewLine;") {
        return Some(1 + "NewLine;".len());
    }
    let numeric = body.strip_prefix('#')?;
    let (digits, prefix) = match numeric.strip_prefix(['x', 'X']) {
        Some(hex) => (hex, 2),
        None => (numeric, 1),
    };
    let zeros = digits.bytes().take_while(|b| *b == b'0').count();
    let value = &digits[zeros..];
    let value_len = if prefix == 2 {
        if value.starts_with(['9', 'a', 'A', 'c', 'C', 'd', 'D']) {
            1
        } else if value.starts_with("20") {
            2
        } else {
            return None;
        }
    } else {
        ["9", "10", "12", "13", "32"]
            .iter()
            .find(|decimal| value.starts_with(**decimal))
            .map(|decimal| decimal.len())?
    };
    let semicolon = usize::from(value[value_len..].starts_with(';'));
    Some(1 + prefix + zeros + value_len + semicolon)
}

/// TS `isContentModelFirstChild` of `@markuplint/selector`: whether the element is the first child
/// of its parent as the HTML Standard counts it for a content model, where text that is not
/// inter-element whitespace comes before an element as well as another element does (a comment
/// does not).
///
/// See <https://html.spec.whatwg.org/multipage/dom.html#concept-content-model-first-child>.
#[must_use]
pub fn is_content_model_first_child(arena: &DomArena, node_id: NodeId) -> bool {
    let Some(parent_id) = arena.get(node_id).and_then(DomNode::parent_id) else {
        return true;
    };
    // The siblings TS reads are the parent's `childNodes`, where a loop block is replaced by its
    // children.
    let flat = arena.child_nodes(parent_id);
    let siblings = if flat.contains(&node_id) {
        flat
    } else {
        arena.get(parent_id).map_or_default(|parent| parent.children().to_vec())
    };
    let Some(pos) = siblings.iter().position(|&id| id == node_id) else {
        return true;
    };
    !siblings[..pos].iter().any(|&prev| match arena.get(prev) {
        Some(DomNode::Element(_)) => true,
        Some(DomNode::Text(text)) => !is_inter_element_whitespace(&text.base.raw),
        _ => false,
    })
}

/// TS `MLElement#isCustomElement` read outside a selector: whether `node_id` is a custom element
/// (an authored component or an autonomous custom element), following its pretender. A content
/// model entry that is `#custom` rather than a selector (`permittedAncestors`) reads it.
pub fn is_custom_element_node(arena: &DomArena, node_id: NodeId) -> bool {
    let ctx = Ctx {
        arena,
        scope: node_id,
        spec: None,
        aria: None,
        original_of: None,
        name_read: None,
    };
    is_custom_element(node_id, &ctx)
}

/// Whether the `#custom` entry of a content-model category covers the element. Port of
/// `MLElement.isCustomElement`: anything that is not a native HTML element, an authored component
/// as well as an autonomous custom element.
///
/// A pretender follows what it stands for: while the effective identity is read, the element is
/// custom only when the name of its pretender target has a hyphen (a target is always created as
/// an HTML element); the original identity, read in the second phase of a match, counts by its
/// own element type. Known limitation, shared with TS: a target named after a reserved hyphenated
/// name (`annotation-xml`) counts as custom.
fn is_custom_element(node_id: NodeId, ctx: &Ctx<'_>) -> bool {
    let Some(el) = ctx.arena.get(node_id).and_then(DomNode::as_element) else {
        return false;
    };
    let identity = ctx.identity(el, node_id);
    if ctx.original_of != Some(node_id) && el.pretended().is_some() {
        return identity.node_name.contains('-');
    }
    !matches!(identity.element_type, ElementType::Html)
}

/// One relative selector of `:has()`, with `anchor` as the element `:has()` is applied to: whether it matches with any
/// of the [`relative_subjects`] of `anchor` as its subject, or, when none does, whether the markup does not decide one.
///
/// The leftmost compound of the selector must stand in the relation the head combinator names
/// (a descendant when none is given) to the anchor. The chain is walked with backtracking, so a
/// nearer element that fits a compound but not the relation does not hide a farther one that does.
///
/// `:scope` in the selector is the anchor, as in TS. A selector without a head combinator that has it
/// (`:has(:scope > a)`) says by itself how it relates to the anchor ([`relates_itself`]).
fn relative_state(selector: &ComplexSelector, anchor: NodeId, ctx: &Ctx<'_>) -> Tri {
    let mut state = Tri::No;
    for subject in relative_subjects(ctx, anchor, selector) {
        match relative_subject_state(selector, anchor, subject, ctx) {
            Tri::Yes => return Tri::Yes,
            Tri::Unknown => state = Tri::Unknown,
            Tri::No => {}
        }
    }
    state
}

/// Whether a relative selector of `:has()` of `anchor` matches with `subject`, one of its
/// [`relative_subjects`], as its subject.
fn relative_subject_state(selector: &ComplexSelector, anchor: NodeId, subject: NodeId, ctx: &Ctx<'_>) -> Tri {
    let ctx = &Ctx { scope: anchor, ..*ctx };
    if relates_itself(selector) {
        return tri_of(&match_complex(selector, subject, ctx));
    }
    let head = selector.head_combinator.unwrap_or(Combinator::Descendant);
    let subject_state = tri_of(&match_compound(&selector.subject, subject, ctx));
    if selector.chain.is_empty() || subject_state == Tri::No {
        return subject_state;
    }
    // No compound of the chain can lie on or above the anchor (or, for a sibling head, its parent),
    // so the leftward walks end there.
    let anchor_parent = tree_parent(ctx, anchor);
    let stop = |id: NodeId| id == anchor || Some(id) == anchor_parent;
    let chain_state = chain_reaches(&selector.chain, subject, ctx, &stop, &|leftmost| {
        is_related(ctx, anchor, leftmost, head)
    });
    tri_and(subject_state, chain_state)
}

/// Whether a relative selector has no head combinator and has `:scope`, so that no combinator is implied before it.
fn relates_itself(selector: &ComplexSelector) -> bool {
    selector.head_combinator.is_none() && names_scope(selector)
}

/// Whether a selector has a `:scope` that is the scope of the selector: not one in the argument of a `:has()`, which
/// has its own.
fn names_scope(selector: &ComplexSelector) -> bool {
    let in_compound = |compound: &CompoundSelector| {
        compound.parts.iter().any(|part| match part {
            SimpleSelector::PseudoClass(PseudoClassSelector::Scope) => true,
            SimpleSelector::PseudoClass(
                PseudoClassSelector::Not(list) | PseudoClassSelector::Is(list) | PseudoClassSelector::Where(list),
            ) => list.selectors.iter().any(names_scope),
            _ => false,
        })
    };
    in_compound(&selector.subject) || selector.chain.iter().any(|(_, compound)| in_compound(compound))
}

fn tri_of(result: &MatchResult) -> Tri {
    if result.matched {
        Tri::Yes
    } else if result.unknown {
        Tri::Unknown
    } else {
        Tri::No
    }
}

/// Three-valued conjunction: `No` when either is, else `Unknown` when either is.
fn tri_and(a: Tri, b: Tri) -> Tri {
    match (a, b) {
        (Tri::No, _) | (_, Tri::No) => Tri::No,
        (Tri::Yes, Tri::Yes) => Tri::Yes,
        _ => Tri::Unknown,
    }
}

/// Whether the chain, walked from `current` leftward without passing a `stop` element, can end at
/// an element `accept` takes. A match is backtracked over every candidate, as in [`match_chain`]; when none
/// matches, a candidate that the markup does not decide makes the result not decided.
fn chain_reaches(
    chain: &[(Combinator, CompoundSelector)],
    current: NodeId,
    ctx: &Ctx<'_>,
    stop: &dyn Fn(NodeId) -> bool,
    accept: &dyn Fn(NodeId) -> bool,
) -> Tri {
    let Some(((combinator, compound), rest)) = chain.split_first() else {
        return if accept(current) { Tri::Yes } else { Tri::No };
    };
    let mut state = Tri::No;
    for candidate in leftward_candidates(ctx, current, *combinator, stop) {
        let compound_state = tri_of(&match_compound(compound, candidate, ctx));
        if compound_state == Tri::No {
            continue;
        }
        match tri_and(compound_state, chain_reaches(rest, candidate, ctx, stop, accept)) {
            Tri::Yes => return Tri::Yes,
            Tri::Unknown => state = Tri::Unknown,
            Tri::No => {}
        }
    }
    state
}

/// The elements a compound to the left of `from` can be, by the combinator between them, nearest
/// first, up to (not including) the first `stop` element.
fn leftward_candidates(
    ctx: &Ctx<'_>,
    from: NodeId,
    combinator: Combinator,
    stop: &dyn Fn(NodeId) -> bool,
) -> Vec<NodeId> {
    let arena = ctx.arena;
    let walk = |first: Option<NodeId>, next: &dyn Fn(NodeId) -> Option<NodeId>| -> Vec<NodeId> {
        std::iter::successors(first, |&id| next(id))
            .take_while(|&id| !stop(id))
            .collect()
    };
    match combinator {
        Combinator::Descendant => walk(tree_parent(ctx, from), &|id| tree_parent(ctx, id)),
        Combinator::Child => walk(tree_parent(ctx, from), &|_| None),
        Combinator::NextSibling => walk(arena.prev_element_sibling(from), &|_| None),
        Combinator::SubsequentSibling => walk(arena.prev_element_sibling(from), &|id| arena.prev_element_sibling(id)),
    }
}

/// The elements a relative selector is tried against as its subject. Without a chain the subject
/// is the leftmost compound, so only where the head combinator points can match; with one, the
/// subject can lie deeper. A selector that [`relates_itself`] can have any of the candidates as its subject.
fn relative_subjects(ctx: &Ctx<'_>, anchor: NodeId, selector: &ComplexSelector) -> Vec<NodeId> {
    if relates_itself(selector) {
        return has_candidates(ctx, anchor);
    }
    let arena = ctx.arena;
    let head = selector.head_combinator.unwrap_or(Combinator::Descendant);
    let chain_is_empty = selector.chain.is_empty();
    let descendant_elements = |id: NodeId| -> Vec<NodeId> { tree_descendants(ctx, id) };
    match head {
        // The children in the tree of the anchor: an HTML `template` element has none, what it holds
        // is the content of a tree of its own.
        Combinator::Child if chain_is_empty => descendant_elements(anchor)
            .into_iter()
            .filter(|&id| tree_parent(ctx, id) == Some(anchor))
            .collect(),
        Combinator::Descendant | Combinator::Child => descendant_elements(anchor),
        Combinator::NextSibling if chain_is_empty => {
            arena.following_element_siblings(anchor).into_iter().take(1).collect()
        }
        Combinator::SubsequentSibling if chain_is_empty => arena.following_element_siblings(anchor),
        Combinator::NextSibling | Combinator::SubsequentSibling => arena
            .following_element_siblings(anchor)
            .into_iter()
            .flat_map(|id| std::iter::once(id).chain(descendant_elements(id)))
            .collect(),
    }
}

/// Whether `leftmost`, where a relative selector's leftmost compound matched, is in the relation
/// to `anchor` that `head` names.
fn is_related(ctx: &Ctx<'_>, anchor: NodeId, leftmost: NodeId, head: Combinator) -> bool {
    let arena = ctx.arena;
    match head {
        Combinator::Descendant => {
            leftward_candidates(ctx, leftmost, Combinator::Descendant, &|_| false).contains(&anchor)
        }
        Combinator::Child => tree_parent(ctx, leftmost) == Some(anchor),
        Combinator::NextSibling => arena.prev_element_sibling(leftmost) == Some(anchor),
        Combinator::SubsequentSibling => {
            leftward_candidates(ctx, leftmost, Combinator::SubsequentSibling, &|_| false).contains(&anchor)
        }
    }
}

fn add_specificity(a: &mut Specificity, b: &Specificity) {
    a[0] += b[0];
    a[1] += b[1];
    a[2] += b[2];
}

/// Computes over every selector regardless of match status, mirroring TS
/// `getSpecificity(resList)`. Used by `:not()`, `:is()`, `:has()`.
fn max_specificity_of_list(list: &SelectorList) -> Specificity {
    let mut best: Specificity = [0, 0, 0];
    for sel in &list.selectors {
        let s = compute_selector_specificity(sel);
        if s > best {
            best = s;
        }
    }
    best
}

/// Mirrors TS, where `ruleset.match()` yields a specificity for each selector
/// even when unmatched and `getSpecificity()` picks the highest.
fn compute_selector_specificity(sel: &ComplexSelector) -> Specificity {
    let mut specificity = compute_compound_specificity(&sel.subject);
    for (_combinator, compound) in &sel.chain {
        add_specificity(&mut specificity, &compute_compound_specificity(compound));
    }
    specificity
}

fn compute_compound_specificity(compound: &CompoundSelector) -> Specificity {
    let mut specificity: Specificity = [0, 0, 0];
    for part in &compound.parts {
        match part {
            SimpleSelector::Universal | SimpleSelector::Namespace(_) => {}
            SimpleSelector::Type(_) => specificity[2] += 1,
            SimpleSelector::Id(_) => specificity[0] += 1,
            SimpleSelector::Class(_) | SimpleSelector::Attribute(_) => specificity[1] += 1,
            SimpleSelector::PseudoClass(pseudo) => {
                add_specificity(&mut specificity, &compute_pseudo_specificity(pseudo));
            }
        }
    }
    specificity
}

fn compute_pseudo_specificity(pseudo: &PseudoClassSelector) -> Specificity {
    match pseudo {
        PseudoClassSelector::Not(inner) | PseudoClassSelector::Is(inner) | PseudoClassSelector::Has(inner) => {
            max_specificity_of_list(inner)
        }
        PseudoClassSelector::Where(_) => [0, 0, 0],
        // All other pseudo-classes contribute [0, 1, 0]
        _ => [0, 1, 0],
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::parser;
    use markuplint_core::mlast::MLASTHTMLAttr;

    fn read(el: &ElementData) -> ReadElement<'_> {
        ReadElement {
            el,
            identity: el.identity(false),
        }
    }

    // Since building a real MLAST from HTML requires the TS parser,
    // we test the individual matching functions directly.

    #[test]
    fn parse_and_check_structure() {
        // Verify the parser produces correct AST for the matcher
        let sel = parser::parse("div.foo#bar[type=text]").unwrap();
        assert_eq!(sel.selectors.len(), 1);
        assert_eq!(sel.selectors[0].subject.parts.len(), 4);
    }

    #[test]
    fn attribute_match_equals() {
        // Test attribute matching logic directly
        let sel = AttributeSelector {
            namespace: None,
            name: "type".to_string(),
            operator: Some(AttrOperator::Equals),
            value: Some("text".to_string()),
            case_insensitive: false,
        };
        // Create a minimal element with attributes
        let el = make_element("input", &[("type", "text")]);
        assert_eq!(read(&el).attr_state(&sel), Tri::Yes);
    }

    #[test]
    fn attribute_match_case_insensitive() {
        let sel = AttributeSelector {
            namespace: None,
            name: "type".to_string(),
            operator: Some(AttrOperator::Equals),
            value: Some("TEXT".to_string()),
            case_insensitive: true,
        };
        let el = make_element("input", &[("type", "text")]);
        assert_eq!(read(&el).attr_state(&sel), Tri::Yes);
    }

    #[test]
    fn attribute_match_includes() {
        let sel = AttributeSelector {
            namespace: None,
            name: "class".to_string(),
            operator: Some(AttrOperator::Includes),
            value: Some("foo".to_string()),
            case_insensitive: false,
        };
        let el = make_element("div", &[("class", "foo bar baz")]);
        assert_eq!(read(&el).attr_state(&sel), Tri::Yes);
    }

    #[test]
    fn attribute_match_prefix() {
        let sel = AttributeSelector {
            namespace: None,
            name: "href".to_string(),
            operator: Some(AttrOperator::PrefixMatch),
            value: Some("https".to_string()),
            case_insensitive: false,
        };
        let el = make_element("a", &[("href", "https://example.com")]);
        assert_eq!(read(&el).attr_state(&sel), Tri::Yes);
    }

    #[test]
    fn attribute_match_suffix() {
        let sel = AttributeSelector {
            namespace: None,
            name: "src".to_string(),
            operator: Some(AttrOperator::SuffixMatch),
            value: Some(".png".to_string()),
            case_insensitive: false,
        };
        let el = make_element("img", &[("src", "image.png")]);
        assert_eq!(read(&el).attr_state(&sel), Tri::Yes);
    }

    #[test]
    fn attribute_match_substring() {
        let sel = AttributeSelector {
            namespace: None,
            name: "href".to_string(),
            operator: Some(AttrOperator::SubstringMatch),
            value: Some("example".to_string()),
            case_insensitive: false,
        };
        let el = make_element("a", &[("href", "https://example.com/page")]);
        assert_eq!(read(&el).attr_state(&sel), Tri::Yes);
    }

    #[test]
    fn attribute_match_dash() {
        let sel = AttributeSelector {
            namespace: None,
            name: "lang".to_string(),
            operator: Some(AttrOperator::DashMatch),
            value: Some("en".to_string()),
            case_insensitive: false,
        };
        let el = make_element("html", &[("lang", "en-US")]);
        assert_eq!(read(&el).attr_state(&sel), Tri::Yes);

        let el2 = make_element("html", &[("lang", "en")]);
        assert_eq!(read(&el2).attr_state(&sel), Tri::Yes);

        let el3 = make_element("html", &[("lang", "fr")]);
        assert_eq!(read(&el3).attr_state(&sel), Tri::No);
    }

    #[test]
    fn attribute_exists_only() {
        let sel = AttributeSelector {
            namespace: None,
            name: "href".to_string(),
            operator: None,
            value: None,
            case_insensitive: false,
        };
        let el = make_element("a", &[("href", "")]);
        assert_eq!(read(&el).attr_state(&sel), Tri::Yes);

        let el2 = make_element("a", &[]);
        assert_eq!(read(&el2).attr_state(&sel), Tri::No);
    }

    #[test]
    fn class_matching() {
        let el = make_element("div", &[("class", "foo bar baz")]);
        assert_eq!(read(&el).class_state("foo"), Tri::Yes);
        assert_eq!(read(&el).class_state("bar"), Tri::Yes);
        assert_eq!(read(&el).class_state("baz"), Tri::Yes);
        assert_eq!(read(&el).class_state("qux"), Tri::No);
    }

    #[test]
    fn id_matching() {
        let el = make_element("div", &[("id", "main")]);
        assert_eq!(read(&el).id_state("main"), Tri::Yes);
        assert_eq!(read(&el).id_state("other"), Tri::No);
    }

    #[test]
    fn parse_aria_unknown_query_is_parse_error() {
        // Unknown :aria() syntax is now caught at parse time
        let result = parser::parse(":aria(hasNmae)");
        assert!(result.is_err());
    }

    #[test]
    fn parse_role_with_invalid_version_is_parse_error() {
        // Invalid ARIA version is now caught at parse time
        let result = parser::parse(":role(button|9.9)");
        assert!(result.is_err());
    }

    #[test]
    fn parse_aria_with_invalid_version_is_parse_error() {
        let result = parser::parse(":aria(hasName|9.9)");
        assert!(result.is_err());
    }

    #[test]
    fn parse_role_empty_is_an_unknown_role() {
        let spec =
            markuplint_types::spec::load_spec(include_str!("../../../packages/@markuplint/html-spec/index.json"))
                .unwrap();
        let list = parser::parse(":role()").unwrap();
        assert_eq!(
            extended::validate_arguments(&list, &spec),
            Err("Unknown role in WAI-ARIA 1.3: ".to_owned())
        );
    }

    // Helper to create a minimal ElementData for testing
    pub fn make_element(tag_name: &str, attrs: &[(&str, &str)]) -> ElementData {
        use markuplint_core::mlast::MLASTToken;

        let empty_token = || MLASTToken {
            uuid: String::new(),
            raw: String::new(),
            offset: 0,
            line: 1,
            col: 1,
        };

        let attributes = attrs
            .iter()
            .map(|(name, value)| {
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
            })
            .collect();

        ElementData {
            pretender_context: None,
            base: markuplint_dom::node::NodeBase {
                id: 0,
                uuid: String::new(),
                raw: format!("<{tag_name}>"),
                offset: 0,
                line: 1,
                col: 1,
                node_name: tag_name.to_string(),
                parent: None,
                children: Vec::new(),
                next_sibling: None,
                prev_sibling: None,
                depth: 0,
            },
            namespace: NamespaceURI::XHTML,
            element_type: markuplint_core::mlast::ElementType::Html,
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
        }
    }

    /// Helper: put a single element in an arena and return (arena, node_id).
    fn make_arena(tag_name: &str, attrs: &[(&str, &str)]) -> (DomArena, NodeId) {
        use markuplint_dom::arena::DomArenaBuilder;
        use markuplint_dom::node::{DocumentData, DomNode};

        let mut builder = DomArenaBuilder::new();
        let doc_id = builder.push(DomNode::Document(DocumentData {
            id: 0,
            raw: String::new(),
            is_fragment: true,
            unknown_parse_error: None,
            children: vec![],
        }));
        let el = make_element(tag_name, attrs);
        let el_id = builder.push(DomNode::Element(el));
        if let Some(DomNode::Element(e)) = builder.get_mut(el_id) {
            e.base.id = el_id;
            e.base.parent = Some(doc_id);
        }
        if let Some(DomNode::Document(d)) = builder.get_mut(doc_id) {
            d.children = vec![el_id];
        }
        (builder.finish(), el_id)
    }

    /// Helper: parse selector and return specificity for a given element.
    fn spec_of(selector_str: &str, tag_name: &str, attrs: &[(&str, &str)]) -> Option<Specificity> {
        let sel = parser::parse(selector_str).unwrap();
        let (arena, el_id) = make_arena(tag_name, attrs);
        match_specificity(&sel, &arena, el_id, None, None, None)
    }

    // ============================================================
    // Specificity tests — ported from TS selector.spec.ts
    // ============================================================

    #[test]
    fn specificity_not() {
        // TS: createSelector('div').match(el) => [0, 0, 1]
        assert_eq!(spec_of("div", "div", &[]), Some([0, 0, 1]));
        // TS: createSelector(':not(span)').match(el) => [0, 0, 1]
        assert_eq!(spec_of(":not(span)", "div", &[]), Some([0, 0, 1]));
        // TS: createSelector(':not(span, a)').match(el) => [0, 0, 1]
        assert_eq!(spec_of(":not(span, a)", "div", &[]), Some([0, 0, 1]));
        // TS: createSelector(':not(span, #foo)').match(el) => [1, 0, 0]
        assert_eq!(spec_of(":not(span, #foo)", "div", &[]), Some([1, 0, 0]));
    }

    #[test]
    fn specificity_is() {
        // TS: createSelector(':is(div)').match(el) => [0, 0, 1]
        assert_eq!(spec_of(":is(div)", "div", &[]), Some([0, 0, 1]));
        // TS: createSelector(':is(div, span)').match(el) => [0, 0, 1]
        assert_eq!(spec_of(":is(div, span)", "div", &[]), Some([0, 0, 1]));
        // TS: createSelector(':is(div, #foo)').match(el) => [1, 0, 0]
        assert_eq!(spec_of(":is(div, #foo)", "div", &[]), Some([1, 0, 0]));
        // TS: createSelector(':is(div, #foo, .bar)').match(el) => [1, 0, 0]
        assert_eq!(spec_of(":is(div, #foo, .bar)", "div", &[]), Some([1, 0, 0]));
        // TS: createSelector(':is(div, #foo.bar)').match(el) => [1, 1, 0]
        assert_eq!(spec_of(":is(div, #foo.bar)", "div", &[]), Some([1, 1, 0]));
    }

    #[test]
    fn specificity_where() {
        // TS: createSelector(':where(div)').match(el) => [0, 0, 0]
        assert_eq!(spec_of(":where(div)", "div", &[]), Some([0, 0, 0]));
        // TS: createSelector(':where(div, span)').match(el) => [0, 0, 0]
        assert_eq!(spec_of(":where(div, span)", "div", &[]), Some([0, 0, 0]));
        // TS: createSelector(':where(div, #foo)').match(el) => [0, 0, 0]
        assert_eq!(spec_of(":where(div, #foo)", "div", &[]), Some([0, 0, 0]));
        // TS: createSelector(':where(div, #foo, .bar)').match(el) => [0, 0, 0]
        assert_eq!(spec_of(":where(div, #foo, .bar)", "div", &[]), Some([0, 0, 0]));
        // TS: createSelector(':where(div, #foo.bar)').match(el) => [0, 0, 0]
        assert_eq!(spec_of(":where(div, #foo.bar)", "div", &[]), Some([0, 0, 0]));
    }

    #[test]
    fn inter_element_whitespace_is_the_regular_expression() {
        let reference =
            regex::Regex::new(r"&(?:#[xX]0*(?:[9aAcCdD]|20);?|#0*(?:9|10|12|13|32);?|Tab;|NewLine;)").unwrap();
        let alphabet = [
            "&", "#", "x", "X", "0", "1", "2", "3", "9", "a", "D", "f", ";", "Tab", "NewLine", "tab", " ", "\n",
            "\u{A0}",
        ];
        markuplint_types::equivalence::for_each_string(&alphabet, 5, &mut |s| {
            let expected = reference
                .replace_all(s, " ")
                .chars()
                .all(|c| matches!(c, '\t' | '\n' | '\x0C' | '\r' | ' '));
            assert_eq!(is_inter_element_whitespace(s), expected, "{s:?}");
        });
    }

    #[test]
    fn inter_element_whitespace() {
        assert!(is_inter_element_whitespace(""));
        assert!(is_inter_element_whitespace(" \t\r\n\x0C"));
        assert!(is_inter_element_whitespace("&#x20;&Tab;&NewLine;&#10&#0013;"));
        assert!(!is_inter_element_whitespace("\u{A0}"));
        assert!(!is_inter_element_whitespace("\u{3000}"));
        assert!(!is_inter_element_whitespace("&nbsp;"));
        assert!(!is_inter_element_whitespace("&#11;"));
    }

    #[test]
    fn vue_tag_names() {
        assert!(vue_tag_name_matches("FooBar", "foo-bar"));
        assert!(vue_tag_name_matches("FooBar", "fooBar"));
        assert!(vue_tag_name_matches("foo-bar", "FooBar"));
        assert!(!vue_tag_name_matches("FooBar", "foobar"));
        assert!(vue_tag_name_matches("Tabs", "tabs"));
        assert!(!vue_tag_name_matches("tabs", "Tabs"));
        assert!(vue_tag_name_matches("Tabs.Root", "tabs.Root"));
        assert!(!vue_tag_name_matches("Tabs.Root", "Tabs.root"));
    }

    #[test]
    fn select_display_sizes() {
        assert!((select_display_size(None, false) - 1.0).abs() < f64::EPSILON);
        assert!((select_display_size(None, true) - 4.0).abs() < f64::EPSILON);
        assert!((select_display_size(Some(" +03px"), false) - 3.0).abs() < f64::EPSILON);
        assert!((select_display_size(Some("-0"), true) - 0.0).abs() < f64::EPSILON);
        assert!((select_display_size(Some("-2"), true) - 4.0).abs() < f64::EPSILON);
        assert!((select_display_size(Some("abc"), false) - 1.0).abs() < f64::EPSILON);
    }

    // ============================================================
    // Three outcomes: what the markup does not decide (TS `unknown-match.spec.ts`)
    // ============================================================

    /// An element in an arena, with `edit` applied to it first (to mark a value dynamic, add a spread).
    fn make_arena_edited(
        tag_name: &str,
        attrs: &[(&str, &str)],
        edit: impl FnOnce(&mut ElementData),
    ) -> (DomArena, NodeId) {
        use markuplint_dom::arena::DomArenaBuilder;
        use markuplint_dom::node::DocumentData;

        let mut builder = DomArenaBuilder::new();
        let doc_id = builder.push(DomNode::Document(DocumentData {
            id: 0,
            raw: String::new(),
            is_fragment: true,
            unknown_parse_error: None,
            children: vec![],
        }));
        let mut el = make_element(tag_name, attrs);
        edit(&mut el);
        let el_id = builder.push(DomNode::Element(el));
        if let Some(DomNode::Element(e)) = builder.get_mut(el_id) {
            e.base.id = el_id;
            e.base.parent = Some(doc_id);
        }
        if let Some(DomNode::Document(d)) = builder.get_mut(doc_id) {
            d.children = vec![el_id];
        }
        (builder.finish(), el_id)
    }

    fn mark(el: &mut ElementData, name: &str, edit: impl Fn(&mut MLASTHTMLAttr)) {
        for attr in &mut el.attributes {
            if let MLASTAttr::HTMLAttr(attr) = attr
                && attr.node_name == name
            {
                edit(attr);
            }
        }
    }

    fn state_of(selector: &str, arena: &DomArena, id: NodeId) -> MatchState {
        match_state(&parser::parse(selector).unwrap(), arena, id, None, None, None)
    }

    /// A fragment parsed by the HTML parser, with every `data-k` made a value known only when it is rendered.
    fn html_with_dynamic_k(html: &str) -> DomArena {
        let parser_arena = markuplint_html_parser::parse_fragment(html);
        let mut arena = markuplint_dom::html_builder::build_from_html_arena(html, &parser_arena, true);
        let ids: Vec<NodeId> = arena.elements().map(|(id, _)| id).collect();
        for id in ids {
            for attr in &mut arena.element_mut(id).unwrap().attributes {
                if let MLASTAttr::HTMLAttr(attr) = attr
                    && attr.node_name == "data-k"
                {
                    attr.is_dynamic_value = Some(true);
                }
            }
        }
        arena
    }

    fn element_named(arena: &DomArena, name: &str) -> NodeId {
        arena
            .elements()
            .find(|(_, el)| el.base.node_name.eq_ignore_ascii_case(name))
            .map(|(id, _)| id)
            .unwrap()
    }

    /// TS `#matchCombinator`: a descendant combinator tries every ancestor with the compounds to the left of it, so
    /// the nearest ancestor that matches its compound does not decide alone.
    #[test]
    fn v6_combinator_backtracks_over_every_ancestor() {
        let arena = html_with_dynamic_k("<a><b><i><b><code></code></b></i></b></a>");
        let code = element_named(&arena, "code");
        assert_eq!(state_of("a > b code", &arena, code), MatchState::Matched([0, 0, 3]));
        assert_eq!(state_of("i ~ b code", &arena, code), MatchState::Unmatched);
        let arena = html_with_dynamic_k("<p></p><i></i><b></b><s></s><code></code>");
        let code = element_named(&arena, "code");
        assert_eq!(state_of("p + i ~ code", &arena, code), MatchState::Matched([0, 0, 3]));
    }

    /// TS `#matchCombinator`: when no ancestor matches, one that the markup does not decide and whose own left side
    /// may match makes the selector not decided, even when a nearer undecided ancestor fails on its left side.
    #[test]
    fn v6_combinator_undecided_over_every_ancestor() {
        let arena = html_with_dynamic_k(r#"<section><div data-k="a"><p data-k="b"><span></span></p></div></section>"#);
        let span = element_named(&arena, "span");
        assert_eq!(
            state_of(r#"section > [data-k="v"] span"#, &arena, span),
            MatchState::Unknown([0, 1, 2])
        );
        assert_eq!(
            state_of(r#"article > [data-k="v"] span"#, &arena, span),
            MatchState::Unmatched
        );
    }

    /// TS `:has()`: a relative selector with a combinator after its subject is not decided when the markup does not
    /// decide a compound of it.
    #[test]
    fn v6_has_with_combinator_undecided() {
        let arena = html_with_dynamic_k(r#"<div><p data-k="a"><span></span></p></div>"#);
        let div = element_named(&arena, "div");
        assert_eq!(
            state_of(r#"div:has([data-k="v"] > span)"#, &arena, div),
            MatchState::Unknown([0, 1, 2])
        );
        assert_eq!(
            state_of(r#"div:has([data-k] > span)"#, &arena, div),
            MatchState::Matched([0, 1, 2])
        );
        assert_eq!(state_of(r#"div:has(i > span)"#, &arena, div), MatchState::Unmatched);
    }

    /// TS: a condition on the value of an attribute that is known only when it is rendered is not decided, a
    /// condition on its presence holds, and `matches` reads what is not decided as not matched.
    #[test]
    fn v6_match_state_dynamic_value() {
        let (arena, id) = make_arena_edited("meta", &[("charset", "c")], |el| {
            mark(el, "charset", |attr| attr.is_dynamic_value = Some(true));
        });
        assert_eq!(
            state_of(r#"meta[charset="UTF-8"]"#, &arena, id),
            MatchState::Unknown([0, 1, 1])
        );
        assert_eq!(state_of("meta[charset]", &arena, id), MatchState::Matched([0, 1, 1]));
        assert_eq!(
            state_of(r#"meta:not([charset="UTF-8"])"#, &arena, id),
            MatchState::Unknown([0, 1, 1])
        );
        assert_eq!(state_of(r#"link[charset="UTF-8"]"#, &arena, id), MatchState::Unmatched);
        assert_eq!(
            state_of(r#"meta[charset="UTF-8"], meta"#, &arena, id),
            MatchState::Matched([0, 0, 1])
        );
        let sel = parser::parse(r#"meta[charset="UTF-8"]"#).unwrap();
        assert!(!matches(&sel, &arena, id, None, None, None));
        assert!(may_match(&sel, &arena, id, None, None, None));

        let (arena, id) = make_arena_edited("div", &[("id", "i"), ("class", "c")], |el| {
            mark(el, "id", |attr| attr.is_dynamic_value = Some(true));
            mark(el, "class", |attr| attr.is_dynamic_value = Some(true));
        });
        assert_eq!(state_of("#a", &arena, id), MatchState::Unknown([1, 0, 0]));
        assert_eq!(state_of(".a", &arena, id), MatchState::Unknown([0, 1, 0]));
    }

    /// TS: what a spread attribute after an attribute, or on an element without it, may set is not decided.
    #[test]
    fn v6_match_state_spread() {
        let (arena, id) = make_arena_edited("meta", &[("charset", "UTF-16"), ("props", "")], |el| {
            mark(el, "props", |attr| attr.is_spread = Some(true));
        });
        assert_eq!(
            state_of(r#"meta[charset="UTF-8"]"#, &arena, id),
            MatchState::Unknown([0, 1, 1])
        );
        assert_eq!(
            state_of(r#"meta[charset="UTF-16"]"#, &arena, id),
            MatchState::Unknown([0, 1, 1])
        );
        assert_eq!(state_of("meta[name]", &arena, id), MatchState::Unknown([0, 1, 1]));

        // A spread before the attribute does not override it
        let (arena, id) = make_arena_edited("meta", &[("props", ""), ("charset", "UTF-16")], |el| {
            mark(el, "props", |attr| attr.is_spread = Some(true));
        });
        assert_eq!(state_of(r#"meta[charset="UTF-8"]"#, &arena, id), MatchState::Unmatched);
        assert_eq!(
            state_of(r#"meta[charset="UTF-16"]"#, &arena, id),
            MatchState::Matched([0, 1, 1])
        );
    }
}

#[cfg(test)]
mod boundary_tests;
