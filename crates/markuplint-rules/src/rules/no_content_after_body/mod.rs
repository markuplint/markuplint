//! `no-content-after-body` rule: no element or non-whitespace text after the end of `body`.
//!
//! Ports `packages/@markuplint/rules/src/no-content-after-body/`. HTML LS "after body"
//! insertion mode:
//!
//! > An end-of-file token: Stop parsing.
//! >
//! > Anything else: Parse error. Switch the insertion mode to "in body" and
//! > reprocess the token.
//!
//! ASCII white space has its own case one step above (processed with the rules of the "in body"
//! insertion mode, without the parse error), so only a start tag or text with another character
//! reaching this insertion mode is the parse error. As the reprocessing switches back to "in body",
//! the offending content ends up inside `<body>` in the tree although it follows the end tag in the
//! source.
//!
//! The outermost node that starts after the end tag is reported: a child of `<body>`, or of an
//! element that was still open there, which the reprocessed content is inserted into
//! (`<body><div></body><p>` puts the `p` in the `div`), as a node goes into the current node:
//!
//! > Let targetParent be overrideTarget if it is not null; otherwise the current node.
//!
//! The end tag that closes `body` is its own `</body>`, or `</html>` when that comes first: in the
//! in body insertion mode `</html>` switches to "after body" and reprocesses the token, which then
//! switches to "after after body", whose "Anything else" is the same parse error. `body` has no end
//! tag of its own then, and the boundary is the end tag of `html`, which the message names.
//!
//! <https://html.spec.whatwg.org/multipage/parsing.html#parsing-main-afterbody>
//! <https://html.spec.whatwg.org/multipage/parsing.html#parsing-main-inbody>
//! <https://html.spec.whatwg.org/multipage/parsing.html#the-after-after-body-insertion-mode>
//! <https://html.spec.whatwg.org/multipage/parsing.html#appropriate-place-for-inserting-a-node>

use markuplint_core::i18n::Primitive as Kw;
use markuplint_core::mlast::NamespaceURI;
use markuplint_dom::arena::{DomArena, NodeId};
use markuplint_dom::node::{DomNode, ElementData};
use markuplint_types::spec::types::MLMLSpec;

use crate::rule::{Rule, RuleConfigSet};
use crate::violation::Violation;

#[cfg(test)]
mod tests;

pub struct NoContentAfterBody;

impl Rule for NoContentAfterBody {
    fn id(&self) -> &'static str {
        "no-content-after-body"
    }

    fn verify(&self, arena: &DomArena, _spec: &MLMLSpec, config: &RuleConfigSet) -> Vec<Violation> {
        // TS `document.querySelector('body')`: the first `<body>` in document order.
        let Some((body_id, body)) = arena
            .elements()
            .find(|(_, el)| el.base.node_name.eq_ignore_ascii_case("body"))
        else {
            return vec![];
        };
        let Some(closed_by) = closing_element(arena, body) else {
            return vec![];
        };
        let Some(close_tag) = &closed_by.close_tag else {
            return vec![];
        };
        let boundary = close_tag.offset + close_tag.raw.len();
        let tr = config.translator();
        let message = tr.finish(&tr.t(
            "Content after the end tag of the \"{0*}\" element is not allowed",
            &[Kw::S(&closed_by.base.node_name.to_ascii_lowercase())],
        ));

        let mut violations = Vec::new();
        visit(arena, body_id, boundary, &mut |child_id, base| {
            let rule_config = config.get(child_id);
            if rule_config.disabled {
                return;
            }
            violations.push(Violation {
                spec_conformance: None,
                rule_id: self.id().to_string(),
                name: None,
                severity: rule_config.severity,
                message: message.clone(),
                line: base.line,
                col: base.col,
                raw: base.raw.clone(),
                reason: rule_config.reason.clone(),
                fix: None,
            });
        });
        violations
    }
}

/// The outermost nodes under `parent` that start at or after `boundary`: an element, or a text with a
/// character other than ASCII white space in its data (`&#32;` is a white space character token).
/// An element that starts before it is descended into, as the reprocessed content goes into the
/// element that is still open.
fn visit(
    arena: &DomArena,
    parent: NodeId,
    boundary: usize,
    report: &mut dyn FnMut(NodeId, &markuplint_dom::node::NodeBase),
) {
    for &child_id in arena.children_of(parent).unwrap_or_default() {
        let Some(node) = arena.get(child_id) else {
            continue;
        };
        match node {
            DomNode::Element(el) if el.base.offset < boundary => visit(arena, child_id, boundary, report),
            DomNode::Element(el) => report(child_id, &el.base),
            DomNode::Text(text)
                if text.base.offset >= boundary && !crate::decode::text_has_no_text(arena, child_id) =>
            {
                report(child_id, &text.base);
            }
            _ => {}
        }
    }
}

/// The element whose end tag closed `body`: `body` itself, or the `html` element that is its parent
/// when `body` has no end tag of its own; `None` when neither has one.
fn closing_element<'a>(arena: &'a DomArena, body: &'a ElementData) -> Option<&'a ElementData> {
    if body.close_tag.is_some() {
        return Some(body);
    }
    let parent = arena.get(body.base.parent?)?.as_element()?;
    (parent.base.node_name.eq_ignore_ascii_case("html")
        && matches!(parent.namespace, NamespaceURI::XHTML)
        && parent.close_tag.is_some())
    .then_some(parent)
}
