//! The attributes of an element that a pretender makes: the ones it takes over from the usage site (`inheritAttrs`) and
//! the ones it gives (`attrs`, TS `MLElement##createPretenderAttrs`).

use markuplint_core::attr_value::{AttrValueDecoding, decode_attr_value};
use markuplint_core::literal::{
    LiteralExpression, LiteralRendering, LiteralValue, RenderedLiteral, parse_literal_expression,
};
use markuplint_core::mlast::{DocumentSettings, ElementType, MLASTAttr, MLASTHTMLAttr, MLASTToken, NamespaceURI};
use markuplint_core::pretender::{OriginalNode, PretenderAttr, PretenderAttrValue};
use markuplint_dom::helpers::{attr_name, attr_value, camelize, find_deciding_attr, is_named_by};
use markuplint_dom::node::ElementData;

/// What the attributes are read with.
pub(super) struct AttrEnv<'a> {
    /// How a literal that is written as code is rendered.
    pub literals: &'a LiteralRendering,
    pub settings: DocumentSettings,
}

/// The element that the attributes go on.
pub(super) struct AttrOwner<'a> {
    pub element_type: &'a ElementType,
    pub namespace: &'a NamespaceURI,
    /// Its name in the DOM.
    pub name: &'a str,
}

/// What a literal that is written as code makes of an attribute (TS `MLAttr##render`).
struct Rendering {
    text: String,
    /// The value is not known. So is that of an attribute that is not output.
    is_dynamic: bool,
    is_absent: bool,
}

impl AttrOwner<'_> {
    /// A component receives a literal as a prop, and renders none; a custom element is rendered differently by some
    /// frameworks. A target of a pretender is made as an element of HTML even when its name is a custom element's.
    fn render(&self, literal: &LiteralExpression, name: &str, is_unescaped: bool, env: &AttrEnv<'_>) -> Rendering {
        let known = |text: String| Rendering {
            text,
            is_dynamic: false,
            is_absent: false,
        };
        let not_known = |is_absent: bool| Rendering {
            text: String::new(),
            is_dynamic: true,
            is_absent,
        };
        if *self.element_type == ElementType::Authored {
            return known(literal.to_text());
        }
        let is_custom_element = *self.element_type == ElementType::WebComponent
            || (*self.namespace == NamespaceURI::XHTML && self.name.contains('-'));
        match env
            .literals
            .render(literal, &name.to_ascii_lowercase(), is_custom_element)
        {
            RenderedLiteral::Value(text) => {
                if !is_unescaped || !matches!(literal.value, LiteralValue::String(_)) {
                    known(text)
                } else if text.contains('"') {
                    // It ends the value in the output, so what the attribute has is not known
                    not_known(false)
                } else {
                    known(decode_attr_value(&text, env.settings.attr_value_decoding).value)
                }
            }
            RenderedLiteral::Absent => not_known(true),
            RenderedLiteral::Unknown => not_known(false),
        }
    }

    fn own(&self, attr: &mut MLASTHTMLAttr, env: &AttrEnv<'_>) {
        attr.belong_to(self.element_type, self.namespace, &env.settings);
    }
}

/// The attributes of `origin` that `inheritAttrs` takes over: all but the ones that `node` omits
/// (`omitInheritedAttrs`, and the attribute that names the element, `elementFromAttr`), a name
/// compared without regard to case, as `@markuplint/pretenders` composes them. A spread is taken.
/// [`take_over`] makes them attributes of the element.
pub(super) fn inherited_attrs(origin: &ElementData, node: &OriginalNode) -> Vec<MLASTAttr> {
    let is_omitted = |attr: &MLASTHTMLAttr| {
        let name = attr.potential_name.as_deref().unwrap_or(&attr.node_name);
        node.omit_inherited_attrs
            .iter()
            .flatten()
            .chain(&node.element_from_attr)
            .any(|omitted| omitted.eq_ignore_ascii_case(name))
    };
    origin
        .attributes
        .iter()
        .filter(|attr| match attr {
            MLASTAttr::Spread(_) => true,
            MLASTAttr::HTMLAttr(attr) => !is_omitted(attr),
        })
        .cloned()
        .collect()
}

/// Makes `attributes`, written on the element at the usage site, the attributes of `owner`. What a literal renders as,
/// how a value is decoded and how a name is keyed are up to the element that an attribute is one of, so they are read
/// again: `<Foo disabled={false}>` has the prop `false`, and the `<button>` that it renders has no `disabled`.
pub(super) fn take_over(attributes: &mut [MLASTAttr], owner: &AttrOwner<'_>, env: &AttrEnv<'_>) {
    for attr in attributes {
        let MLASTAttr::HTMLAttr(attr) = attr else {
            continue;
        };
        if let Some(literal) = attr.literal_expression.as_deref().and_then(parse_literal_expression) {
            let rendering = owner.render(&literal, attr_name(attr), attr.is_unescaped_value == Some(true), env);
            attr.potential_value = Some(rendering.text);
            attr.is_dynamic_value = rendering.is_dynamic.then_some(true);
            attr.is_absent = rendering.is_absent.then_some(true);
        }
        owner.own(attr, env);
    }
}

/// What [`create_pretender_attrs`] puts between the uuid of the element and the index of an attribute
/// it makes, which is how [`is_pretended_attr`] tells it.
const PRETENDED_ATTR_UUID_INFIX: &str = "_attr_";

/// TS `MLAttr#isPretended`: whether the attribute was made by a pretender and is not in the source.
/// An attribute that a pretender takes over from the origin (`inheritAttrs`) is the origin's own.
pub(crate) fn is_pretended_attr(attr: &MLASTAttr) -> bool {
    matches!(attr, MLASTAttr::HTMLAttr(a) if is_pretended_html_attr(a))
}

/// [`is_pretended_attr`] of an attribute that is not a spread.
pub(crate) fn is_pretended_html_attr(attr: &MLASTHTMLAttr) -> bool {
    attr.uuid.contains(PRETENDED_ATTR_UUID_INFIX)
}

/// TS `#createPretenderAttrs`. The attributes sit at the position of the origin's
/// start tag, as TS spreads the origin token into them.
///
/// `{ expression }` is code, as a literal written as code in the document is: a literal in it is
/// rendered as the framework renders it on `owner`, any other code is dynamic.
///
/// `{ fromAttr }` reads the origin's attribute, found as the framework that renders the usage
/// site finds a prop (Vue: by the camelized name; elsewhere as the DOM or the framework reads
/// the name, [`is_named_by`]). When that attribute is a literal (`kind={false}`), the literal is
/// rendered under the name of the attribute that is made, which is what the component does with
/// the prop it forwards; when it is any other expression, the result is dynamic. When it is
/// missing and `omitIfMissing` is set, no attribute is created; without it, the attribute is empty.
pub(super) fn create_pretender_attrs(
    origin: &ElementData,
    attrs: &[PretenderAttr],
    uuid_base: &str,
    owner: &AttrOwner<'_>,
    env: &AttrEnv<'_>,
) -> Vec<MLASTAttr> {
    attrs
        .iter()
        .enumerate()
        .filter_map(|(i, PretenderAttr { name, value })| {
            let value = read_attr_value(origin, name, value.as_ref(), owner, env)?;
            let mut attr = pretended_attr(
                origin,
                format!("{uuid_base}{PRETENDED_ATTR_UUID_INFIX}{i}"),
                name,
                &value,
            );
            owner.own(&mut attr, env);
            Some(MLASTAttr::HTMLAttr(Box::new(attr)))
        })
        .collect()
}

fn pretended_attr(origin: &ElementData, uuid: String, name: &str, value: &AttrValue) -> MLASTHTMLAttr {
    let AttrValue {
        rendering,
        is_expression,
    } = value;
    let token = |raw: &str| MLASTToken {
        uuid: origin.base.uuid.clone(),
        raw: raw.to_owned(),
        offset: origin.base.offset,
        line: origin.base.line,
        col: origin.base.col,
    };
    MLASTHTMLAttr {
        uuid,
        raw: origin.base.raw.clone(),
        offset: origin.base.offset,
        line: origin.base.line,
        col: origin.base.col,
        node_name: name.to_owned(),
        spaces_before_name: token(""),
        name: token(name),
        spaces_before_equal: token(""),
        equal: token(""),
        spaces_after_equal: token(""),
        start_quote: token(""),
        value: token(&rendering.text),
        end_quote: token(""),
        is_dynamic_value: rendering.is_dynamic.then_some(true),
        is_expression_value: (rendering.is_dynamic || *is_expression).then_some(true),
        is_absent: rendering.is_absent.then_some(true),
        is_set_through_dom_api: false,
        keeps_last: false,
        // The configuration gives a string, not markup
        value_decoded: Some(true),
        is_spread: None,
        spread_overrides_written: None,
        is_inner_html: None,
        literal_expression: None,
        is_component_name: None,
        decoded_value: None,
        value_decoding: AttrValueDecoding::default(),
        is_unescaped_value: None,
        is_directive: None,
        potential_name: None,
        potential_value: None,
        value_type: None,
        candidate: None,
        is_duplicatable: true,
        name_fold: None,
        directive_key: None,
    }
}

/// What a pretender attribute is made of (see [`read_attr_value`]).
struct AttrValue {
    rendering: Rendering,
    /// A literal of the origin or of the definition is an expression, as TS writes it as one.
    is_expression: bool,
}

/// The value of the attribute `name` that a pretender makes (see [`create_pretender_attrs`]), or
/// `None` when the attribute is not made at all (`omitIfMissing`).
fn read_attr_value(
    origin: &ElementData,
    name: &str,
    value: Option<&PretenderAttrValue>,
    owner: &AttrOwner<'_>,
    env: &AttrEnv<'_>,
) -> Option<AttrValue> {
    // TS asks for the key `dynamic` apart from the kind of value, so it goes with `expression` and
    // `fromAttr` too (`{ fromAttr, dynamic: true }`)
    let mut is_dynamic = matches!(
        value,
        Some(
            PretenderAttrValue::Dynamic
                | PretenderAttrValue::Expression { dynamic: true, .. }
                | PretenderAttrValue::FromAttr { dynamic: true, .. }
        )
    );
    let mut text = String::new();
    // The code that the attribute is written as, when it is known
    let mut expression: Option<&str> = None;
    match value {
        Some(PretenderAttrValue::Literal(v)) => text.clone_from(v),
        Some(PretenderAttrValue::Expression { expression: code, .. }) => expression = Some(code),
        Some(PretenderAttrValue::FromAttr {
            from_attr,
            omit_if_missing,
            ..
        }) => match find_attr_of_usage(origin, from_attr, env) {
            None if *omit_if_missing => return None,
            None => {}
            Some(attr) => {
                if let Some(code) = attr.literal_expression.as_deref() {
                    expression = Some(code);
                } else if attr.is_dynamic_value == Some(true) {
                    is_dynamic = true;
                } else {
                    attr_value(attr).clone_into(&mut text);
                }
            }
        },
        Some(PretenderAttrValue::Dynamic) | None => {}
    }
    let rendering = expression.map(|code| {
        // The key of a literal is the code that it is written as, and the attribute
        // is rendered by the element that gets it (TS `MLAttr#render`)
        parse_literal_expression(code).map_or_else(
            || Rendering {
                text: code.to_owned(),
                is_dynamic: true,
                is_absent: false,
            },
            |literal| owner.render(&literal, name, false, env),
        )
    });
    let is_expression = rendering.is_some();
    let mut rendering = rendering.unwrap_or(Rendering {
        text,
        is_dynamic: false,
        is_absent: false,
    });
    rendering.is_dynamic |= is_dynamic;
    Some(AttrValue {
        rendering,
        is_expression,
    })
}

/// The attribute written at the usage site that the prop `name` of the component is. Vue gives a prop the attribute by
/// the camelCase of its name (`my-label` and `myLabel` are the prop `myLabel`, and `mylabel` is another).
fn find_attr_of_usage<'a>(origin: &'a ElementData, name: &str, env: &AttrEnv<'_>) -> Option<&'a MLASTHTMLAttr> {
    find_deciding_attr(&origin.element_type, &origin.attributes, |attr| {
        if env.settings.component_name_variants {
            camelize(attr_name(attr)) == camelize(name)
        } else {
            is_named_by(origin, attr, name)
        }
    })
}
