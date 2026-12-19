//! `no-duplicate-h1` rule: report a second top heading in a tree.
//!
//! Ports `packages/@markuplint/rules/src/no-duplicate-h1/`, the duplicate-`<h1>` half of the
//! former `required-h1` rule. A top heading is accessibility heading level 1, or HTML computed
//! heading level 1 while the computed role is still `heading` ([`HeadingLevels::is_top_heading`]);
//! one that may or may not be is not counted, as the markup does not tell that it is a second one.
//! A fragment that the user asked to judge (`in-document-fragment`) is read as a document of its
//! own (`fragment_as_document`): with the offset of its usage site unknown, no `h1` of it could be
//! counted. TS reports the second top heading of a tree alone, so a third or later adds no further
//! violation. The former `expected-once` option is gone: disabling this rule is how
//! to opt out. Based on WCAG Technique H42, which is non-normative, so the default severity is
//! `warning`.

use std::collections::HashMap;

use markuplint_dom::arena::DomArena;
use markuplint_types::spec::types::MLMLSpec;

use crate::aria_check::resolve_aria_version;
use crate::create_message::Kw;
use crate::h1_check::collect_candidates;
use crate::heading_level::{HeadingLevels, LevelOptions};
use crate::rule::{Rule, RuleConfigSet};
use crate::tree_scope::{TreeRoot, Trees};
use crate::violation::{Severity, Violation};

#[cfg(test)]
mod tests;

pub struct NoDuplicateH1;

impl Rule for NoDuplicateH1 {
    fn id(&self) -> &'static str {
        "no-duplicate-h1"
    }

    fn default_severity(&self) -> Severity {
        Severity::Warning
    }

    fn verify(&self, arena: &DomArena, spec: &MLMLSpec, config: &RuleConfigSet) -> Vec<Violation> {
        let tr = config.translator();
        let version = resolve_aria_version(&serde_json::Value::Null, config.common_settings());
        let config = config.global();
        let trees = Trees::new(arena, spec);
        let Some((candidates, is_fragment)) = collect_candidates(arena, &trees, config) else {
            return vec![];
        };
        let levels = HeadingLevels::new(arena, spec, &trees);
        let options = LevelOptions {
            fragment_as_document: is_fragment,
        };
        // The top headings are counted by tree: each tree reports its own second one
        let mut count_of_tree: HashMap<TreeRoot, usize> = HashMap::new();
        let mut seconds = Vec::new();
        for (root, id) in candidates {
            if levels.is_top_heading(id, version, options) != Some(true) {
                continue;
            }
            let count = count_of_tree.entry(root).or_default();
            *count += 1;
            if *count == 2
                && let Some(el) = arena.get(id).and_then(markuplint_dom::node::DomNode::as_element)
            {
                seconds.push(el);
            }
        }
        seconds
            .into_iter()
            .map(|second| Violation {
                spec_conformance: None,
                rule_id: self.id().to_string(),
                name: None,
                severity: config.severity,
                message: tr.finish(&tr.t(
                    "{0} is {1:c}",
                    &[
                        Kw::S(&tr.t("a heading of level {0*}", &[Kw::S("1")])),
                        Kw::S("duplicated"),
                    ],
                )),
                line: second.base.line,
                col: second.base.col,
                raw: second.base.raw.clone(),
                reason: None,
                fix: None,
            })
            .collect()
    }
}
