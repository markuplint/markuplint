//! Attribute checking shared by the four rules `invalid-attr` was split into:
//! `no-unknown-attr`, `no-disallowed-attr`, `no-invalid-attr-value` and
//! `no-restricted-attr`.
//!
//! Port of `packages/@markuplint/rules/src/attr-eligibility.ts` and
//! `attr-check.ts`. The split exists so that one answer to "what does the spec
//! say about this attribute name on this element" ([`resolve_attr_eligibility_of`])
//! feeds all three spec-driven rules; each acts on a different part of it, and
//! none re-derives it.
//!
//! The walk over elements and attributes ([`walk_attrs`]) is shared as well, so
//! the per-node `nodeRules` handling and the directive skip behave identically in every one of the four rules.

use std::sync::Arc;

use markuplint_core::mlast::{ElementType, MLASTAttr, MLASTHTMLAttr};
use markuplint_dom::arena::{DomArena, NodeId};
use markuplint_dom::helpers;
use markuplint_dom::node::ElementData;
use markuplint_types::check::candidate::get_candidate;
use markuplint_types::check::types::{CheckResult, Type, value_to_type};
use markuplint_types::spec::types::{Attribute, AttributeCondition, MLMLSpec};

use crate::aria_check::spec_of;
use crate::attr_name_key::{attr_specs_of, find_attr_spec, namespace_key_of};
use crate::create_message::{Kw, create_message_value_expected};
use crate::matching::{AskedOf, MatchState, spec_condition_state, spec_match_state};
use crate::rule::RuleConfigSet;
use crate::violation::{Reason, Violation};
use markuplint_core::i18n::Translator;

/// TS `AttrEligibility`: what the spec says about one attribute on one element, in the order the
/// pre-split `invalid-attr` rule decided it: existence, then `noUse`, then `condition`.
pub(crate) enum AttrEligibility {
    /// `data-*`, `adapt-*` and ARIA (`aria-*` / `role`) are not judged by these rules: the first
    /// two take any value by definition, ARIA is validated by the ARIA rules.
    Exempt,
    /// The spec does not define this attribute name for the element.
    Unknown { candidate: Option<String> },
    /// The spec marks the attribute as not to be used.
    NoUse,
    /// The attribute exists, but its `condition` does not hold on this element.
    ConditionNotMet,
    /// The markup does not decide the `condition` of the attribute: it is not known to be disallowed, and its value is
    /// checked against the type the spec gives it, as for an attribute that applies.
    ConditionUnknown { spec: Box<Attribute> },
    /// The attribute applies. A `ConditionalAttributeType[]` is resolved to the type of this element.
    Ok { spec: Box<Attribute> },
}

pub(crate) struct AttrCheckContext<'a> {
    pub(crate) spec: &'a MLMLSpec,
    pub(crate) arena: &'a DomArena,
    pub(crate) node_id: NodeId,
    pub(crate) el: &'a ElementData,
    pub(crate) element_type: ElementType,
    /// TS `getAttrSpecs(el, specs)`; `None` for an element the spec does not know.
    pub(crate) attr_specs: Option<Arc<Vec<Attribute>>>,
    pub(crate) rule_id: &'a str,
    pub(crate) severity: &'a crate::violation::Severity,
    /// The `reason` of the config of the element.
    pub(crate) reason: Option<&'a Reason>,
    /// TS `t()` for the locale of the run.
    pub(crate) tr: markuplint_core::i18n::Translator<'static>,
}

impl AttrCheckContext<'_> {
    pub(crate) fn is_html(&self) -> bool {
        self.element_type == ElementType::Html
    }
}

/// Runs `check` on every attribute of every element the rule applies to.
///
/// `parse_options` runs once per element, since `nodeRules` can give an element
/// options of its own. An element the rule is disabled for (globally or by
/// `nodeRules`) and attributes that are parser directives are skipped.
pub(crate) fn walk_attrs<O>(
    rule_id: &str,
    arena: &DomArena,
    spec: &MLMLSpec,
    config: &RuleConfigSet,
    parse_options: impl Fn(&serde_json::Value) -> O,
    mut check: impl FnMut(&O, &MLASTHTMLAttr, &AttrCheckContext<'_>) -> Vec<Violation>,
) -> Vec<Violation> {
    let mut violations = Vec::new();

    for (node_id, el) in arena.elements() {
        let rule_config = config.get(node_id);
        if rule_config.disabled {
            continue;
        }

        let options = parse_options(&rule_config.options);
        let attr_specs = attr_specs_of(spec, el);

        for attr in &el.attributes {
            let MLASTAttr::HTMLAttr(html_attr) = attr else {
                continue;
            };
            if html_attr.is_directive == Some(true) {
                continue;
            }

            let ctx = AttrCheckContext {
                spec,
                arena,
                node_id,
                el,
                element_type: el.element_type.clone(),
                attr_specs: attr_specs.clone(),
                rule_id,
                severity: &rule_config.severity,
                reason: rule_config.reason.as_ref(),
                tr: config.translator(),
            };
            violations.extend(check(&options, html_attr, &ctx));
        }
    }

    violations
}

/// Runs `f` with an [`AttrCheckContext`] for the element of `element`, for a rule that walks
/// elements itself ([`crate::aria_check::walk_elements`]) but asks the spec about attributes the
/// way the attribute rules do.
pub(crate) fn with_element_attr_context<R>(
    element: &crate::aria_check::ElementContext<'_>,
    f: impl FnOnce(&AttrCheckContext<'_>) -> R,
) -> R {
    f(&AttrCheckContext {
        spec: element.spec,
        arena: element.arena,
        node_id: element.node_id,
        el: element.el,
        element_type: element.el.element_type.clone(),
        attr_specs: attr_specs_of(element.spec, element.el),
        rule_id: element.rule_id,
        severity: &element.severity,
        reason: element.reason,
        tr: element.tr,
    })
}

/// Whether the attribute spec named `name` has the type `Boolean`.
///
/// TS: `attrSpecs.find(a => a.name === name)?.type === 'Boolean'`. The name is matched exactly.
pub(crate) fn attr_spec_is_boolean(name: &str, ctx: &AttrCheckContext<'_>) -> bool {
    ctx.attr_specs.as_ref().is_some_and(|specs| {
        specs
            .iter()
            .find(|s| s.name.as_deref() == Some(name))
            .is_some_and(|s| s.attr_type.as_str() == Some("Boolean"))
    })
}

/// TS `EXEMPT_NAME_PATTERN`: `/^(?:data-.+|adapt-.+|aria-.+|role)$/`.
fn is_exempt_name(name: &str) -> bool {
    (name.len() > 5 && name.starts_with("data-"))
        || (name.len() > 6 && name.starts_with("adapt-"))
        || (name.len() > 5 && name.starts_with("aria-"))
        || name == "role"
}

/// TS `resolveAttrEligibility(name, node, attrSpecs)` without the attribute: `name` is a name of
/// the spec and is looked up as written, which is what a rule does for the native attribute of an
/// ARIA one. An element the spec does not know has no attribute that applies.
pub(crate) fn resolve_attr_eligibility(name: &str, ctx: &AttrCheckContext<'_>) -> AttrEligibility {
    let Some(specs) = ctx.attr_specs.as_ref() else {
        return AttrEligibility::Unknown { candidate: None };
    };
    resolve(name, None, specs, ctx)
}

/// TS `resolveAttrEligibility(name, node, attrSpecs, attr)`: whether a spelling is the name of a
/// spec is up to the attribute, and the DOM decides it (`MLAttr#isNamedBy`).
pub(crate) fn resolve_attr_eligibility_of(
    attr: &MLASTHTMLAttr,
    specs: &[Attribute],
    ctx: &AttrCheckContext<'_>,
) -> AttrEligibility {
    resolve(helpers::attr_name(attr), Some(attr), specs, ctx)
}

fn resolve(
    name: &str,
    attr: Option<&MLASTHTMLAttr>,
    specs: &[Attribute],
    ctx: &AttrCheckContext<'_>,
) -> AttrEligibility {
    // The name that the DOM gives the attribute is what a pattern of a namespace is tested against
    let exempt_name = attr.map_or_else(|| name.to_owned(), |a| namespace_key_of(ctx.el, a));
    if is_exempt_name(&exempt_name) {
        return AttrEligibility::Exempt;
    }

    let found = match attr {
        Some(a) => find_attr_spec(specs, ctx.el, a),
        None => specs.iter().find(|s| s.name.as_deref() == Some(name)),
    };

    let Some(found) = found else {
        // The key of a family of names (`msg-*`) is no name to suggest
        let names: Vec<&str> = specs
            .iter()
            .filter(|s| crate::attr_name_key::name_pattern_of(s).is_none())
            .filter_map(|s| s.name.as_deref())
            .collect();
        return AttrEligibility::Unknown {
            candidate: get_candidate(name, &names),
        };
    };

    if found.no_use == Some(true) {
        return AttrEligibility::NoUse;
    }

    let mut spec = found.clone();

    // Resolve ConditionalAttributeType[] to a concrete type based on element matching (#3598).
    if is_conditional_attribute_type_array(&spec.attr_type) {
        let matched: Vec<&serde_json::Value> = spec.attr_type.as_array().map_or_default(|entries| {
            entries
                .iter()
                .filter(|entry| {
                    entry
                        .get("condition")
                        .and_then(condition_selector)
                        .is_some_and(|selector| node_matches(&selector, ctx))
                })
                .collect()
        });
        spec.attr_type = combine_matched_conditional_types(&matched);
    }

    let owner = (ctx.node_id, AskedOf::AttrOwner);
    match attr_match_state(ctx.arena, owner, ctx.spec, spec.condition.as_ref()) {
        MatchState::Unmatched => AttrEligibility::ConditionNotMet,
        MatchState::Unknown => AttrEligibility::ConditionUnknown { spec: Box::new(spec) },
        MatchState::Matched => AttrEligibility::Ok { spec: Box::new(spec) },
    }
}

/// Whether the spec lets elements of this name carry properties it does not
/// define (`possibleToAddProperties`), in which case an unrecognized or
/// condition-less attribute is not reported.
pub(crate) fn element_allows_additional_properties(ctx: &AttrCheckContext<'_>) -> bool {
    spec_of(ctx.spec, ctx.el).is_some_and(|s| s.possible_to_add_properties == Some(true))
}

/// Reports with `raw` set to the attribute name only.
pub(crate) fn attr_violation(ctx: &AttrCheckContext<'_>, html_attr: &MLASTHTMLAttr, message: String) -> Violation {
    Violation {
        spec_conformance: None,
        rule_id: ctx.rule_id.to_string(),
        name: None,
        severity: *ctx.severity,
        message,
        line: html_attr.name.line,
        col: html_attr.name.col,
        raw: html_attr.name.raw.clone(),
        reason: ctx.reason.cloned(),
        fix: None,
    }
}

/// Reports with `raw` set to the full attribute text, used for noUse flags
/// where TS reports the entire attribute.
pub(crate) fn attr_full_violation(ctx: &AttrCheckContext<'_>, html_attr: &MLASTHTMLAttr, message: String) -> Violation {
    Violation {
        spec_conformance: None,
        rule_id: ctx.rule_id.to_string(),
        name: None,
        severity: *ctx.severity,
        message,
        line: html_attr.name.line,
        col: html_attr.name.col,
        raw: html_attr.raw.clone(),
        reason: ctx.reason.cloned(),
        fix: None,
    }
}

/// Reports the value: at the position of the value as it is written, with `raw` set to what it is (TS `attr.value`).
pub(crate) fn attr_value_violation(
    ctx: &AttrCheckContext<'_>,
    html_attr: &MLASTHTMLAttr,
    message: String,
) -> Violation {
    Violation {
        spec_conformance: None,
        rule_id: ctx.rule_id.to_string(),
        name: None,
        severity: *ctx.severity,
        message,
        line: html_attr.value.line,
        col: html_attr.value.col,
        raw: helpers::attr_value(html_attr).to_owned(),
        reason: ctx.reason.cloned(),
        fix: None,
    }
}

/// TS `node.matches(selector)`, which reads a selector that the markup does not decide (a spread
/// attribute may set an attribute it names, [`MatchState::Unknown`]) as not matched. So the
/// `datetime` of a `<time>` that a spread attribute may give a `format` matches neither of its
/// conditional types, and is read as `Any`.
fn node_matches(selector: &str, ctx: &AttrCheckContext<'_>) -> bool {
    let owner = (ctx.node_id, AskedOf::AttrOwner);
    spec_match_state("spec attribute condition", selector, ctx.arena, owner, ctx.spec) == MatchState::Matched
}

/// TS `attrMatchState`: whether the `condition` of an attribute holds on the element. No condition holds.
pub(crate) fn attr_match_state(
    arena: &DomArena,
    asked: (NodeId, AskedOf),
    spec: &MLMLSpec,
    condition: Option<&AttributeCondition>,
) -> MatchState {
    condition.map_or(MatchState::Matched, |condition| {
        spec_condition_state("spec attribute condition", condition, arena, asked, spec)
    })
}

/// A `ConditionalAttributeType[]`, discriminated as TS's `isConditionalAttributeType()`
/// does: an array whose first entry is an object carrying a `condition` key.
fn is_conditional_attribute_type_array(attr_type: &serde_json::Value) -> bool {
    attr_type
        .as_array()
        .and_then(|entries| entries.first())
        .is_some_and(|first| first.get("condition").is_some())
}

/// A condition is a selector string, or several that are joined as a selector list.
fn condition_selector(condition: &serde_json::Value) -> Option<String> {
    match condition {
        serde_json::Value::String(selector) => Some(selector.clone()),
        serde_json::Value::Array(selectors) => {
            let parts: Vec<&str> = selectors.iter().filter_map(serde_json::Value::as_str).collect();
            Some(parts.join(","))
        }
        _ => None,
    }
}

/// TS `combineMatchedConditionalTypes`: enum entries that match together are simultaneous
/// constraints (`link[as]` with `rel="preload modulepreload"`), and the type is their
/// intersection; a non-enum overlap stays on the first match, as those entries are ordered
/// alternatives. No match is `Any`: an element that matches no condition has no value constraint.
fn combine_matched_conditional_types(matched: &[&serde_json::Value]) -> serde_json::Value {
    let Some(first) = matched.first() else {
        return serde_json::Value::String("Any".to_owned());
    };
    let first_type = first.get("type").cloned().unwrap_or(serde_json::Value::Null);
    let mut enums: Vec<&serde_json::Map<String, serde_json::Value>> = Vec::new();
    for entry in matched {
        let Some(plain) = entry.get("type").and_then(plain_enum) else {
            return first_type;
        };
        enums.push(plain);
    }
    if enums.len() == 1 {
        return first_type;
    }
    intersect_enums(&enums)
}

/// TS `isPlainEnum`.
fn plain_enum(type_def: &serde_json::Value) -> Option<&serde_json::Map<String, serde_json::Value>> {
    let obj = type_def.as_object()?;
    obj.get("enum")
        .and_then(serde_json::Value::as_array)
        .is_some_and(|e| !e.is_empty())
        .then_some(obj)
}

/// TS `intersectEnums`: the tokens every enum accepts, in the order of the entries; case and
/// surrounding spaces follow the stricter side. Disjoint sets are a pattern that matches nothing.
fn intersect_enums(enums: &[&serde_json::Map<String, serde_json::Value>]) -> serde_json::Value {
    let flag = |item: &serde_json::Map<String, serde_json::Value>, key: &str| {
        item.get(key).and_then(serde_json::Value::as_bool)
    };
    let case_insensitive = enums.iter().all(|item| flag(item, "caseInsensitive") != Some(false));
    let types: Vec<Option<Type>> = enums
        .iter()
        .map(|item| value_to_type(&serde_json::Value::Object((*item).clone())))
        .collect();
    let mut tokens: Vec<String> = Vec::new();
    for item in enums {
        for token in item
            .get("enum")
            .and_then(serde_json::Value::as_array)
            .into_iter()
            .flatten()
            .filter_map(serde_json::Value::as_str)
        {
            let accepted_by_all = types.iter().all(|t| {
                t.as_ref()
                    .is_some_and(|t| markuplint_types::check::check(token, t, None).is_matched())
            });
            if !accepted_by_all {
                continue;
            }
            let same = |existing: &String| {
                if case_insensitive {
                    existing.to_lowercase() == token.to_lowercase()
                } else {
                    existing == token
                }
            };
            if tokens.iter().any(same) {
                continue;
            }
            tokens.push(token.to_owned());
        }
    }
    if tokens.is_empty() {
        return serde_json::json!({ "pattern": "/(?!)/" });
    }
    let mut result = serde_json::Map::new();
    result.insert("enum".to_owned(), serde_json::json!(tokens));
    if !case_insensitive {
        result.insert("caseInsensitive".to_owned(), serde_json::Value::Bool(false));
    }
    if enums
        .iter()
        .all(|item| flag(item, "disallowToSurroundBySpaces") == Some(false))
    {
        result.insert("disallowToSurroundBySpaces".to_owned(), serde_json::Value::Bool(false));
    }
    serde_json::Value::Object(result)
}

/// TS `MLAttr#locateInValue(start, end)`: where the part of the decoded value between the byte
/// offsets `start` and `end` is written, as `(line, col, raw)`; `decoded` is the value of the markup
/// ([`MLASTHTMLAttr::markup_value`]). `None` when it has no such part. An offset may be between the
/// halves of a character ([`markuplint_types::js_string::HALF_LEN`]).
pub(crate) fn locate_in_decoded_value(
    html_attr: &MLASTHTMLAttr,
    decoded: &markuplint_core::attr_value::DecodedAttrValue,
    start: usize,
    end: usize,
) -> Option<(u32, u32, String)> {
    let token = &html_attr.value;
    let place = |offset: usize| {
        if offset > decoded.value.len() {
            return None;
        }
        let boundary = decoded.value.floor_char_boundary(offset);
        let written = *decoded.offsets.get(decoded.value[..boundary].chars().count())?;
        // Both halves of a character reference are at its `&`
        let is_reference = token.raw.get(written..)?.starts_with('&');
        Some(if is_reference {
            written
        } else {
            written + offset - boundary
        })
    };
    let (raw_start, raw_end) = (place(start)?, place(end)?);
    let raw = markuplint_types::js_string::slice(&token.raw, raw_start, raw_end);
    let (line, column) = markuplint_types::token::get_position(&token.raw, raw_start);
    let line = u32::try_from(line).unwrap_or(1);
    let column = u32::try_from(column).unwrap_or(1);
    // The value starts after the quote on its first line only
    let col = if line > 1 { column } else { token.col + column - 1 };
    Some((token.line + line - 1, col, raw.into_owned()))
}

/// TS `offsetInValue` (of `no-invalid-attr-value`): the byte offset in `value` of the place `line`
/// and `col` (from 0; `col` counts UTF-16 code units, as JS does) give, or `None` when the value
/// has no such place.
pub(crate) fn offset_in_value(value: &str, line: usize, col: usize) -> Option<usize> {
    let mut offset = 0;
    for _ in 0..line {
        offset += value.get(offset..)?.find('\n')? + 1;
    }
    markuplint_types::js_string::offset_after(value, offset, col)
}

/// Where an unmatched value is in the value (TS `Loc`): the line and column are 0-based offsets
/// from the start of the value.
pub(crate) struct ValueLoc {
    pub(crate) raw: String,
    pub(crate) line: usize,
    pub(crate) col: usize,
}

/// One `invalid-value` result of TS `attrCheck`.
pub(crate) struct InvalidValue {
    pub(crate) message: String,
    pub(crate) loc: ValueLoc,
}

/// TS `attrCheck(t, name, value, isCustomRule, spec)` for a value: `None` when the value is valid
/// (or not judged), else one entry per position, the messages of the alternatives that fail at one
/// position joined with `. Or, `.
pub(crate) fn attr_check_value(
    tr: Translator<'_>,
    name: &str,
    value: &str,
    is_custom_rule: bool,
    attr_type: &serde_json::Value,
    presentation_attribute: bool,
) -> Option<Vec<InvalidValue>> {
    if !is_custom_rule && (is_namespaced(name, "data-") || is_namespaced(name, "aria-") || name == "role") {
        return None;
    }
    if !is_custom_rule && is_namespaced(name, "adapt-") {
        return None;
    }
    if is_conditional_attribute_type_array(attr_type) {
        return None;
    }

    // A presentation attribute is parsed as a value of its CSS property, and every CSS property
    // accepts the CSS-wide keywords; the types of the attribute do not list them, so they are
    // accepted here (`d` and the two transform attributes included: the table of the section maps
    // them to the properties `d` and `transform`).
    //
    // > These are attributes whose name matches (or is similar to) a given CSS property and whose
    // > value is parsed as a value of that property.
    //
    // @see https://w3c.github.io/svgwg/svg2-draft/styling.html#PresentationAttributes
    //
    // > As specified in CSS Values and Units [css-values-3], all CSS properties can accept these
    // > values.
    //
    // @see https://drafts.csswg.org/css-cascade-5/#defaulting-keywords
    if presentation_attribute && is_css_wide_keyword_value(value) {
        return None;
    }

    let types: Vec<&serde_json::Value> = match attr_type {
        serde_json::Value::Array(arr) => arr.iter().collect(),
        serde_json::Value::Null => return None,
        other => vec![other],
    };

    let mut invalid: Vec<(String, InvalidValue)> = Vec::new();
    for type_val in types {
        let (message, loc) = value_check(tr, name, value, type_val, is_custom_rule)?;
        let key = format!("{}:{}", loc.line, loc.col);
        if let Some((_, current)) = invalid.iter_mut().find(|(k, _)| *k == key) {
            current.message =
                [current.message.as_str(), message.as_str()].join(&(tr.t(". ", &[]) + &tr.t("Or, ", &[])));
            current.loc = loc;
        } else {
            invalid.push((key, InvalidValue { message, loc }));
        }
    }
    Some(invalid.into_iter().map(|(_, v)| v).collect())
}

/// TS `CSS_WIDE_KEYWORD_VALUE`: a value that is nothing but a CSS-wide keyword. CSS ignores the
/// white space of ASCII (not U+00A0 or U+3000) and the comments around a keyword, and matches a
/// keyword ASCII case-insensitively.
///
/// @see <https://drafts.csswg.org/css-values-4/#common-keywords>
/// @see <https://drafts.csswg.org/css-syntax-3/#whitespace>
fn is_css_wide_keyword_value(value: &str) -> bool {
    /// Skips the white space and the comments at the start (or, with `rev`, at the end).
    fn skip_ignorable(mut s: &str, rev: bool) -> Option<&str> {
        loop {
            let trimmed = if rev {
                s.trim_end_matches(['\t', '\n', '\x0C', '\r', ' '])
            } else {
                s.trim_start_matches(['\t', '\n', '\x0C', '\r', ' '])
            };
            s = trimmed;
            if !rev && s.starts_with("/*") {
                s = &s[2 + s[2..].find("*/")? + 2..];
            } else if rev && s.ends_with("*/") && s.len() >= 4 {
                // The comment that ends the value: the last `/*` before it that is not inside it
                let body = &s[..s.len() - 2];
                let start = body.rfind("/*")?;
                s = &s[..start];
            } else {
                return Some(s);
            }
        }
    }
    let Some(start) = skip_ignorable(value, false) else {
        return false;
    };
    let Some(keyword) = skip_ignorable(start, true) else {
        return false;
    };
    ["inherit", "initial", "unset", "revert", "revert-layer"]
        .iter()
        .any(|k| keyword.eq_ignore_ascii_case(k))
}

/// JS `/^<prefix>.+$/`: the prefix and at least one more character.
fn is_namespaced(name: &str, prefix: &str) -> bool {
    name.len() > prefix.len() && name.starts_with(prefix)
}

/// TS `valueCheck`: `None` when the value matches the type.
fn value_check(
    tr: Translator<'_>,
    name: &str,
    value: &str,
    type_val: &serde_json::Value,
    is_custom_rule: bool,
) -> Option<(String, ValueLoc)> {
    // The presence of a boolean attribute is its true value, and the value, if there is one, is the empty
    // string or the name of the attribute, which is the enumerated type of those two (TS `valueCheck`).
    // https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#boolean-attributes
    let boolean_type;
    let type_val = if type_val.as_str() == Some("Boolean") {
        boolean_type = serde_json::json!({ "enum": ["", name], "disallowToSurroundBySpaces": true });
        &boolean_type
    } else {
        type_val
    };
    // A type the checker cannot read accepts any value
    let type_def = value_to_type(type_val)?;
    let CheckResult::Unmatched(matches) = markuplint_types::check::check_with(value, &type_def, &|literal| {
        if is_custom_rule {
            crate::diagnostic::report_option_literal("type", literal);
        } else {
            crate::diagnostic::report_unreadable_literal(&format!("spec type of the \"{name}\" attribute"), literal);
        }
    }) else {
        return None;
    };
    let base = tr.t("the \"{0*}\" {1}", &[Kw::S(name), Kw::S("attribute")]);
    let message = create_message_value_expected(tr, &base, &type_def, &matches);
    Some((
        message,
        ValueLoc {
            raw: matches.raw.clone(),
            line: matches.line.saturating_sub(1),
            col: matches.column.saturating_sub(1),
        },
    ))
}

/// TS `createNameOptionLookup(stringValue)`: the value an option that lists attributes
/// (`allowAttrs`, `disallowAttrs`) gives `attr`, `None` when no entry names it. A bare name gives `any`. An entry
/// spelled as the attribute is written wins, the last of a spelling wins; otherwise the last entry
/// that the attribute accepts (`MLAttr#isNamedBy`) wins.
pub(crate) fn lookup_name_option(
    option: Option<&serde_json::Value>,
    el: &ElementData,
    attr: &MLASTHTMLAttr,
    any: &serde_json::Value,
) -> Option<serde_json::Value> {
    let entries: Vec<(String, serde_json::Value)> = match option? {
        serde_json::Value::Array(arr) => arr
            .iter()
            .filter_map(|entry| match entry {
                serde_json::Value::String(name) => Some((name.clone(), any.clone())),
                serde_json::Value::Object(obj) => Some((
                    obj.get("name")?.as_str()?.to_owned(),
                    obj.get("value").cloned().unwrap_or(serde_json::Value::Null),
                )),
                _ => None,
            })
            .collect(),
        serde_json::Value::Object(obj) => obj.iter().map(|(k, v)| (k.clone(), v.clone())).collect(),
        _ => return None,
    };
    let name = helpers::attr_name(attr);
    if let Some((_, value)) = entries.iter().rev().find(|(n, _)| n == name) {
        return Some(value.clone());
    }
    entries
        .into_iter()
        .rev()
        .find(|(n, _)| helpers::is_named_by(el, attr, n))
        .map(|(_, v)| v)
}

/// TS `createPrefixMatcher()`: whether the attribute has one of the prefixes of
/// `ignoreAttrNamePrefix` (`MLAttr#isPrefixedBy`).
pub(crate) fn has_ignored_prefix(options: &serde_json::Value, el: &ElementData, attr: &MLASTHTMLAttr) -> bool {
    match options.get("ignoreAttrNamePrefix") {
        Some(serde_json::Value::String(prefix)) => helpers::is_prefixed_by(el, attr, prefix),
        Some(serde_json::Value::Array(prefixes)) => prefixes
            .iter()
            .filter_map(serde_json::Value::as_str)
            .any(|prefix| helpers::is_prefixed_by(el, attr, prefix)),
        _ => false,
    }
}
