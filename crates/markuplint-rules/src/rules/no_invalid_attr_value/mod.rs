//! `no-invalid-attr-value` rule: report attribute values that violate the spec type.
//!
//! Ports `packages/@markuplint/rules/src/no-invalid-attr-value/`. An attribute listed in
//! `allowAttrs` is checked against the type the option gives it; any other attribute is
//! checked against its spec type, but only when the spec says the attribute applies
//! (a name `no-unknown-attr` or `no-disallowed-attr` reports is not checked here).

use markuplint_core::i18n::Primitive as Kw;
use markuplint_core::mlast::{MLASTAttr, MLASTHTMLAttr};
use markuplint_dom::arena::DomArena;
use markuplint_dom::helpers;
use markuplint_types::spec::types::{Attribute, MLMLSpec};
use markuplint_types::w3c::smil_timing::compare_clock_values;

use crate::attr_check::{
    AttrCheckContext, AttrEligibility, attr_check_value, get_clean_value, lookup_name_option,
    resolve_attr_eligibility_of, walk_attrs,
};
use crate::rule::{Rule, RuleConfigSet};
use crate::violation::Violation;

#[cfg(test)]
mod tests;

pub struct NoInvalidAttrValue;

impl Rule for NoInvalidAttrValue {
    fn id(&self) -> &'static str {
        "no-invalid-attr-value"
    }

    fn verify(&self, arena: &DomArena, spec: &MLMLSpec, config: &RuleConfigSet) -> Vec<Violation> {
        walk_attrs(self.id(), arena, spec, config, Clone::clone, check)
    }
}

/// TS `MLElement#mayHaveUnknownAttribute(name)`: a spread attribute after the last attribute of the
/// name (or with none of the name written) may set it, so the value that the markup shows is not
/// the one the element has.
fn may_have_unknown_attribute(el: &markuplint_dom::node::ElementData, name: &str) -> bool {
    if el.attributes.iter().any(MLASTAttr::spread_overrides_written) {
        return true;
    }
    let mut unknown = false;
    for attr in &el.attributes {
        if attr.is_spread() {
            unknown = true;
            continue;
        }
        if let MLASTAttr::HTMLAttr(attr) = attr
            && attr.is_directive != Some(true)
            && !helpers::is_absent(attr)
            && helpers::is_named_by(el, attr, name)
        {
            unknown = false;
        }
    }
    unknown
}

/// The attribute whose clock value the value of `name` must not be greater than
/// (`clockValueNotGreaterThan`), with its value, when that value is one its own type accepts: an
/// invalid value has its own report, and the user agent ignores it, so it is not compared. A spread
/// attribute after either of the two may set it: the values that the markup shows are not compared.
fn clock_upper_bound(
    name: &str,
    spec: &Attribute,
    specs: &[Attribute],
    ctx: &AttrCheckContext<'_>,
) -> Option<(String, String)> {
    let upper_name = spec.clock_value_not_greater_than.as_deref()?;
    let upper = helpers::get_attr_node_from_el(ctx.el, upper_name)?;
    if upper.is_dynamic_value == Some(true)
        || helpers::is_absent(upper)
        || may_have_unknown_attribute(ctx.el, name)
        || may_have_unknown_attribute(ctx.el, upper_name)
    {
        return None;
    }
    let AttrEligibility::Ok { spec: upper_spec } = resolve_attr_eligibility_of(upper, specs, ctx) else {
        return None;
    };
    let upper_value = helpers::attr_value(upper);
    let upper_invalid = attr_check_value(
        ctx.tr,
        upper_name,
        upper_value,
        false,
        &upper_spec.attr_type,
        upper_spec.presentation_attribute == Some(true),
    );
    upper_invalid
        .is_none_or(|list| list.is_empty())
        .then(|| (upper_name.to_owned(), upper_value.to_owned()))
}

/// A violation that points at the whole value as it is written.
fn value_violation(
    ctx: &AttrCheckContext<'_>,
    value_node: &markuplint_core::mlast::MLASTToken,
    message: String,
) -> Violation {
    Violation {
        spec_conformance: None,
        rule_id: ctx.rule_id.to_string(),
        name: None,
        severity: *ctx.severity,
        message,
        line: value_node.line,
        col: value_node.col,
        raw: value_node.raw.clone(),
        reason: None,
        fix: None,
    }
}

fn check(options: &serde_json::Value, html_attr: &MLASTHTMLAttr, ctx: &AttrCheckContext<'_>) -> Vec<Violation> {
    // A prop that the component may take for itself is not an attribute that the markup tells
    // (TS `MLAttr#mayBeConsumed`)
    if crate::helpers::attr_may_be_consumed(ctx.el, html_attr) {
        return vec![];
    }
    // Of two attributes of one name, the element has the other one (`no-duplicate-attr` reports
    // this one)
    if helpers::is_overridden(ctx.el, html_attr) {
        return vec![];
    }
    let name = helpers::attr_name(html_attr);
    // TS `attr.value`: the character references of a value written in the markup are decoded
    let decoded = crate::attr_check::decoded_written_value(html_attr);
    let value = decoded
        .as_ref()
        .map_or_else(|| get_clean_value(html_attr), |d| d.value.as_str());

    // Whether an entry of `allowAttrs` is the attribute is up to the attribute: the DOM decides
    // whether two spellings are one name (`MLAttr#isNamedBy`).
    let any = serde_json::Value::String("Any".to_owned());
    let allow_type = lookup_name_option(options.get("allowAttrs"), ctx.el, html_attr, &any);

    let mut same_value_as: Option<String> = None;
    // The attribute whose clock value this one's must not be greater than, when its value is one
    // that its own type accepts: an invalid value has its own report, and the user agent ignores
    // it, so it is not compared
    let mut not_greater_than: Option<(String, String)> = None;
    let invalid = if let Some(allow_type) = allow_type {
        attr_check_value(ctx.tr, name, value, true, &allow_type, false)
    } else {
        if !ctx.is_html() {
            return vec![];
        }
        let Some(specs) = ctx.attr_specs.as_ref() else {
            return vec![];
        };
        let AttrEligibility::Ok { spec } = resolve_attr_eligibility_of(html_attr, specs, ctx) else {
            return vec![];
        };
        same_value_as.clone_from(&spec.same_value_as);

        // Only on this path, with the types of the specification: a type of `allowAttrs` has no
        // bound
        not_greater_than = clock_upper_bound(name, &spec, specs, ctx);

        attr_check_value(
            ctx.tr,
            name,
            value,
            false,
            &spec.attr_type,
            spec.presentation_attribute == Some(true),
        )
    };

    // TS `attr.isDynamicValue`: a value that is not known is not judged
    if html_attr.is_dynamic_value == Some(true) {
        return vec![];
    }

    let value_node = &html_attr.value;
    let mut violations = Vec::new();

    // The attribute that this one has to have the value of: when it is absent the attribute is not
    // allowed (`condition`), which is not this rule's to say, and a value that is code is not
    // compared. ASCII case-insensitive, as the HTML Standard compares them (TS `asciiLowerCase`).
    if let Some(other_name) = same_value_as.as_deref()
        && let Some(other) = helpers::get_attr_node_from_el(ctx.el, other_name)
        && other.is_dynamic_value != Some(true)
        && !crate::attr_check::attr_dom_value(other).eq_ignore_ascii_case(value)
    {
        violations.push(value_violation(
            ctx,
            value_node,
            ctx.tr.finish(&ctx.tr.t(
                "{0} expects {1}",
                &[
                    Kw::S(&ctx.tr.t("the \"{0*}\" {1}", &[Kw::S(name), Kw::S("attribute")])),
                    Kw::S(&format!("\"{}\"", crate::attr_check::attr_dom_value(other))),
                ],
            )),
        ));
    }

    // > If both min and max attributes are specified then the max value must be greater than or
    // > equal to the min value. If this requirement is not fulfilled then both attributes are
    // > ignored.
    //
    // @see https://www.w3.org/TR/smil-animation/#MinMax
    //
    // A value that is not a clock value (`media`, `indefinite`) sets no bound and is not compared.
    if let Some((upper_name, upper_value)) = &not_greater_than
        && invalid.as_ref().is_none_or(Vec::is_empty)
        && compare_clock_values(value, upper_value) == Some(std::cmp::Ordering::Greater)
    {
        violations.push(value_violation(
            ctx,
            value_node,
            ctx.tr.finish(&ctx.tr.t(
                "The value of the \"{0*}\" attribute must be less than or equal to {1}",
                &[
                    Kw::S(name),
                    Kw::S(&ctx.tr.t("the value of the \"{0*}\" attribute", &[Kw::S(upper_name)])),
                ],
            )),
        ));
    }

    violations.extend(
        invalid
            .unwrap_or_default()
            .into_iter()
            .map(|one| invalid_value_violation(ctx, html_attr, decoded.as_ref(), one)),
    );
    violations
}

/// The report of one `invalid-value` result: at the part of the value as it is written, or at the
/// whole value of an expression.
fn invalid_value_violation(
    ctx: &AttrCheckContext<'_>,
    html_attr: &MLASTHTMLAttr,
    decoded: Option<&crate::decode::DecodedAttrValue>,
    one: crate::attr_check::InvalidValue,
) -> Violation {
    let value_node = &html_attr.value;
    // The value is the source with its character references decoded: the part is reported where
    // it is written
    let located = decoded.and_then(|decoded| {
        let offset = crate::attr_check::offset_in_value(&decoded.value, one.loc.line, one.loc.col)?;
        crate::attr_check::locate_in_decoded_value(html_attr, decoded, offset, offset + one.loc.raw.len())
    });
    // The value of an expression is what the code results in, so a position in it is not a
    // position in the source (an escape, a quote): the whole value that is written is reported
    let (line, col, raw) = if html_attr.is_expression_value == Some(true) {
        (value_node.line, value_node.col, value_node.raw.clone())
    } else if let Some(located) = located {
        located
    } else {
        let loc_line = u32::try_from(one.loc.line).unwrap_or(u32::MAX);
        let loc_col = u32::try_from(one.loc.col).unwrap_or(u32::MAX);
        let col = if one.loc.line > 0 {
            loc_col + 1
        } else {
            value_node.col + loc_col
        };
        (value_node.line + loc_line, col, one.loc.raw)
    };
    Violation {
        spec_conformance: None,
        rule_id: ctx.rule_id.to_string(),
        name: None,
        severity: *ctx.severity,
        message: ctx.tr.finish(&one.message),
        line,
        col,
        raw,
        reason: None,
        fix: None,
    }
}
