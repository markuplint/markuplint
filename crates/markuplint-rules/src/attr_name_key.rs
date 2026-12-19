//! The name that the DOM gives an attribute (TS `MLAttr#nameKey`), which two spellings of a name
//! share when they are one attribute (`ID` and `id` on a `<div>`, `VIEWBOX` and `viewbox` on an
//! `<svg>` that the HTML parser reads). How an attribute is keyed is decided by
//! `markuplint_dom::helpers::key_of`; this binds it to one element.

use std::sync::Arc;

use markuplint_core::mlast::{ElementType, MLASTHTMLAttr, NamespaceURI};
use markuplint_dom::helpers;
use markuplint_dom::node::ElementData;
use markuplint_types::spec::attr_specs::get_attr_specs_list;
use markuplint_types::spec::types::{Attribute, MLMLSpec};

/// The attributes of one element, keyed as the DOM keys them.
pub(crate) struct AttrNames<'a> {
    el: &'a ElementData,
}

impl<'a> AttrNames<'a> {
    pub(crate) fn new(el: &'a ElementData) -> Self {
        Self { el }
    }

    /// TS `namespaceKeyOf`: the name that a namespace of names (`data-*`, `aria-*`, the
    /// predefined groups of `attr-order`) is told by. For the prop of a component it is the name
    /// as written in ASCII lower case instead, because the key camelizes it in Vue (`data-x` is
    /// `dataX`) and a prefix cannot be told then.
    pub(crate) fn namespace_key_of(&self, attr: &MLASTHTMLAttr) -> String {
        namespace_key_of(self.el, attr)
    }

    /// TS `MLAttr#isNamedBy`.
    pub(crate) fn is_named_by(&self, attr: &MLASTHTMLAttr, name: &str) -> bool {
        helpers::is_named_by(self.el, attr, name)
    }
}

/// TS `namespaceKeyOf` (see [`AttrNames::namespace_key_of`]).
pub(crate) fn namespace_key_of(el: &ElementData, attr: &MLASTHTMLAttr) -> String {
    if el.element_type == ElementType::Authored {
        helpers::attr_name(attr).to_ascii_lowercase()
    } else {
        helpers::name_key(el, attr)
    }
}

/// TS `getAttrSpecs(el, specs)`: the attributes the spec gives the element, global ones merged,
/// looked up by the local name with the prefix of its namespace (`svg:a` for an `<a>` of SVG).
/// `None` for an element the spec does not know (a custom element, a component).
///
/// A pretender is looked up as the element it pretends to be: TS `el.localName` and
/// `el.namespaceURI` follow the pretender.
pub(crate) fn attr_specs_of(spec: &MLMLSpec, el: &ElementData) -> Option<Arc<Vec<Attribute>>> {
    let spec_name = match el.namespace {
        NamespaceURI::SVG => format!("svg:{}", el.base.node_name),
        NamespaceURI::MathML => format!("mml:{}", el.base.node_name),
        _ => el.base.node_name.to_ascii_lowercase(),
    };
    if el.element_type == ElementType::Authored {
        return None;
    }
    // TS `getSpecByTagName()` compares the name with the prefix exactly, so a language that keeps the
    // case of a tag name does not take `<textpath>` for `textPath`; `get_spec` folds the case.
    if matches!(el.namespace, NamespaceURI::SVG | NamespaceURI::MathML)
        && !spec.specs.iter().any(|s| s.name == spec_name)
    {
        return None;
    }
    // An element of HTML has the name without a prefix, so it is not the element of SVG or MathML
    // of its local name that `get_spec` falls back to (`<circle>` in the content of a `<template>`
    // that patches no SVG is an unknown element of HTML)
    if !matches!(el.namespace, NamespaceURI::SVG | NamespaceURI::MathML)
        && !spec.specs.iter().any(|s| s.name.eq_ignore_ascii_case(&spec_name))
    {
        return None;
    }
    get_attr_specs_list(spec, &spec_name)
}

/// TS `namePatternOf`: the prefix of a spec whose name is a family of names, a key ending with
/// `-*` (`msg-*` of DOM Localization), as the HTML Standard writes `data-*`. The key itself is no
/// attribute.
///
/// @see <https://html.spec.whatwg.org/multipage/dom.html#embedding-custom-non-visible-data-with-the-data-*-attributes>
pub(crate) fn name_pattern_of(spec: &Attribute) -> Option<&str> {
    spec.name
        .as_deref()?
        .strip_suffix('*')
        .filter(|prefix| prefix.ends_with('-'))
}

/// TS `matchesNamePattern`: the attribute is a member of the family of `prefix`: the name that a
/// namespace of names is told by ([`namespace_key_of`]) starts with the prefix, and the rest is one
/// character or more, with no ASCII upper alpha (as the name of a `data-*` attribute) and no `*`.
pub(crate) fn matches_name_pattern(el: &ElementData, attr: &MLASTHTMLAttr, prefix: &str) -> bool {
    let key = namespace_key_of(el, attr);
    key.strip_prefix(prefix)
        .is_some_and(|rest| !rest.is_empty() && !rest.chars().any(|c| c.is_ascii_uppercase() || c == '*'))
}

/// TS `findAttrSpec`: the spec named as the attribute is written, otherwise the first one the
/// attribute says it is (`MLAttr#isNamedBy`), and otherwise the family of names (`msg-*`,
/// [`name_pattern_of`]) with the longest prefix that the attribute is a member of: a name is more
/// specific than a family. The case of a name is decided by the attribute.
pub(crate) fn find_attr_spec<'s>(
    specs: &'s [Attribute],
    el: &ElementData,
    attr: &MLASTHTMLAttr,
) -> Option<&'s Attribute> {
    let name = helpers::attr_name(attr);
    let named = || specs.iter().filter(|spec| name_pattern_of(spec).is_none());
    named()
        .find(|spec| spec.name.as_deref() == Some(name))
        .or_else(|| {
            named().find(|spec| {
                spec.name
                    .as_deref()
                    .is_some_and(|spec_name| helpers::is_named_by(el, attr, spec_name))
            })
        })
        .or_else(|| {
            specs
                .iter()
                .filter_map(|spec| Some((name_pattern_of(spec)?, spec)))
                .filter(|(prefix, _)| matches_name_pattern(el, attr, prefix))
                // The longest prefix is the most specific family; of two of one length, the first
                .fold(None::<(&str, &Attribute)>, |best, (prefix, spec)| match best {
                    Some((best_prefix, _)) if best_prefix.len() >= prefix.len() => best,
                    _ => Some((prefix, spec)),
                })
                .map(|(_, spec)| spec)
        })
}

/// ASCII whitespace (TAB, LF, FF, CR, SPACE) as the HTML Standard defines it: U+00A0 and the other
/// white space of Unicode is not.
///
/// <https://infra.spec.whatwg.org/#ascii-whitespace>
fn is_ascii_ws(c: char) -> bool {
    matches!(c, '\t' | '\n' | '\x0C' | '\r' | ' ')
}

/// JS `/[\t\n\f\r ]+/g` replaced with `with`.
fn collapse_whitespace(value: &str, with: &str) -> String {
    let mut out = String::with_capacity(value.len());
    let mut in_space = false;
    for c in value.chars() {
        if is_ascii_ws(c) {
            if !in_space {
                out.push_str(with);
            }
            in_space = true;
        } else {
            out.push(c);
            in_space = false;
        }
    }
    out
}

/// TS `matchesExactly`: whether the keywords of a type are matched in their letter case: an enum
/// with `caseInsensitive: false`, or a list whose tokens are such an enum (a list's own
/// `caseInsensitive` decides only its duplicates and conflicts).
fn matches_exactly(attr_type: &serde_json::Value) -> bool {
    let Some(object) = attr_type.as_object() else {
        return false;
    };
    let case_insensitive_false = |o: &serde_json::Map<String, serde_json::Value>| {
        o.get("caseInsensitive").and_then(serde_json::Value::as_bool) == Some(false)
    };
    if object.contains_key("enum") {
        return case_insensitive_false(object);
    }
    object
        .get("token")
        .and_then(serde_json::Value::as_object)
        .is_some_and(|token| token.contains_key("enum") && case_insensitive_false(token))
}

/// TS `toNormalizedValue`: `value` as the spec of the attribute compares it. The ASCII letters
/// fold unless the spec is `caseSensitive` or its keywords are matched exactly; a CSS-like type
/// (`<...>`) is trimmed and its ASCII whitespace collapsed; a list type follows its own
/// `caseInsensitive`, `disallowToSurroundBySpaces` and `separator`.
pub(crate) fn to_normalized_value(value: &str, spec: &Attribute) -> String {
    let trim = |v: &str| v.trim_matches(is_ascii_ws).to_owned();
    let mut normalized = value.to_owned();
    let exactly = matches_exactly(&spec.attr_type);
    if spec.case_sensitive != Some(true) && !exactly {
        normalized = normalized.to_ascii_lowercase();
    }
    match &spec.attr_type {
        serde_json::Value::String(type_name) => {
            if type_name.starts_with('<') {
                normalized = collapse_whitespace(&trim(&normalized.to_ascii_lowercase()), " ");
            }
        }
        serde_json::Value::Object(list) if list.contains_key("separator") => {
            if list.get("caseInsensitive").and_then(serde_json::Value::as_bool) == Some(true) && !exactly {
                normalized = normalized.to_ascii_lowercase();
            }
            if list
                .get("disallowToSurroundBySpaces")
                .and_then(serde_json::Value::as_bool)
                != Some(true)
            {
                normalized = trim(&normalized);
            }
            match list.get("separator").and_then(serde_json::Value::as_str) {
                Some("space") => normalized = collapse_whitespace(&normalized, " "),
                Some("comma") => {
                    normalized = normalized
                        .split(',')
                        .map(|part| part.trim_matches(is_ascii_ws))
                        .collect::<Vec<_>>()
                        .join(",");
                }
                _ => {}
            }
        }
        _ => {}
    }
    normalized
}
