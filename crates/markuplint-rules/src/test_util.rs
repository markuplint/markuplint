//! Shared helpers for tests that run the full pipeline on HTML input.

use markuplint_dom::arena::DomArena;
use markuplint_types::spec::load_spec;
use markuplint_types::spec::types::MLMLSpec;

use crate::lint::{LintConfig, lint};
use crate::violation::{Severity, Violation};

pub(crate) fn spec() -> MLMLSpec {
    load_spec(include_str!("../../../packages/@markuplint/html-spec/index.json")).unwrap()
}

/// Parses `html` as the HTML parser path does (a document when it looks like one,
/// a fragment otherwise).
pub(crate) fn html_arena(html: &str) -> DomArena {
    let as_doc = markuplint_html_parser::should_parse_as_document(html);
    let parser_arena = if as_doc {
        markuplint_html_parser::parse_document(html)
    } else {
        markuplint_html_parser::parse_fragment(html)
    };
    markuplint_dom::html_builder::build_from_html_arena(html, &parser_arena, !as_doc)
}

/// Parses `html` as the whole document, as the HTML parser does with `parserOptions.documentMode: 'document'`: a
/// document that is not a part of a page, whose ids the markup decides (TS `MLDocument#isFragment` is `false`).
pub(crate) fn document_arena(html: &str) -> DomArena {
    markuplint_dom::html_builder::build_document_from_html_arena(
        html,
        &markuplint_html_parser::parse_whole_document(html),
    )
}

/// Makes the `id` of the element whose `id` is `id` not known until it is rendered (`<h2 id={x}>`), as the TS engine
/// does for the attribute of a framework parser's AST: its value is code that is not a literal.
pub(crate) fn make_id_dynamic(arena: &mut DomArena, id: &str) {
    let target = arena
        .elements()
        .find(|(_, el)| markuplint_dom::helpers::get_attr_value_from_el(el, "id") == Some(id))
        .map(|(node_id, _)| node_id)
        .unwrap_or_else(|| panic!("no element has the id {id}"));
    for attr in &mut arena.element_mut(target).unwrap().attributes {
        if let markuplint_core::mlast::MLASTAttr::HTMLAttr(html_attr) = attr
            && markuplint_dom::helpers::attr_name(html_attr) == "id"
        {
            html_attr.is_dynamic_value = Some(true);
            html_attr.is_expression_value = Some(true);
        }
    }
}

/// Puts a spread attribute (`{...props}`) of the syntax tree on the element, at `index` of its attributes.
pub(crate) fn insert_spread_attr(arena: &mut DomArena, el: markuplint_dom::arena::NodeId, index: usize) {
    let spread = markuplint_core::mlast::MLASTAttr::Spread(markuplint_core::mlast::MLASTSpreadAttr {
        uuid: "spread".to_owned(),
        raw: "{...props}".to_owned(),
        offset: 0,
        line: 1,
        col: 1,
        node_name: "#spread".to_owned(),
    });
    arena.element_mut(el).unwrap().attributes.insert(index, spread);
}

/// The first element of the arena with the attribute `name` of this `value`.
pub(crate) fn element_with_attr(arena: &DomArena, name: &str, value: &str) -> markuplint_dom::arena::NodeId {
    arena
        .elements()
        .find(|(_, el)| markuplint_dom::helpers::get_attr_value_from_el(el, name) == Some(value))
        .map(|(id, _)| id)
        .unwrap_or_else(|| panic!("no element has {name}=\"{value}\""))
}

/// [`lint_brief`] for an arena that a test has changed after it was built.
pub(crate) fn lint_arena_brief(rule_id: &str, arena: &DomArena, config: serde_json::Value) -> Vec<Brief> {
    let config: LintConfig = serde_json::from_value(config).unwrap();
    lint(arena, &spec(), &config)
        .violations
        .into_iter()
        .map(|v| {
            assert_eq!(v.rule_id, rule_id, "{v:?}");
            (v.severity, v.line, v.col, v.message, v.raw)
        })
        .collect()
}

/// Lints `html` with `config` (a `LintConfig` as JSON: `rules`, `nodeRules`,
/// `pretenders`, ...).
pub(crate) fn lint_html(html: &str, config: serde_json::Value) -> Vec<Violation> {
    let config: LintConfig = serde_json::from_value(config).unwrap();
    lint(&html_arena(html), &spec(), &config).violations
}

/// What the TS specs read as `fixedCode`: `html` with the fixes of `config`'s violations
/// applied, repeated while some fix was skipped for overlapping another (the loop of
/// `MLCore#multiPassFix`, without its cycle and parse-failure guards — a spec that
/// needs those belongs on the TS side).
///
/// Edits are UTF-16 ranges, as `lint()` returns them, so a source with non-ASCII text
/// exercises the byte → UTF-16 conversion too.
pub(crate) fn fixed_code(html: &str, config: &serde_json::Value) -> String {
    const MAX_PASSES: usize = 10;
    let mut code = html.to_owned();
    for _ in 0..MAX_PASSES {
        let fixes: Vec<_> = lint_html(&code, config.clone())
            .into_iter()
            .filter_map(|v| v.fix)
            .collect();
        if fixes.is_empty() {
            break;
        }
        let (next, skipped) = apply_fixes(&code, &fixes);
        let unchanged = next == code;
        code = next;
        if skipped == 0 || unchanged {
            break;
        }
    }
    code
}

/// TS `applyFixes`: edits sorted by start (larger range first on a tie); an edit that starts
/// inside an applied one is skipped, and so are the later edits of its fix. The edits of that fix
/// that were applied before stay applied, as in TS, so a fix of several edits is not atomic.
/// Returns the new code and the number of skipped fixes.
fn apply_fixes(code: &str, fixes: &[crate::fix::Fix]) -> (String, usize) {
    let mut edits: Vec<(usize, &crate::fix::TextEdit)> = fixes
        .iter()
        .enumerate()
        .flat_map(|(i, fix)| fix.edits.iter().map(move |edit| (i, edit)))
        .collect();
    edits.sort_by(|(_, a), (_, b)| a.range[0].cmp(&b.range[0]).then(b.range[1].cmp(&a.range[1])));

    let units: Vec<u16> = code.encode_utf16().collect();
    let mut out: Vec<u16> = Vec::with_capacity(units.len());
    let mut skipped = std::collections::BTreeSet::new();
    let mut cursor = 0;
    let mut last_end = 0;
    let mut applied_any = false;
    for (i, edit) in edits {
        let [start, end] = edit.range;
        if (applied_any && start < last_end) || skipped.contains(&i) {
            skipped.insert(i);
            continue;
        }
        out.extend_from_slice(&units[cursor..start]);
        out.extend(edit.text.encode_utf16());
        cursor = end;
        last_end = end;
        applied_any = true;
    }
    out.extend_from_slice(&units[cursor..]);
    (String::from_utf16(&out).unwrap(), skipped.len())
}

/// The fields the TS specs assert: `(severity, line, col, message, raw)`.
pub(crate) type Brief = (Severity, u32, u32, String, String);

/// [`lint_html`] reduced to [`Brief`]s, asserting every violation comes from `rule_id`.
pub(crate) fn lint_brief(rule_id: &str, html: &str, config: serde_json::Value) -> Vec<Brief> {
    lint_html(html, config)
        .into_iter()
        .map(|v| {
            assert_eq!(v.rule_id, rule_id, "{v:?}");
            (v.severity, v.line, v.col, v.message, v.raw)
        })
        .collect()
}

/// The MLAST JSON of one element `<tag name="value" …>` as a TS parser sends it: `attrs` are
/// `(name, value, resolved)`, where `resolved` holds what the parser (or the TS engine after it)
/// worked out about the attribute — `potentialName`, `isDynamicValue`, `isDirective`,
/// `isDuplicatable`, `candidate` — and `document` the fields next to the nodes (`endTag`, …).
pub(crate) fn mlast_element(
    tag: &str,
    attrs: &[(&str, &str, serde_json::Value)],
    document: &serde_json::Value,
) -> String {
    mlast_element_of_type(tag, "html", attrs, document)
}

/// [`mlast_element`] with the `elementType` the parser gave the element (`html`, `web-component`,
/// `authored`).
pub(crate) fn mlast_element_of_type(
    tag: &str,
    element_type: &str,
    attrs: &[(&str, &str, serde_json::Value)],
    document: &serde_json::Value,
) -> String {
    let token = |raw: &str, offset: usize| serde_json::json!({ "uuid": format!("t{offset}-{raw}"), "raw": raw, "offset": offset, "line": 1, "col": offset + 1 });
    let mut offset = 1 + tag.len();
    let mut attributes = Vec::new();
    for (name, value, resolved) in attrs {
        let start = offset + 1;
        let mut attr = serde_json::json!({
            "uuid": format!("a{start}"),
            "raw": format!("{name}=\"{value}\""),
            "offset": start,
            "line": 1,
            "col": start + 1,
            "type": "attr",
            "nodeName": name,
            "spacesBeforeName": token(" ", offset),
            "name": token(name, start),
            "spacesBeforeEqual": token("", start + name.len()),
            "equal": token("=", start + name.len()),
            "spacesAfterEqual": token("", start + name.len() + 1),
            "startQuote": token("\"", start + name.len() + 1),
            "value": token(value, start + name.len() + 2),
            "endQuote": token("\"", start + name.len() + 2 + value.len()),
            "isDuplicatable": false,
        });
        attr.as_object_mut()
            .unwrap()
            .extend(resolved.as_object().unwrap().clone());
        attributes.push(attr);
        offset = start + name.len() + 3 + value.len();
    }
    let raw = format!(
        "<{tag}{}>",
        attrs
            .iter()
            .map(|(n, v, _)| format!(" {n}=\"{v}\""))
            .collect::<String>()
    );
    let mut mlast = serde_json::json!({
        "raw": raw,
        "isFragment": true,
        "nodeList": [{
            "uuid": "el", "raw": raw, "offset": 0, "line": 1, "col": 1, "depth": 0,
            "nodeName": tag, "parentNodeUuid": null, "type": "starttag", "elementType": element_type,
            "namespace": "http://www.w3.org/1999/xhtml", "attributes": attributes, "childNodes": [],
            "pairNodeUuid": null, "tagOpenChar": "<", "tagCloseChar": ">", "blockBehavior": null,
            "isGhost": false, "isFragment": false
        }]
    });
    mlast
        .as_object_mut()
        .unwrap()
        .extend(document.as_object().unwrap().clone());
    mlast.to_string()
}

/// [`lint_brief`] for an MLAST document ([`mlast_element`]), the path a framework parser's
/// output takes.
pub(crate) fn lint_mlast_brief(rule_id: &str, mlast_json: &str, config: serde_json::Value) -> Vec<Brief> {
    let arena = markuplint_dom::builder::build_from_json(mlast_json).unwrap();
    let config: LintConfig = serde_json::from_value(config).unwrap();
    lint(&arena, &spec(), &config)
        .violations
        .into_iter()
        .map(|v| {
            assert_eq!(v.rule_id, rule_id, "{v:?}");
            (v.severity, v.line, v.col, v.message, v.raw)
        })
        .collect()
}

/// [`lint_brief`] for markup that a parser other than the HTML one produced: the DOM is built
/// from `html` as the HTML path does, and carries the `settings` the MLAST path would take from
/// that parser. The tests that read them (`endTag` and the like) need only that, not the parser.
pub(crate) fn lint_brief_with_settings(
    rule_id: &str,
    html: &str,
    config: serde_json::Value,
    settings: markuplint_core::mlast::DocumentSettings,
) -> Vec<Brief> {
    let config: LintConfig = serde_json::from_value(config).unwrap();
    let mut arena = html_arena(html);
    arena.set_settings(settings);
    lint(&arena, &spec(), &config)
        .violations
        .into_iter()
        .map(|v| {
            assert_eq!(v.rule_id, rule_id, "{v:?}");
            (v.severity, v.line, v.col, v.message, v.raw)
        })
        .collect()
}

pub(crate) fn brief(severity: Severity, line: u32, col: u32, message: &str, raw: &str) -> Brief {
    (severity, line, col, message.to_owned(), raw.to_owned())
}

/// A node of the syntax tree that the Vue parser makes, as MLAST JSON ([`mlast_vue`]): an element with the
/// `blockBehavior` of its `v-if` (`"if"`, `"if:else"`, `"each"`), whether the parser says Vue renders it away
/// (`renderedAway`), the slot a `v-slot` template passes to (`slotTarget`: `Some(Some("default"))`, `Some(None)`
/// for a dynamic name), and its children.
pub(crate) fn vue_element(
    name: &str,
    behavior: Option<&str>,
    rendered_away: Option<bool>,
    slot_target: Option<Option<&str>>,
    children: Vec<serde_json::Value>,
) -> serde_json::Value {
    use std::sync::atomic::{AtomicUsize, Ordering};
    static NEXT: AtomicUsize = AtomicUsize::new(1);
    let uuid = NEXT.fetch_add(1, Ordering::Relaxed).to_string();
    let mut element = serde_json::json!({
        "uuid": uuid, "raw": format!("<{name}>"), "offset": 0, "line": 1, "col": 1, "depth": 1,
        "nodeName": name, "parentNodeUuid": null, "type": "starttag", "elementType": "html",
        "namespace": "http://www.w3.org/1999/xhtml", "attributes": [], "childNodes": children,
        "pairNodeUuid": null, "tagOpenChar": "<", "tagCloseChar": ">", "isGhost": false, "isFragment": false,
        "blockBehavior": behavior.map(|ty| serde_json::json!({ "type": ty, "expression": "a" })),
    });
    let fields = element.as_object_mut().unwrap();
    if let Some(away) = rendered_away {
        fields.insert("renderedAway".to_owned(), serde_json::json!(away));
    }
    if let Some(target) = slot_target {
        fields.insert("slotTarget".to_owned(), serde_json::json!(target));
    }
    element
}

/// [`vue_element`] holding a text.
pub(crate) fn vue_leaf(name: &str, behavior: Option<&str>, text: &str) -> serde_json::Value {
    use std::sync::atomic::{AtomicUsize, Ordering};
    static NEXT: AtomicUsize = AtomicUsize::new(1_000_000);
    let uuid = NEXT.fetch_add(1, Ordering::Relaxed).to_string();
    let text = serde_json::json!({
        "uuid": uuid, "raw": text, "offset": 0, "line": 1, "col": 1, "depth": 2,
        "nodeName": "#text", "parentNodeUuid": null, "type": "text"
    });
    vue_element(name, behavior, None, None, vec![text])
}

/// The MLAST document of a fragment that the Vue parser would make of `nodes`: its elements are closed by
/// an end tag, and a `template` holds its children in place.
pub(crate) fn mlast_vue(nodes: Vec<serde_json::Value>) -> String {
    serde_json::json!({
        "raw": "<vue>", "isFragment": true, "nodeList": nodes, "endTag": "xml", "templateContent": "in-place"
    })
    .to_string()
}

/// The MLAST JSON of `<tag type="script_type">` with `child_nodes`, as a parser that renders raw text itself sends it
/// (`renderedRawText`: `Some(Some(text))` is the text, `Some(None)` is `null`, a content whose text is not known, and
/// `None` is a parser that does not say). `element_type` is the type the parser gave the element (`html`, `authored`).
pub(crate) fn mlast_script(
    tag: &str,
    element_type: &str,
    script_type: &str,
    rendered_raw_text: Option<Option<&str>>,
    child_nodes: Vec<serde_json::Value>,
) -> String {
    let json = mlast_element_of_type(
        tag,
        element_type,
        &[("type", script_type, serde_json::json!({}))],
        &serde_json::json!({}),
    );
    let mut mlast: serde_json::Value = serde_json::from_str(&json).unwrap();
    let node = mlast["nodeList"][0].as_object_mut().unwrap();
    if let Some(text) = rendered_raw_text {
        node.insert("renderedRawText".to_owned(), serde_json::json!(text));
    }
    node.insert("childNodes".to_owned(), serde_json::Value::Array(child_nodes));
    mlast.to_string()
}

/// A text node of an MLAST document, for [`mlast_script`].
pub(crate) fn mlast_text(text: &str) -> serde_json::Value {
    serde_json::json!({
        "uuid": format!("text-{text}"), "raw": text, "offset": 0, "line": 1, "col": 1, "depth": 1,
        "nodeName": "#text", "parentNodeUuid": null, "type": "text"
    })
}

/// A block of a preprocessor that is no text (a Vue mustache), for [`mlast_script`].
pub(crate) fn mlast_expression_block() -> serde_json::Value {
    serde_json::json!({
        "uuid": "block", "raw": "{{ map }}", "offset": 0, "line": 1, "col": 1, "depth": 1,
        "nodeName": "#ps:vue-expression-container", "parentNodeUuid": null, "type": "psblock",
        "isFragment": false, "childNodes": [], "blockBehavior": null, "isBogus": false
    })
}

/// Puts a spread attribute (`{...props}`) at the end of the attributes of the `nth` (0-based) element of the arena named
/// `tag`, as one that a framework's syntax tree has after what is written.
pub(crate) fn push_spread_attr(arena: &mut DomArena, tag: &str, nth: usize) {
    let el = arena
        .elements()
        .filter(|(_, el)| el.base.node_name == tag)
        .nth(nth)
        .map(|(id, _)| id)
        .unwrap_or_else(|| panic!("no {nth}th element named {tag}"));
    let index = arena.element_mut(el).unwrap().attributes.len();
    insert_spread_attr(arena, el, index);
}

/// The configuration that turns one rule on and checks against an edition of WAI-ARIA.
pub(crate) fn aria_version_config(rule_id: &str, version: &str) -> LintConfig {
    serde_json::from_value(serde_json::json!({
        "rules": { rule_id: true },
        "ruleCommonSettings": { "ariaVersion": version }
    }))
    .unwrap()
}
