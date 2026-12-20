//! The inline JSON body of a `<script>` of a given `type`, as `valid-importmap` and
//! `valid-speculation-rules` read it.

use markuplint_core::mlast::RenderedRawText;
use markuplint_dom::arena::{DomArena, NodeId};
use markuplint_dom::helpers::{get_attr_value_from_el, get_html_attr_from_el};
use markuplint_dom::node::{DomNode, ElementData};

use crate::aria_check::element_local_name;
use crate::js::{self, JsonObject, JsonValue};

/// What the body of a matching `<script>` holds.
pub enum ScriptJson {
    /// Nothing but the white space of JSON.
    Empty,
    /// Not JSON.
    Invalid,
    /// JSON, but not an object.
    NotObject,
    Object(JsonObject),
}

/// The body of `el` when it is a `<script>` whose `type` is `script_type` (ASCII
/// lower-case), `None` when the element is not one or its body cannot be read.
///
/// Mirrors the TS rules: the type is `getAttrValue('type')?.toLowerCase()`; a pretender is skipped
/// when it does not say that the component passes on the attributes written at the usage site
/// ([`is_pretender_attrs_unknown`](crate::helpers::is_pretender_attrs_unknown)), and so is a `type` that the markup does
/// not tell ([`is_attr_unknown`](crate::helpers::is_attr_unknown)); the body is [`raw_text_content`]; and it is read as
/// `JSON.parse` reads it, whose white space is tab, line feed, carriage return and space: a body of nothing else is
/// empty, and a form feed or U+00A0 makes it no JSON.
///
/// @see <https://tc39.es/ecma262/#sec-json.parse>
/// @see <https://www.rfc-editor.org/rfc/rfc8259#section-2>
pub fn script_json(arena: &DomArena, node_id: NodeId, el: &ElementData, script_type: &str) -> Option<ScriptJson> {
    if element_local_name(el) != "script" {
        return None;
    }
    if get_attr_value_from_el(el, "type")?.to_lowercase() != script_type {
        return None;
    }
    if crate::helpers::is_pretender_attrs_unknown(el) {
        return None;
    }
    if get_html_attr_from_el(el, "type").is_some_and(|attr| crate::helpers::is_attr_unknown(el, attr)) {
        return None;
    }
    let body = raw_text_content(arena, node_id, el)?;
    if body.bytes().all(|b| matches!(b, b'\t' | b'\n' | b'\r' | b' ')) {
        return Some(ScriptJson::Empty);
    }
    Some(match js::json_parse(&body) {
        None => ScriptJson::Invalid,
        Some(JsonValue::Object(object)) => ScriptJson::Object(object),
        Some(_) => ScriptJson::NotObject,
    })
}

/// TS `getRawTextContent` (`packages/@markuplint/rules/src/helpers.ts`): the text of a raw-text element (`script`,
/// `style`) as it is rendered, or `None` when the markup does not tell it.
///
/// The parser drops the content of a raw-text element: it is the source between the tags, or the text that the
/// language renders when it writes it otherwise (`rendered_raw_text`: JSX renders its children, and gives
/// [`RenderedRawText::Unknown`] for code whose value is not known). What a pretender declares that the component
/// renders around the children it is given (`slot_content`) has no text that is known. An element without a close tag
/// has no content in the source.
///
/// A component that a pretender makes a raw-text element is not one to the parser: its children are the nodes of the
/// language, not the source between the tags. Its text is theirs when every child is text; an element or an
/// expression (a Vue mustache) is code whose text is not known.
#[must_use]
pub fn raw_text_content(arena: &DomArena, node_id: NodeId, el: &ElementData) -> Option<String> {
    let pretended = el.pretended();
    if pretended.is_some_and(|pretended| pretended.slot_content.is_some()) {
        return None;
    }
    match &el.rendered_raw_text {
        Some(RenderedRawText::Text(text)) => return Some(text.clone()),
        Some(RenderedRawText::Unknown) => return None,
        None => {}
    }
    if pretended.is_some() {
        let children = arena.child_nodes(node_id);
        return children
            .iter()
            .all(|&child| matches!(arena.get(child), Some(DomNode::Text(_))))
            .then(|| {
                children
                    .iter()
                    .map(|&child| crate::decode::text_data(arena, child))
                    .collect::<String>()
            });
    }
    arena.element_inner_source(node_id).map(str::to_owned)
}
