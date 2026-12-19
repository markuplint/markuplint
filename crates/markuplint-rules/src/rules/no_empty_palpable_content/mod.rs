//! `no-empty-palpable-content` rule: palpable content elements should not be empty.
//!
//! Palpability is decided as TS `isPalpableElement()` does: the `#palpable` entries of the
//! spec are evaluated as selectors (an entry may carry a condition, as in `audio[controls]`,
//! or a trailing space, as in `sup `), together with the exposable elements when
//! `extendsExposableElements` is on. `#SVGRenderable` is left out, as the TS rule passes
//! `extendsSvg: false`.

use markuplint_dom::arena::DomArena;
use markuplint_dom::node::DomNode;
use markuplint_selector::ast::SelectorList;
use markuplint_selector::matcher;
use markuplint_types::spec::lookup::{get_content_model_tags, is_nothing_content_model_name};
use markuplint_types::spec::types::MLMLSpec;

use crate::create_message::Kw;
use crate::diagnostic;
use crate::rule::{Rule, RuleConfigSet};
use crate::violation::Violation;

pub struct NoEmptyPalpableContent;

/// Elements allowed to be empty: `textarea` and `output` are filled by user interaction, and
/// the rest are palpable by themselves, so their content is not what makes them so.
///
/// What `model` renders is its model, its poster or a transparent black box, never its children,
/// and it does so without a model source as well.
///
/// <https://immersive-web.github.io/model-element/#model-poster-display>
/// > Otherwise, if its poster frame is not null, the element represents that poster frame. Otherwise,
/// > the element represents transparent black with no natural dimensions. The absence of a model
/// > source alone MUST NOT be treated as a load failure for these display rules.
///
/// The user agent draws the control of the capability elements and of `install` itself; what they
/// hold is rendered by a user agent that does not support them.
///
/// <https://wicg.github.io/PEPC/geolocation-element.html#geolocation-rendering>
/// > The geolocation element is a non-devolvable widget and is chiefly rendered like a button.
///
/// <https://w3c.github.io/mediacapture-extensions/#the-camera-html-element> (and the `microphone`
/// and `usermedia` elements of the same document)
/// > It's expected that the presentation is chiefly that of a button, with text and/or an icon to
/// > indicate this is managing camera access.
///
/// <https://wicg.github.io/install-element/#install-element>
/// > The child nodes of an <install> element are fallback content. While the native control is
/// > rendered, those nodes are not rendered, focusable, or exposed in the accessibility tree.
const ALLOWED_ELEMENTS: &[&str] = &[
    "textarea",
    "output",
    "audio",
    "canvas",
    "video",
    "img",
    "model",
    "geolocation",
    "camera",
    "microphone",
    "usermedia",
    "install",
];

/// Elements that are not palpable content but are exposed to the accessibility tree.
///
/// Copy of `exposableElementsThatAreNoBelongingAModel` in `@markuplint/ml-spec`
/// (`algorithm/html/is-palpable-elements.ts`), which is not spec data and so cannot be read
/// from the spec; the test `v6_no_empty_palpable_content_013` fails when the two diverge.
const EXPOSABLE_ELEMENTS: &[&str] = &[
    "body",
    "dd",
    "dt",
    "figcaption",
    "html",
    "legend",
    "li",
    "optgroup",
    "option",
    "rp",
    "rt",
    "summary",
    "tbody",
    "td",
    "tfoot",
    "th",
    "thead",
    "tr",
];

/// TS `Text.isWhitespace()`: the decoded characters of the text are ASCII white space only, and
/// there is at least one. U+00A0 and the other non-ASCII white space are characters of the text: a
/// text of ASCII white space only is inter-element whitespace.
///
/// <https://html.spec.whatwg.org/multipage/dom.html#inter-element-whitespace>
fn is_whitespace(arena: &DomArena, text: markuplint_dom::arena::NodeId) -> bool {
    let data = crate::decode::text_data(arena, text);
    !data.is_empty() && data.trim_ascii().is_empty()
}

impl Rule for NoEmptyPalpableContent {
    fn id(&self) -> &'static str {
        "no-empty-palpable-content"
    }

    /// Matches TS `createRule({ defaultSeverity: 'warning' })`.
    fn default_severity(&self) -> crate::violation::Severity {
        crate::violation::Severity::Warning
    }

    fn verify(&self, arena: &DomArena, spec: &MLMLSpec, config: &RuleConfigSet) -> Vec<Violation> {
        let tr = config.translator();
        let global = config.global();
        let ignore_if_aria_busy = global
            .options
            .get("ignoreIfAriaBusy")
            .and_then(serde_json::Value::as_bool)
            .unwrap_or(true);

        let extends_exposable = global
            .options
            .get("extendsExposableElements")
            .and_then(serde_json::Value::as_bool)
            .unwrap_or(true);

        // One entry at a time, so that an entry this parser rejects drops out alone (and is
        // reported) instead of silencing the rule; `v6_no_empty_palpable_content_014` keeps the
        // spec's entries parseable.
        let exposable: &[&str] = if extends_exposable { EXPOSABLE_ELEMENTS } else { &[] };
        let palpable = SelectorList {
            selectors: get_content_model_tags(spec, "#palpable")
                .unwrap_or_default()
                .iter()
                .map(String::as_str)
                .chain(exposable.iter().copied())
                .filter_map(|entry| diagnostic::parse_selector("spec content model #palpable", entry))
                .flat_map(|list| list.selectors.clone())
                .collect(),
        };

        let mut violations = Vec::new();

        for (node_id, el) in arena.elements() {
            let rule_config = config.get(node_id);
            if rule_config.disabled {
                continue;
            }
            if ALLOWED_ELEMENTS.contains(&el.base.node_name.as_str()) {
                continue;
            }

            if !matcher::matches(&palpable, arena, node_id, None, Some(spec), None) {
                continue;
            }

            if is_nothing_content_model_name(&el.base.node_name) {
                continue;
            }

            if ignore_if_aria_busy {
                // The value that code gives (`aria-busy={loading}`) is not the code, and a spread
                // attribute may set it: the element may be busy when it is rendered
                let aria_busy = markuplint_dom::helpers::get_attr_node_from_el(el, "aria-busy");
                if aria_busy.is_some_and(|attr| attr.is_dynamic_value == Some(true))
                    || crate::helpers::attribute_may_be_set_by_code(el, "aria-busy")
                {
                    continue;
                }
                // ASCII case-insensitive, with no white space around it (TS `isAriaTrue`)
                if aria_busy.is_some_and(|attr| markuplint_dom::helpers::attr_value(attr).eq_ignore_ascii_case("true"))
                {
                    continue;
                }
            }

            // Direct children only, as TS `childNodes` sees them (a fragment block such as a JSX
            // `{i.name}` is transparent); anything but whitespace text (a comment included) is content.
            let is_empty = arena
                .child_nodes(node_id)
                .iter()
                .all(|&child| matches!(arena.get(child), Some(DomNode::Text(_)) if is_whitespace(arena, child)));

            if is_empty {
                violations.push(Violation {
                    spec_conformance: None,
                    rule_id: self.id().to_string(),
                    name: None,
                    severity: rule_config.severity,
                    message: tr.finish(&tr.t(
                        "{0} should not {1}",
                        &[Kw::S(&tr.t("the {0}", &[Kw::S("element")])), Kw::S("empty")],
                    )),
                    line: el.base.line,
                    col: el.base.col,
                    raw: el.base.raw.clone(),
                    reason: rule_config.reason.clone(),
                    fix: None,
                });
            }
        }

        violations
    }
}

#[cfg(test)]
mod tests;
