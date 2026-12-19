//! `heading-levels-match-aria` rule: warn when an HTML `h1`–`h6` element's HTML computed heading level differs from
//! the accessibility-exposed heading level (`aria-level` of the heading role).
//!
//! Ports `packages/@markuplint/rules/src/heading-levels-match-aria/`. The Living Standard's heading-offset algorithm
//! and HTML-AAM's native mapping are separate: an offset can change the outline level while the exposed level stays
//! the tag rank until HTML-AAM maps native headings to the HTML computed level. An explicit `aria-level` can also
//! diverge on purpose. The rule surfaces the mismatch as a warning so authors can choose; it is not a MUST in HTML or
//! ARIA.
//!
//! A heading under an offset that the markup does not tell (a `headingoffset` or `headingreset` known only at run
//! time, set by a spread attribute or a component, or above a file that is a part of a page) may have more than one
//! HTML level ([`HeadingLevels::possible_levels`]); it is reported only when the accessibility level is none of them.
//! An offset only adds, so an accessibility level below the rank is still reported.
//!
//! Known limitation: after that HTML-AAM mapping change, offset-only divergence without an explicit `aria-level` will
//! stop matching this rule.
//!
//! @see <https://html.spec.whatwg.org/multipage/sections.html#get-an-element%27s-computed-heading-level>
//! @see <https://w3c.github.io/html-aam/#el-h1-h6>
//! @see <https://w3c.github.io/aria/#heading>

use markuplint_dom::arena::DomArena;
use markuplint_types::spec::types::MLMLSpec;

use crate::aria_check::resolve_aria_version;
use crate::heading_level::{HeadingLevels, LevelOptions, accessibility_heading_level, heading_rank};
use crate::rule::{Rule, RuleConfigSet};
use crate::tree_scope::Trees;
use crate::violation::{Severity, Violation};

#[cfg(test)]
mod tests;

pub struct HeadingLevelsMatchAria;

impl Rule for HeadingLevelsMatchAria {
    fn id(&self) -> &'static str {
        "heading-levels-match-aria"
    }

    fn default_severity(&self) -> Severity {
        Severity::Warning
    }

    fn verify(&self, arena: &DomArena, spec: &MLMLSpec, config: &RuleConfigSet) -> Vec<Violation> {
        let tr = config.translator();
        let version = resolve_aria_version(&serde_json::Value::Null, config.common_settings());
        let trees = Trees::new(arena, spec);
        let levels = HeadingLevels::new(arena, spec, &trees);
        let mut violations = Vec::new();
        // TS `document.deepQuerySelectorAll('h1, h2, h3, h4, h5, h6')`: the headings of every tree
        for (node_id, el) in arena.elements() {
            if el.is_ghost || heading_rank(el).is_none() {
                continue;
            }
            let rule_config = config.get(node_id);
            if rule_config.disabled {
                continue;
            }
            let Some(html_levels) = levels.possible_levels(node_id, LevelOptions::default()) else {
                continue;
            };
            let Some(a11y_level) = accessibility_heading_level(spec, arena, node_id, version) else {
                continue;
            };
            if !html_levels.contains(&a11y_level) {
                violations.push(Violation {
                    spec_conformance: None,
                    rule_id: self.id().to_string(),
                    name: None,
                    severity: rule_config.severity,
                    message: tr.finish(&tr.t(
                        "The HTML heading level and the accessibility heading level do not match",
                        &[],
                    )),
                    line: el.base.line,
                    col: el.base.col,
                    raw: el.base.raw.clone(),
                    reason: None,
                    fix: None,
                });
            }
        }
        violations
    }
}
