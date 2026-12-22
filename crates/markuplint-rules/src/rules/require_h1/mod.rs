//! `require-h1` rule: report a document that has no top heading.
//!
//! Ports `packages/@markuplint/rules/src/require-h1/`, the missing-`<h1>` half of the former
//! `required-h1` rule. A document is satisfied by a top heading: accessibility heading level 1, or
//! HTML computed heading level 1 while the computed role is still `heading`
//! ([`HeadingLevels::is_top_heading`]). A heading that may be a top heading is taken for one: the
//! markup does not tell that there is none. TS reports at 1:1 with `raw` set to the first character of the first
//! node's raw text (`nodeList[0].raw.slice(0, 1)`), so a document that begins with a newline
//! reports `"\n"`, not `<`. Based on WCAG Technique H42, which is non-normative, so the default
//! severity is `warning`.

use markuplint_core::i18n::Primitive as Kw;
use markuplint_dom::arena::DomArena;
use markuplint_dom::node::DomNode;
use markuplint_types::spec::types::MLMLSpec;

use crate::aria_check::resolve_aria_version;
use crate::h1_check::collect_candidates;
use crate::heading_level::{HeadingLevels, LevelOptions};
use crate::rule::{Rule, RuleConfigSet};
use crate::tree_scope::{TreeRoot, Trees};
use crate::violation::{Severity, Violation};

#[cfg(test)]
mod tests;

pub struct RequireH1;

impl Rule for RequireH1 {
    fn id(&self) -> &'static str {
        "require-h1"
    }

    fn default_severity(&self) -> Severity {
        Severity::Warning
    }

    fn verify(&self, arena: &DomArena, spec: &MLMLSpec, config: &RuleConfigSet) -> Vec<Violation> {
        let tr = config.translator();
        let version = resolve_aria_version(&serde_json::Value::Null, config.common_settings());
        let config = config.global();
        let trees = Trees::new(arena, spec);
        let Some((candidates, _)) = collect_candidates(arena, &trees, config) else {
            return vec![];
        };
        let levels = HeadingLevels::new(arena, spec, &trees);
        // The top heading of the document is required: what is in the content of a `template` element or in a
        // declarative shadow root is a tree of its own, and where it is inserted is not known
        if candidates.iter().any(|&(root, id)| {
            root == TreeRoot::Document && levels.is_top_heading(id, version, LevelOptions::default()) != Some(false)
        }) {
            return vec![];
        }
        let raw = first_raw_char(arena);
        let message = tr.finish(&tr.t("Require {0}", &[Kw::S(&tr.t("a heading of level {0*}", &[Kw::S("1")]))]));
        vec![Violation {
            spec_conformance: None,
            rule_id: self.id().to_string(),
            name: None,
            severity: config.severity,
            message,
            line: 1,
            col: 1,
            raw,
            reason: None,
            fix: None,
        }]
    }
}

/// TS `nodeList[0].raw.slice(0, 1)`: the first character of the first node. The HTML parser of TS
/// covers the source from offset 0, but the WHATWG tree builder of Rust drops white space before
/// `<html>`: when only white space is before the first node, it is the first character of the
/// source. A parser of another language (JSX) has code before its first node, which is not a node.
///
/// Known limitation: a JSX file whose markup begins after white space alone reports that white
/// space, where TS reports `<`.
fn first_raw_char(arena: &DomArena) -> String {
    let Some(DomNode::Document(doc)) = arena.document() else {
        return String::new();
    };
    let first = doc
        .children
        .first()
        .and_then(|&id| arena.get(id))
        .and_then(DomNode::base);
    match first {
        Some(base)
            if base.offset == 0
                || !doc
                    .raw
                    .get(..base.offset)
                    .is_some_and(|before| before.chars().all(crate::js::is_js_whitespace)) =>
        {
            base.raw.chars().next().map_or_default(String::from)
        }
        _ => doc.raw.chars().next().map_or_default(String::from),
    }
}
