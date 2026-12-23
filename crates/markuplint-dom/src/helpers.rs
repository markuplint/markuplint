use markuplint_core::mlast::{AttrNameFold, AttrNameRoute, ElementType, MLASTAttr, MLASTHTMLAttr, NamespaceURI};

use crate::arena::{DomArena, NodeId};
use crate::node::ElementData;

/// Whether an element of this name is a raw-text element: its body is CSS or JavaScript, not markup, so TS gives
/// it no node (`rawTextElements` of `@markuplint/html-parser`, read by `visitChildren` of `parser-utils` by the name
/// alone, in any namespace), and so does the DOM built from the Rust parser. The body is read from the source
/// ([`DomArena::element_inner_source`], [`DomArena::source_after_start_tag`]).
#[must_use]
pub fn is_raw_text_element_name(name: &str) -> bool {
    ["script", "style", "xmp"]
        .iter()
        .any(|raw| name.eq_ignore_ascii_case(raw))
}

/// `attr_name` names the attribute as the DOM names it ([`is_named_by`]).
#[must_use]
pub fn get_attr_value<'a>(arena: &'a DomArena, node_id: NodeId, attr_name: &str) -> Option<&'a str> {
    let el = arena.get(node_id)?.as_element()?;
    get_attr_value_from_el(el, attr_name)
}

/// TS `MLAttr#value`: the value a rule judges. It is the value the parser or the framework
/// resolved (`potentialValue`: a literal that a framework renders, `aria-busy={true}` is `"true"`),
/// else the one as written with its character references decoded. A rule that reports the source, or asks how the value
/// is written (its quotes, its escapes), reads the `value` token instead.
#[must_use]
pub fn attr_value(attr: &MLASTHTMLAttr) -> &str {
    attr.decoded_value
        .as_deref()
        .or(attr.potential_value.as_deref())
        .unwrap_or(&attr.value.raw)
}

/// TS `MLAttr#isAbsent`: the framework does not output the attribute (`disabled={false}`), so a
/// lookup by name does not find it, as the DOM does not. It is still among the attributes of the
/// element, which a rule that judges the name reads.
#[must_use]
pub fn is_absent(attr: &MLASTHTMLAttr) -> bool {
    attr.is_absent == Some(true)
}

/// TS `findDecidingAttr` (`packages/@markuplint/ml-core/src/ml-dom/node/named-node-map.ts`, which has the reasons): the
/// one attribute of a name that an element of `element_type` has, of `attributes`, the ones that `is_of_name` takes for
/// attributes of the name.
///
/// Of the keys that code sets ([`MLASTHTMLAttr::is_set_through_dom_api`]), the one that is first written last and that
/// the framework outputs, each with the first or the last value given for it ([`MLASTHTMLAttr::keeps_last`]). Without
/// such a key, the first attribute that the framework outputs, or the last for a component whose props are an object.
///
/// <https://html.spec.whatwg.org/multipage/parsing.html#attribute-name-state>
pub fn find_deciding_attr<'a>(
    element_type: &ElementType,
    attributes: &'a [MLASTAttr],
    is_of_name: impl Fn(&MLASTHTMLAttr) -> bool,
) -> Option<&'a MLASTHTMLAttr> {
    let mut first: Option<&MLASTHTMLAttr> = None;
    let mut last: Option<&MLASTHTMLAttr> = None;
    // The keys that code sets, in the order that they are first written, each with the attribute that it keeps
    let mut keys: Vec<&MLASTHTMLAttr> = Vec::new();
    for attr in attributes {
        let MLASTAttr::HTMLAttr(attr) = attr else {
            continue;
        };
        if !is_of_name(attr) {
            continue;
        }
        if attr.is_set_through_dom_api && attr.is_directive != Some(true) && !attr.is_duplicatable {
            match keys.iter_mut().find(|kept| attr_name(kept) == attr_name(attr)) {
                Some(kept) if attr.keeps_last => *kept = attr,
                Some(_) => {}
                None => keys.push(attr),
            }
            continue;
        }
        if is_absent(attr) {
            continue;
        }
        first = first.or(Some(attr));
        last = Some(attr);
    }
    if keys.is_empty() && *element_type != ElementType::Html && last.is_some_and(|attr| attr.keeps_last) {
        return last;
    }
    keys.into_iter().rfind(|attr| !is_absent(attr)).or(first)
}

/// The attribute that [`get_attr_value_from_el`] reads the value of (TS `getAttrNode()`, as
/// `getAttrValue()` names the attribute: [`is_named_by`]): for a rule that asks more of it than its
/// value.
#[must_use]
pub fn get_html_attr_from_el<'a>(el: &'a ElementData, attr_name: &str) -> Option<&'a MLASTHTMLAttr> {
    find_deciding_attr(&el.element_type, &el.attributes, |attr| {
        is_named_by(el, attr, attr_name)
    })
}

/// TS `getAttrValue()`: `attr_name` names the attribute as the DOM names it ([`is_named_by`]: the
/// name the parser resolved, `potentialName`, JSX's `htmlFor` is `for`, in any spelling the DOM
/// makes the same attribute), and the answer is [`attr_value`]. Only
/// `HTMLAttr` variants match (spread attrs are skipped), and an attribute the framework does not
/// output ([`is_absent`]) is not one of the element's.
#[must_use]
pub fn get_attr_value_from_el<'a>(el: &'a ElementData, attr_name: &str) -> Option<&'a str> {
    get_html_attr_from_el(el, attr_name).map(attr_value)
}

/// TS `MLElement#getAttrNode()`: the same lookup as [`get_html_attr_from_el`].
#[must_use]
pub fn get_attr_node_from_el<'a>(el: &'a ElementData, attr_name: &str) -> Option<&'a MLASTHTMLAttr> {
    get_html_attr_from_el(el, attr_name)
}

/// TS `MLAttr#overridden`: another attribute of the same name is the one that the element has
/// ([`get_attr_node_from_el`]), so a rule that judges the value of an attribute skips this one
/// (`no-duplicate-attr` reports it). A directive, and an attribute that the framework merges with
/// another of its name (`:class`, `class:list`), is not overridden and overrides nothing.
#[must_use]
pub fn is_overridden(el: &ElementData, attr: &MLASTHTMLAttr) -> bool {
    is_overridden_among(el, &el.element_type, &el.attributes, attr)
}

/// [`is_overridden`] of an attribute of `attributes`, those of the element of `element_type` that `el` is read as.
#[must_use]
pub fn is_overridden_among(
    el: &ElementData,
    element_type: &ElementType,
    attributes: &[MLASTAttr],
    attr: &MLASTHTMLAttr,
) -> bool {
    if attr.is_directive == Some(true) || attr.is_duplicatable {
        return false;
    }
    find_deciding_attr(element_type, attributes, |other| {
        is_named_by(el, other, attr_name(attr))
    })
    .is_some_and(|deciding| {
        !std::ptr::eq(deciding, attr) && !deciding.is_duplicatable && deciding.is_directive != Some(true)
    })
}

/// Whether a selector that writes `name` names `attr` (TS `SelectorAttr#domName`, `#nameCaseInsensitive` and
/// `#nameIsCamelized`): the name is compared with the one that the DOM gives the attribute, without regard to case on an
/// element of the HTML namespace, and as it is on one of SVG or `MathML` and for a prop, which Vue camelizes.
#[must_use]
pub fn is_selected_by(el: &ElementData, attr: &MLASTHTMLAttr, name: &str) -> bool {
    match name_fold(el, attr) {
        AttrNameFold::Ascii | AttrNameFold::DomApi => attr_name(attr).eq_ignore_ascii_case(name),
        AttrNameFold::Svg | AttrNameFold::MathMl => name_key(el, attr) == name,
        AttrNameFold::Exact => attr_name(attr) == name,
        AttrNameFold::VueProp => camelize(attr_name(attr)) == camelize(name),
    }
}

/// The known namespace prefix of the name of an attribute and the rest of it (TS `MLAttr#namespaceURI` and
/// `#localName`): `xlink:href` is `href` of `xlink`. The HTML parser lower-cases the name before it adjusts a foreign
/// attribute, and a name that code sets keeps the case of its prefix.
///
/// <https://html.spec.whatwg.org/multipage/parsing.html#adjust-foreign-attributes>
#[must_use]
pub fn attr_namespace(attr: &MLASTHTMLAttr) -> Option<(&'static str, &str)> {
    let (prefix, rest) = attr_name(attr).split_once(':')?;
    let known = ["html", "svg", "mml", "xlink"].into_iter().find(|known| {
        if attr.is_set_through_dom_api {
            prefix == *known
        } else {
            prefix.eq_ignore_ascii_case(known)
        }
    })?;
    let local_name = rest.split(':').next().unwrap_or(rest);
    (!local_name.is_empty()).then_some((known, local_name))
}

/// `attr_name` names the attribute as the DOM names it ([`is_named_by`]).
#[must_use]
pub fn has_attr(arena: &DomArena, node_id: NodeId, attr_name: &str) -> bool {
    get_attr_value(arena, node_id, attr_name).is_some()
}

/// The first element, in document order, whose `id` attribute equals `id`.
///
/// Counterpart of `document.findElementById()`, which the TS rules (`tab-requires-tabpanel`
/// and others) use to resolve `aria-controls` and similar ID references. The attribute
/// name is matched case-insensitively and the value exactly, as the DOM does.
#[must_use]
pub fn find_element_by_id(arena: &DomArena, id: &str) -> Option<NodeId> {
    arena
        .elements()
        .find(|(_, el)| get_attr_value_from_el(el, "id") == Some(id))
        .map(|(node_id, _)| node_id)
}

/// Extracts the tag name from the element's `raw` source, preserving original case
/// (unlike `node_name`, which the HTML parser normalizes to lowercase).
#[must_use]
pub fn get_raw_tag_name(el: &ElementData) -> Option<&str> {
    extract_tag_name_from_raw(&el.base.raw)
}

/// Handles both opening (`<DIV ...>`) and closing (`</DIV>`) tag forms.
#[must_use]
pub fn extract_tag_name_from_raw(raw: &str) -> Option<&str> {
    let rest = raw.strip_prefix('<')?;
    let rest = rest.strip_prefix('/').unwrap_or(rest);
    let end = rest
        .find(|c: char| c.is_ascii_whitespace() || c == '>' || c == '/')
        .unwrap_or(rest.len());
    if end == 0 {
        return None;
    }
    Some(&rest[..end])
}

/// Uses the `name` token's `raw` field, which preserves the original case,
/// unlike `node_name` which is normalized to lowercase by the HTML parser.
/// Trims whitespace because the name span may include trailing spaces when
/// there is whitespace before `=` (e.g., `name  =viewport`).
#[must_use]
pub fn get_raw_attr_name(attr: &markuplint_core::mlast::MLASTHTMLAttr) -> &str {
    attr.name.raw.trim()
}

/// The names of SVG attributes that are not all lower case, the second column of the table of
/// "adjust SVG attributes" (TS `SVG_ATTR_NAMES`). The HTML parser lower-cases a name it reads and
/// then restores these.
///
/// <https://html.spec.whatwg.org/multipage/parsing.html#adjust-svg-attributes>
const SVG_ATTR_NAMES: &[&str] = &[
    "attributeName",
    "attributeType",
    "baseFrequency",
    "baseProfile",
    "calcMode",
    "clipPathUnits",
    "diffuseConstant",
    "edgeMode",
    "filterUnits",
    "glyphRef",
    "gradientTransform",
    "gradientUnits",
    "kernelMatrix",
    "kernelUnitLength",
    "keyPoints",
    "keySplines",
    "keyTimes",
    "lengthAdjust",
    "limitingConeAngle",
    "markerHeight",
    "markerUnits",
    "markerWidth",
    "maskContentUnits",
    "maskUnits",
    "numOctaves",
    "pathLength",
    "patternContentUnits",
    "patternTransform",
    "patternUnits",
    "pointsAtX",
    "pointsAtY",
    "pointsAtZ",
    "preserveAlpha",
    "preserveAspectRatio",
    "primitiveUnits",
    "refX",
    "refY",
    "repeatCount",
    "repeatDur",
    "requiredExtensions",
    "requiredFeatures",
    "specularConstant",
    "specularExponent",
    "spreadMethod",
    "startOffset",
    "stdDeviation",
    "stitchTiles",
    "surfaceScale",
    "systemLanguage",
    "tableValues",
    "targetX",
    "targetY",
    "textLength",
    "viewBox",
    "viewTarget",
    "xChannelSelector",
    "yChannelSelector",
    "zoomAndPan",
];

/// TS `adjustForeignAttrName`: the name that the HTML parser gives an attribute of an element in
/// a foreign namespace. The name is lower-cased, with the case restored for the names of SVG
/// (`viewbox` is `viewBox`) and `MathML` (`definitionurl` is `definitionURL`).
///
/// - <https://html.spec.whatwg.org/multipage/parsing.html#adjust-svg-attributes>
/// - <https://html.spec.whatwg.org/multipage/parsing.html#adjust-mathml-attributes>
#[must_use]
pub fn adjust_foreign_attr_name(name: &str, namespace: &NamespaceURI) -> String {
    let lower = name.to_ascii_lowercase();
    match namespace {
        NamespaceURI::SVG => SVG_ATTR_NAMES
            .iter()
            .find(|adjusted| adjusted.eq_ignore_ascii_case(&lower))
            .map_or(lower, |adjusted| (*adjusted).to_owned()),
        NamespaceURI::MathML if lower == "definitionurl" => "definitionURL".to_owned(),
        _ => lower,
    }
}

/// TS `MLAttr#name`: the name the parser resolved (`potentialName`: JSX's `htmlFor` is `for`), or
/// the name as written.
#[must_use]
pub fn attr_name(attr: &MLASTHTMLAttr) -> &str {
    attr.potential_name
        .as_deref()
        .unwrap_or_else(|| get_raw_attr_name(attr))
}

/// How `attr` of `el` is keyed: what `DomArena::set_settings` decided, else what the HTML parser
/// does.
#[must_use]
pub fn name_fold(el: &ElementData, attr: &MLASTHTMLAttr) -> AttrNameFold {
    attr.name_fold.unwrap_or_else(|| AttrNameFold::of_parser(&el.namespace))
}

/// TS `MLAttr#keyOf`: the key of `name`, a name of a spec, of an option or of a lookup, as `attr`
/// is keyed. Only the ASCII letters fold, as the HTML syntax says.
#[must_use]
pub fn key_of(el: &ElementData, attr: &MLASTHTMLAttr, name: &str) -> String {
    match name_fold(el, attr) {
        AttrNameFold::Ascii | AttrNameFold::DomApi => name.to_ascii_lowercase(),
        AttrNameFold::Svg => adjust_foreign_attr_name(name, &NamespaceURI::SVG),
        AttrNameFold::MathMl => adjust_foreign_attr_name(name, &NamespaceURI::MathML),
        AttrNameFold::Exact => name.to_owned(),
        AttrNameFold::VueProp => camelize(name),
    }
}

/// TS `MLAttr#nameKey`: the name that the DOM gives `attr`, which two spellings of a name share
/// when they are one attribute (`ID` and `id` on a `<div>`, `VIEWBOX` and `viewbox` on an `<svg>`
/// that the HTML parser reads).
///
/// - <https://dom.spec.whatwg.org/#dom-element-setattribute>
/// - <https://html.spec.whatwg.org/multipage/parsing.html#attribute-name-state>
#[must_use]
pub fn name_key(el: &ElementData, attr: &MLASTHTMLAttr) -> String {
    key_of(el, attr, attr_name(attr))
}

/// TS `MLAttr#duplicateKey`: what `no-duplicate-attr` compares, `None` for an attribute that may repeat.
///
/// A directive of a framework is not an attribute of the DOM, so it is compared by what the framework
/// keeps of its name (the key the matching pattern declares, else the name as written), not by
/// [`name_key`]. The name as written is folded only when the language reads its names through the
/// HTML parser of the browser (`route`).
#[must_use]
pub fn duplicate_key(el: &ElementData, attr: &MLASTHTMLAttr, route: AttrNameRoute) -> Option<String> {
    let Some(directive) = &attr.directive_key else {
        // What no pattern resolved is what the parser made of the name: an attribute of the DOM
        // unless it may repeat.
        return if attr.is_duplicatable {
            None
        } else {
            Some(name_key(el, attr))
        };
    };
    if directive.never {
        return None;
    }
    if let Some(key) = &directive.key {
        return Some(if directive.folds {
            key_of(el, attr, key)
        } else {
            key.clone()
        });
    }
    if attr.is_directive != Some(true) && !attr.is_duplicatable {
        return Some(name_key(el, attr));
    }
    let name = get_raw_attr_name(attr);
    Some(if route == AttrNameRoute::HtmlParser {
        key_of(el, attr, name)
    } else {
        name.to_owned()
    })
}

/// TS `MLAttr#isNamedBy`: whether `name`, a name of a spec, an option or a lookup, is the name of
/// `attr`: the spelling it is written in, or another that the DOM makes the same attribute. A
/// name with a capital letter that code sets on an element of the HTML namespace is a prop of the
/// framework (`defaultValue` of React), and only its exact spelling is it.
#[must_use]
pub fn is_named_by(el: &ElementData, attr: &MLASTHTMLAttr, name: &str) -> bool {
    if name == attr_name(attr) {
        return true;
    }
    if is_framework_prop_name(el, attr, name) {
        return false;
    }
    // The key of the two names is the same one. Every element of a document asks it of every attribute, so a fold that
    // does no more than the ASCII case makes no string
    match name_fold(el, attr) {
        AttrNameFold::Exact => false,
        AttrNameFold::VueProp => camelize(name) == camelize(attr_name(attr)),
        AttrNameFold::Ascii | AttrNameFold::DomApi | AttrNameFold::Svg | AttrNameFold::MathMl => {
            name.eq_ignore_ascii_case(attr_name(attr))
        }
    }
}

/// TS `MLAttr#isPrefixedBy`: whether the name of `attr` starts with `prefix`, a prefix of an
/// option, as it is written or as the DOM gives the name.
#[must_use]
pub fn is_prefixed_by(el: &ElementData, attr: &MLASTHTMLAttr, prefix: &str) -> bool {
    if attr_name(attr).starts_with(prefix) {
        return true;
    }
    if is_framework_prop_name(el, attr, prefix) {
        return false;
    }
    name_key(el, attr).starts_with(&key_of(el, attr, prefix))
}

/// TS `MLAttr#nameCaseInsensitive`: a selector matches the name of an attribute of `el` without
/// regard to ASCII case on an element of the HTML namespace, and not on one of SVG or `MathML`, nor
/// for a prop.
#[must_use]
pub fn name_case_insensitive(el: &ElementData) -> bool {
    el.element_type != ElementType::Authored && el.namespace == NamespaceURI::XHTML
}

/// TS `MLAttr#isFrameworkPropName`.
fn is_framework_prop_name(el: &ElementData, attr: &MLASTHTMLAttr, name: &str) -> bool {
    name_fold(el, attr) == AttrNameFold::DomApi && name.bytes().any(|b| b.is_ascii_uppercase())
}

/// TS `camelize`: `foo-bar` is `fooBar`, as `camelize` of `@vue/shared` does. A hyphen that no
/// word character follows stays.
#[must_use]
pub fn camelize(name: &str) -> String {
    let mut result = String::with_capacity(name.len());
    let mut chars = name.chars().peekable();
    while let Some(c) = chars.next() {
        if c == '-'
            && let Some(next) = chars.peek().copied()
            && (next.is_ascii_alphanumeric() || next == '_')
        {
            result.push(next.to_ascii_uppercase());
            chars.next();
        } else {
            result.push(c);
        }
    }
    result
}

/// TS `MLElement#attributeMayBeSetByCode`: code may set or override the attribute `name`, so that
/// what the markup tells of it is not what the element has: a spread attribute (`{...props}`,
/// `v-bind="obj"`) after the attribute, or when the element has none of that name (a spread that
/// overrides the attributes wherever they are written counts wherever it is); and, for an
/// attribute that is not written, the element that a component stands for by its `as` attribute
/// (`from_as_attribute`), which sets what the markup does not show.
///
/// `attributes` are the attributes the element is read with (the effective ones, which follow a
/// pretender), so the spread is the one of the element that the attribute would be on. The selector
/// engine reads it for a selector that the markup does not decide (TS
/// `SelectorElement#attributeMayBeSetByCode`).
#[must_use]
pub fn attribute_may_be_set_by_code(
    el: &ElementData,
    attributes: &[MLASTAttr],
    from_as_attribute: bool,
    name: &str,
) -> bool {
    if !from_as_attribute && !attributes.iter().any(MLASTAttr::is_spread) {
        return false;
    }
    let last_index = attributes.iter().rposition(|attr| match attr {
        MLASTAttr::HTMLAttr(html_attr) => {
            html_attr.is_spread != Some(true) && !is_absent(html_attr) && is_named_by(el, html_attr, name)
        }
        MLASTAttr::Spread(_) => false,
    });
    if attributes.iter().enumerate().any(|(index, attr)| {
        attr.is_spread() && (last_index.is_none_or(|last| index > last) || attr.spread_overrides_written())
    }) {
        return true;
    }
    last_index.is_none() && from_as_attribute
}
