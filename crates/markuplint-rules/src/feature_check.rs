//! The spec-flag walk shared by `no-experimental-features` and `no-nonstandard-features`, two of
//! the three rules `no-unsupported-features` was split into.
//!
//! Both TS rules walk every element whose element type is `html`, of the HTML, SVG and `MathML`
//! namespaces (custom and authored elements reach them only through pretenders; TS
//! `isFlagCheckedElement`), and report the element when its
//! spec carries the flag and every non-directive attribute whose merged attribute spec (TS
//! `getAttrSpecs`), looked up by the name the DOM gives the attribute (TS `findAttrSpec`),
//! carries it.
//!
//! `ignoreFeatures` holds element names, `element[attribute]` keys and `element[prefix-*]` keys of a
//! family of names (TS `createIgnoreFeaturesLookup`). The element part is compared as the document
//! compares tag names (`tagNameCaseSensitive`), and the attribute part by the attribute that is
//! checked (`MLAttr#isNamedBy`). The option of an element replaces that of the rule for it.

use markuplint_core::i18n::Primitive as Kw;
use markuplint_core::mlast::{ElementType, MLASTAttr, MLASTHTMLAttr, NamespaceURI};
use markuplint_dom::arena::DomArena;
use markuplint_dom::helpers::{attr_name, attr_value, is_named_by};
use markuplint_dom::node::ElementData;
use markuplint_types::spec::types::{Attribute, ElementSpec, MLMLSpec};
use serde_json::Value;

use crate::attr_name_key::{attr_specs_of, find_attr_spec, matches_name_pattern};
use crate::rule::RuleConfigSet;
use crate::violation::Violation;

/// The spec flag a rule reports, with the word its message uses.
#[derive(Clone, Copy)]
pub(crate) enum Flag {
    Experimental,
    NonStandard,
}

impl Flag {
    fn word(self) -> &'static str {
        match self {
            Self::Experimental => "experimental",
            Self::NonStandard => "non-standard",
        }
    }

    fn of_element(self, spec: &ElementSpec) -> bool {
        match self {
            Self::Experimental => spec.experimental == Some(true),
            Self::NonStandard => spec.non_standard == Some(true),
        }
    }
}

/// The parts of the keys of `ignoreFeatures` (TS `parseIgnoreFeatures`): the element keys, and the
/// element part and the attribute part of the attribute keys. Shared by the three rules that take
/// the option (`no-unsupported-browser-features` too).
pub(crate) struct IgnoreFeatures<'a> {
    elements: Vec<&'a str>,
    attrs: Vec<(&'a str, &'a str)>,
}

impl<'a> IgnoreFeatures<'a> {
    /// A key that names no feature ([`is_ignore_feature_key`]) is an error of the file, as TS
    /// throws on it: it is reported ([`crate::diagnostic::report_option_error`]) and left out.
    pub(crate) fn parse(option: &'a Value) -> Self {
        let mut elements = Vec::new();
        let mut attrs = Vec::new();
        for feature in option.as_array().into_iter().flatten().filter_map(Value::as_str) {
            if !is_ignore_feature_key(feature) {
                crate::diagnostic::report_option_error(
                    "ignoreFeatures",
                    feature,
                    &format!(
                        "\"{feature}\" of \"ignoreFeatures\" is not a feature: write the name of an element (\"dialog\"), \
                         an attribute of an element (\"input[list]\") or a family of attribute names of an element \
                         (\"p[msg-*]\"). It is not a selector"
                    ),
                );
                continue;
            }
            match feature.find('[') {
                Some(open) if feature.ends_with(']') => {
                    attrs.push((&feature[..open], &feature[open + 1..feature.len() - 1]));
                }
                _ => elements.push(feature),
            }
        }
        Self { elements, attrs }
    }

    /// Whether a key names the element `el_name` (TS `isElementIgnored`). An element key does not
    /// ignore the attributes of the element.
    pub(crate) fn element_ignored(&self, el_name: &str, tag_name_case_sensitive: bool) -> bool {
        self.elements
            .iter()
            .any(|part| element_part_matches(part, el_name, tag_name_case_sensitive))
    }

    /// Whether a key names `attr` of `el` (TS `isAttrIgnored`): the attribute part is compared by the
    /// attribute (`MLAttr#isNamedBy`), and a family of names (`p[msg-*]`) by its members.
    pub(crate) fn attr_ignored(
        &self,
        el: &ElementData,
        attr: &MLASTHTMLAttr,
        el_name: &str,
        tag_name_case_sensitive: bool,
    ) -> bool {
        self.attrs.iter().any(|(element, name)| {
            element_part_matches(element, el_name, tag_name_case_sensitive)
                && match name.strip_suffix('*').filter(|prefix| prefix.ends_with('-')) {
                    Some(prefix) => matches_name_pattern(el, attr, prefix),
                    None => is_named_by(el, attr, name),
                }
        })
    }
}

/// TS `IGNORE_FEATURE_PATTERN`: the local name of an element (`dialog`), an attribute of an element
/// (`input[list]`, `svg[xml:lang]`), or a family of attribute names of an element (`p[msg-*]`). A key
/// names a feature, not a node, so one that looks like a selector (`input[type=text]`, `.foo`,
/// `a b`) names no feature.
///
/// ```text
/// ^[A-Za-z][A-Za-z0-9-]*(?:\[(?:[a-z][a-z0-9-]*-\*|(?![^\]]*-\*\])[^\s"'>/=[\]]+)\])?$
/// ```
///
/// @see <https://github.com/markuplint/markuplint/issues/4706>
fn is_ignore_feature_key(key: &str) -> bool {
    let (element, attr) = match key.find('[') {
        Some(open) => (&key[..open], Some(&key[open + 1..])),
        None => (key, None),
    };
    let mut chars = element.chars();
    if !chars.next().is_some_and(|c| c.is_ascii_alphabetic()) || !chars.all(|c| c.is_ascii_alphanumeric() || c == '-') {
        return false;
    }
    let Some(attr) = attr else {
        return true;
    };
    let Some(inner) = attr.strip_suffix(']') else {
        return false;
    };
    if let Some(prefix) = inner.strip_suffix("-*") {
        // A family: a lowercase prefix that ends with `-`
        let mut chars = prefix.chars();
        return chars.next().is_some_and(|c| c.is_ascii_lowercase())
            && chars.all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-');
    }
    // A name: no white space of JavaScript's `\s`, quote, `>`, `/`, `=` or bracket
    !inner.is_empty()
        && !inner
            .chars()
            .any(|c| matches!(c, '"' | '\'' | '>' | '/' | '=' | '[' | ']') || crate::js::is_js_whitespace(c))
}

/// The element part of a key names `el_name`, compared as the document compares tag names.
fn element_part_matches(part: &str, el_name: &str, tag_name_case_sensitive: bool) -> bool {
    if tag_name_case_sensitive {
        part == el_name
    } else {
        part.eq_ignore_ascii_case(el_name)
    }
}

pub(crate) fn check_features(
    rule_id: &str,
    flag: Flag,
    arena: &DomArena,
    spec: &MLMLSpec,
    config: &RuleConfigSet,
) -> Vec<Violation> {
    let tag_name_case_sensitive = arena.settings().tag_name_case_sensitive;
    let tr = config.translator();
    // TS `t('{0} is {1:c}', t('the "{0*}" {1}', name, kind), flag)`
    let message = |name: &str, kind: &str| {
        tr.finish(&tr.t(
            "{0} is {1:c}",
            &[
                Kw::S(&tr.t("the \"{0*}\" {1}", &[Kw::S(name), Kw::S(kind)])),
                Kw::S(flag.word()),
            ],
        ))
    };
    // TS `createIgnoreFeaturesLookup` reads the keys of the rule before the walk: one that names no
    // feature fails the file even where no element is checked
    let _ = IgnoreFeatures::parse(config.global().options.get("ignoreFeatures").unwrap_or(&Value::Null));
    let violation =
        |rule_config: &crate::rule::RuleConfig, message: String, line: u32, col: u32, raw: String| Violation {
            spec_conformance: None,
            rule_id: rule_id.to_string(),
            name: None,
            severity: rule_config.severity,
            message,
            line,
            col,
            raw,
            reason: rule_config.reason.clone(),
            fix: None,
        };
    let mut violations = Vec::new();
    for (node_id, el) in arena.elements() {
        let rule_config = config.get(node_id);
        if rule_config.disabled || el.is_ghost {
            continue;
        }
        // TS `isFlagCheckedElement`: the spec describes the elements of HTML, SVG and `MathML`, and the
        // lookup below resolves each by its namespace, so the namespace is not a condition.
        if el.element_type != ElementType::Html && el.pretended().is_none() {
            continue;
        }
        let (el_name, spec_name) = names_of(el, tag_name_case_sensitive);
        let empty = Value::Null;
        let ignore = IgnoreFeatures::parse(rule_config.options.get("ignoreFeatures").unwrap_or(&empty));
        let el_spec = spec.specs.iter().find(|s| s.name == spec_name);

        let element_ignored = ignore.element_ignored(&el_name, tag_name_case_sensitive);
        if !element_ignored
            && let Some(el_spec) = el_spec
            && flag.of_element(el_spec)
        {
            violations.push(violation(
                rule_config,
                message(&el_name, "element"),
                el.base.line,
                el.base.col,
                el.base.raw.clone(),
            ));
        }

        let Some(attr_specs) = attr_specs_of(spec, el) else {
            continue;
        };
        for attr in &el.attributes {
            let MLASTAttr::HTMLAttr(html_attr) = attr else {
                continue;
            };
            // A prop that the component may take for itself is not an attribute that the markup
            // tells (TS `MLAttr#mayBeConsumed`)
            if crate::helpers::attr_may_be_consumed(el, html_attr) {
                continue;
            }
            if html_attr.is_directive == Some(true) {
                continue;
            }
            if ignore.attr_ignored(el, html_attr, &el_name, tag_name_case_sensitive) {
                continue;
            }
            let Some(attr_spec) = find_attr_spec(&attr_specs, el, html_attr) else {
                continue;
            };
            let flagged = match flag {
                Flag::Experimental => attr_spec.experimental,
                Flag::NonStandard => attr_spec.non_standard,
            };
            if flagged == Some(true) {
                violations.push(violation(
                    rule_config,
                    message(attr_name(html_attr), "attribute"),
                    html_attr.name.line,
                    html_attr.name.col,
                    html_attr.name.raw.clone(),
                ));
                continue;
            }
            // The keywords that a proposal adds to an attribute that is not experimental itself: the
            // value (`experimentalValues`), or a token of a space-separated list
            // (`experimentalTokens`), is the experimental feature, so the report names it and is
            // placed at it. A value known only at run time is not judged.
            if !matches!(flag, Flag::Experimental) || html_attr.is_dynamic_value == Some(true) {
                continue;
            }
            for (keyword, line, col, raw) in experimental_value_places(html_attr, attr_spec) {
                violations.push(violation(rule_config, message(keyword, "value"), line, col, raw));
            }
        }
    }
    violations
}

/// TS `el.localName`, and the name that TS `getSpec()` looks the element up by: the local name with
/// the prefix of its namespace (`svg:a` for an `<a>` of SVG). An element of SVG or `MathML` keeps the
/// name the parser gave it.
fn names_of(el: &ElementData, tag_name_case_sensitive: bool) -> (String, String) {
    let el_name = if el.namespace != NamespaceURI::XHTML || tag_name_case_sensitive {
        el.base.node_name.clone()
    } else {
        el.base.node_name.to_ascii_lowercase()
    };
    let spec_name = match el.namespace {
        NamespaceURI::SVG => format!("svg:{el_name}"),
        NamespaceURI::MathML => format!("mml:{el_name}"),
        _ => el_name.clone(),
    };
    (el_name, spec_name)
}

/// The experimental keywords of the value of `attr` ([`experimental_parts`]) and where each is
/// ([`locate_in_value`]). One place is one report, as the engine keeps one of two equal reports.
fn experimental_value_places<'a>(attr: &'a MLASTHTMLAttr, spec: &Attribute) -> Vec<(&'a str, u32, u32, String)> {
    let mut places: Vec<(&str, u32, u32, String)> = Vec::new();
    for part in experimental_parts(attr_value(attr), spec) {
        let (line, col, raw) = locate_in_value(attr, part.start, part.end);
        if places.iter().any(|&(_, l, c, _)| (l, c) == (line, col)) {
            continue;
        }
        places.push((part.keyword, line, col, raw));
    }
    places
}

/// A keyword of a value that the spec lists as experimental, with its byte offsets in the value.
struct ExperimentalPart<'v> {
    keyword: &'v str,
    start: usize,
    end: usize,
}

/// The white space that the HTML Standard calls ASCII whitespace.
fn is_ascii_ws(c: char) -> bool {
    matches!(c, '\t' | '\n' | '\u{C}' | '\r' | ' ')
}

/// TS `experimentalParts`: the parts of the value that the spec of the attribute lists as
/// experimental: the whole value stripped of leading and trailing ASCII whitespace, as the type of a
/// script is read, compared ASCII case-insensitively, as an enumerated attribute compares its
/// keywords; and each token of a list of tokens separated by ASCII whitespace, as a set of
/// space-separated tokens is split.
///
/// - <https://html.spec.whatwg.org/multipage/scripting.html#prepare-the-script-element>
/// - <https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#enumerated-attribute>
/// - <https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#set-of-space-separated-tokens>
fn experimental_parts<'v>(value: &'v str, spec: &Attribute) -> Vec<ExperimentalPart<'v>> {
    let listed = |list: &Option<Vec<String>>, keyword: &str| {
        list.as_ref()
            .is_some_and(|list| list.iter().any(|k| *k == keyword.to_ascii_lowercase()))
    };
    let mut parts = Vec::new();
    let keyword = value.trim_matches(is_ascii_ws);
    if !keyword.is_empty() && listed(&spec.experimental_values, keyword) {
        let start = value.len() - value.trim_start_matches(is_ascii_ws).len();
        parts.push(ExperimentalPart {
            keyword,
            start,
            end: start + keyword.len(),
        });
    }
    if spec.experimental_tokens.is_some() {
        let mut offset = 0;
        for piece in value.split(is_ascii_ws) {
            if !piece.is_empty() && listed(&spec.experimental_tokens, piece) {
                parts.push(ExperimentalPart {
                    keyword: piece,
                    start: offset,
                    end: offset + piece.len(),
                });
            }
            offset += piece.len() + 1;
        }
    }
    parts
}

/// TS `MLAttr#locateInValue`, or the value that is written (`valueNode`) when the value is not a
/// text of the markup (a literal of an expression, a value that the framework renders): where a
/// part of the value is in the source.
///
/// The value is read as written: dev's `MLAttr#value` decodes the character references, which the
/// Rust engine does not yet, so a value with one is not where TS has it.
fn locate_in_value(attr: &MLASTHTMLAttr, start: usize, end: usize) -> (u32, u32, String) {
    let token = &attr.value;
    let written = attr.potential_value.is_none()
        && attr.potential_name.is_none()
        && attr.is_expression_value != Some(true)
        && attr.is_directive != Some(true);
    let (Some(raw), true) = (token.raw.get(start..end), written) else {
        return (token.line, token.col, token.raw.clone());
    };
    let (line, column) = markuplint_types::token::get_position(&token.raw, start);
    let line = u32::try_from(line).unwrap_or(1);
    let column = u32::try_from(column).unwrap_or(1);
    // The value starts after the quote on its first line only
    let col = if line > 1 { column } else { token.col + column - 1 };
    (token.line + line - 1, col, raw.to_owned())
}
