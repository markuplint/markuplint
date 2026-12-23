//! `no-restricted-attr` rule: report attributes the user disallowed through `disallowAttrs`.
//!
//! Ports `packages/@markuplint/rules/src/no-restricted-attr/`. Purely user-defined
//! denylisting, independent of what the spec says: it applies to every element, not
//! only HTML ones.

use markuplint_core::i18n::Primitive as Kw;
use markuplint_core::mlast::MLASTHTMLAttr;
use markuplint_dom::arena::DomArena;
use markuplint_types::spec::types::MLMLSpec;
use serde_json::Value;

use crate::attr_check::{
    AttrCheckContext, attr_check_value, attr_value_violation, attr_violation, lookup_name_option, walk_attrs,
};
use crate::rule::{Rule, RuleConfigSet};
use crate::violation::Violation;

#[cfg(test)]
mod tests;

pub struct NoRestrictedAttr;

impl Rule for NoRestrictedAttr {
    fn id(&self) -> &'static str {
        "no-restricted-attr"
    }

    fn verify(&self, arena: &DomArena, spec: &MLMLSpec, config: &RuleConfigSet) -> Vec<Violation> {
        walk_attrs(self.id(), arena, spec, config, Value::clone, |options, attr, ctx| {
            check(options, attr, ctx).into_iter().collect()
        })
    }
}

fn check(options: &Value, html_attr: &MLASTHTMLAttr, ctx: &AttrCheckContext<'_>) -> Option<Violation> {
    // A prop that the component may take for itself is not an attribute that the markup tells
    // (TS `MLAttr#mayBeConsumed`)
    if crate::helpers::attr_may_be_consumed(ctx.el, html_attr) {
        return None;
    }
    let any = Value::String("Any".to_owned());
    let disallowed = lookup_name_option(options.get("disallowAttrs"), ctx.el, html_attr, &any)
        .filter(|disallowed| !disallowed.is_null())?;

    let tr = ctx.tr;
    let name = markuplint_dom::helpers::attr_name(html_attr);
    let the_attr = tr.t("the \"{0*}\" {1}", &[Kw::S(name), Kw::S("attribute")]);

    if disallowed == any {
        let message = tr.finish(&tr.t("{0} is disallowed", &[Kw::S(&the_attr)]));
        return Some(attr_violation(ctx, html_attr, message));
    }
    // TS checks the name first: a value that is not known (`attr.isDynamicValue`) is not judged
    if html_attr.is_dynamic_value == Some(true) {
        return None;
    }

    let value = markuplint_dom::helpers::attr_value(html_attr);
    let message = if let Some(pattern) = disallowed.get("pattern").and_then(Value::as_str) {
        crate::helpers::pattern_match(value, pattern).then(|| {
            tr.t(
                "{0} is matched with the below disallowed patterns: {1}",
                &[Kw::S(&the_attr), Kw::S(pattern)],
            )
        })
    } else {
        let is_of_type = attr_check_value(tr, name, value, true, &disallowed, false).is_none();
        is_of_type.then(|| {
            if let Some(values) = disallowed.get("enum").and_then(Value::as_array) {
                let values: Vec<&str> = values.iter().filter_map(Value::as_str).collect();
                tr.t(
                    "{0} is disallowed to accept the following values: {1}",
                    &[
                        Kw::S(&the_attr),
                        Kw::S(&tr.t_list(&crate::create_message::no_translate_all(&values), false)),
                    ],
                )
            } else {
                let the_type = tr.t(
                    "{0} of {1}",
                    &[Kw::S(&tr.t("the {0}", &[Kw::S("type")])), Kw::S(&the_attr)],
                );
                tr.t("{0} is disallowed", &[Kw::S(&the_type)])
            }
        })
    };
    Some(attr_value_violation(ctx, html_attr, tr.finish(&message?)))
}
