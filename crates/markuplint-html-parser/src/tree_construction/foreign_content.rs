//! Foreign content processing per WHATWG §13.2.6.5 (SVG and `MathML`
//! embedded in HTML).

use crate::input::Span;
use crate::tokenizer::token::{RawAttribute, Token};
use crate::tree::node::Namespace;

use super::TreeBuilder;

/// SVG tag name adjustments (camelCase).
const SVG_TAG_ADJUSTMENTS: &[(&str, &str)] = &[
    ("altglyph", "altGlyph"),
    ("altglyphdef", "altGlyphDef"),
    ("altglyphitem", "altGlyphItem"),
    ("animatecolor", "animateColor"),
    ("animatemotion", "animateMotion"),
    ("animatetransform", "animateTransform"),
    ("clippath", "clipPath"),
    ("feblend", "feBlend"),
    ("fecolormatrix", "feColorMatrix"),
    ("fecomponenttransfer", "feComponentTransfer"),
    ("fecomposite", "feComposite"),
    ("feconvolvematrix", "feConvolveMatrix"),
    ("fediffuselighting", "feDiffuseLighting"),
    ("fedisplacementmap", "feDisplacementMap"),
    ("fedistantlight", "feDistantLight"),
    ("fedropshadow", "feDropShadow"),
    ("feflood", "feFlood"),
    ("fefunca", "feFuncA"),
    ("fefuncb", "feFuncB"),
    ("fefuncg", "feFuncG"),
    ("fefuncr", "feFuncR"),
    ("fegaussianblur", "feGaussianBlur"),
    ("feimage", "feImage"),
    ("femerge", "feMerge"),
    ("femergenode", "feMergeNode"),
    ("femorphology", "feMorphology"),
    ("feoffset", "feOffset"),
    ("fepointlight", "fePointLight"),
    ("fespecularlighting", "feSpecularLighting"),
    ("fespotlight", "feSpotLight"),
    ("fetile", "feTile"),
    ("feturbulence", "feTurbulence"),
    ("foreignobject", "foreignObject"),
    ("glyphref", "glyphRef"),
    ("lineargradient", "linearGradient"),
    ("radialgradient", "radialGradient"),
    ("textpath", "textPath"),
];

/// Elements that cause a breakout from foreign content back to HTML.
const BREAKOUT_ELEMENTS: &[&str] = &[
    "b",
    "big",
    "blockquote",
    "body",
    "br",
    "center",
    "code",
    "dd",
    "div",
    "dl",
    "dt",
    "em",
    "embed",
    "h1",
    "h2",
    "h3",
    "h4",
    "h5",
    "h6",
    "head",
    "hr",
    "i",
    "img",
    "li",
    "listing",
    "menu",
    "meta",
    "nobr",
    "ol",
    "p",
    "pre",
    "ruby",
    "s",
    "small",
    "span",
    "strong",
    "strike",
    "sub",
    "sup",
    "table",
    "tt",
    "u",
    "ul",
    "var",
];

/// `MathML` text integration points.
const MATHML_TEXT_INTEGRATION: &[&str] = &["mi", "mo", "mn", "ms", "mtext"];

/// `MathML` attribute name adjustments per WHATWG §13.2.6.5.
const MATHML_ATTR_ADJUSTMENTS: &[(&str, &str)] = &[("definitionurl", "definitionURL")];

/// SVG attribute name adjustments per WHATWG §13.2.6.5.
const SVG_ATTR_ADJUSTMENTS: &[(&str, &str)] = &[
    ("attributename", "attributeName"),
    ("attributetype", "attributeType"),
    ("basefrequency", "baseFrequency"),
    ("baseprofile", "baseProfile"),
    ("calcmode", "calcMode"),
    ("clippathunits", "clipPathUnits"),
    ("diffuseconstant", "diffuseConstant"),
    ("edgemode", "edgeMode"),
    ("filterunits", "filterUnits"),
    ("glyphref", "glyphRef"),
    ("gradienttransform", "gradientTransform"),
    ("gradientunits", "gradientUnits"),
    ("kernelmatrix", "kernelMatrix"),
    ("kernelunitlength", "kernelUnitLength"),
    ("keypoints", "keyPoints"),
    ("keysplines", "keySplines"),
    ("keytimes", "keyTimes"),
    ("lengthadjust", "lengthAdjust"),
    ("limitingconeangle", "limitingConeAngle"),
    ("markerheight", "markerHeight"),
    ("markerunits", "markerUnits"),
    ("markerwidth", "markerWidth"),
    ("maskcontentunits", "maskContentUnits"),
    ("maskunits", "maskUnits"),
    ("numoctaves", "numOctaves"),
    ("pathlength", "pathLength"),
    ("patterncontentunits", "patternContentUnits"),
    ("patterntransform", "patternTransform"),
    ("patternunits", "patternUnits"),
    ("pointsatx", "pointsAtX"),
    ("pointsaty", "pointsAtY"),
    ("pointsatz", "pointsAtZ"),
    ("preservealpha", "preserveAlpha"),
    ("preserveaspectratio", "preserveAspectRatio"),
    ("primitiveunits", "primitiveUnits"),
    ("refx", "refX"),
    ("refy", "refY"),
    ("repeatcount", "repeatCount"),
    ("repeatdur", "repeatDur"),
    ("requiredextensions", "requiredExtensions"),
    ("requiredfeatures", "requiredFeatures"),
    ("specularconstant", "specularConstant"),
    ("specularexponent", "specularExponent"),
    ("spreadmethod", "spreadMethod"),
    ("startoffset", "startOffset"),
    ("stddeviation", "stdDeviation"),
    ("stitchtiles", "stitchTiles"),
    ("surfacescale", "surfaceScale"),
    ("systemlanguage", "systemLanguage"),
    ("tablevalues", "tableValues"),
    ("targetx", "targetX"),
    ("targety", "targetY"),
    ("textlength", "textLength"),
    ("viewbox", "viewBox"),
    ("viewtarget", "viewTarget"),
    ("xchannelselector", "xChannelSelector"),
    ("ychannelselector", "yChannelSelector"),
    ("zoomandpan", "zoomAndPan"),
];

impl TreeBuilder<'_> {
    /// Checks only whether the adjusted current node is in a foreign namespace.
    pub(super) fn should_process_as_foreign(&self) -> bool {
        let Some(current) = self.current_node() else {
            return false;
        };
        let ns = self.parser_namespace(current);
        ns == Some(Namespace::Svg) || ns == Some(Namespace::MathML)
    }

    /// WHATWG §13.2.6: Full dispatch check including integration points.
    pub(super) fn should_process_as_foreign_for_token(&self, token: &Token) -> bool {
        let Some(current) = self.current_node() else {
            return false;
        };
        let node = self.arena.get(current);
        // A `template` that patches into SVG or MathML stands for the element that its content goes into
        let ns = self.parser_namespace(current);

        // If not in a foreign namespace, never process as foreign.
        if ns != Some(Namespace::Svg) && ns != Some(Namespace::MathML) {
            return false;
        }

        // EOF always goes to the current insertion mode.
        if matches!(token, Token::Eof) {
            return false;
        }

        // MathML text integration point: start tags (except mglyph/malignmark)
        // and character tokens go to the current insertion mode.
        if node.is_mathml_text_integration_point() {
            match token {
                Token::StartTag { tag_name, .. } if tag_name != "mglyph" && tag_name != "malignmark" => {
                    return false;
                }
                Token::Character { .. } => return false,
                _ => {}
            }
        }

        // MathML annotation-xml with <svg> start tag → current insertion mode.
        if ns == Some(Namespace::MathML)
            && node.tag_name() == Some("annotation-xml")
            && matches!(token, Token::StartTag { tag_name, .. } if tag_name == "svg")
        {
            return false;
        }

        // HTML integration point: start tags and character tokens go to
        // the current insertion mode.
        if node.is_html_integration_point() {
            match token {
                Token::StartTag { .. } | Token::Character { .. } => return false,
                _ => {}
            }
        }

        true
    }

    #[allow(clippy::too_many_lines)]
    pub(super) fn process_foreign_content(&mut self, token: Token) {
        match &token {
            Token::Character { ch, span } => {
                if *ch == '\0' {
                    self.insert_character('\u{FFFD}', *span);
                } else {
                    if !ch.is_ascii_whitespace() {
                        self.frameset_ok = false;
                    }
                    self.insert_character(*ch, *span);
                }
            }
            Token::Comment { data, span } => {
                self.insert_comment(data, *span);
            }
            Token::StartTag {
                tag_name,
                attributes,
                span,
                self_closing,
            } => {
                let tag = tag_name.as_str();

                if BREAKOUT_ELEMENTS.contains(&tag) || (tag == "font" && has_font_attrs(attributes)) {
                    // > If target is a template element whose template content namespace is not the HTML
                    // > namespace, then ignore the token and return.
                    if self.exits_into_foreign_content_template() {
                        return;
                    }
                    // Pop until MathML text integration point, HTML integration
                    // point, or HTML namespace element per WHATWG §13.2.6.5.
                    let mut hit_fragment_root = false;
                    while let Some(id) = self.current_node() {
                        let node = self.arena.get(id);
                        if node.namespace() == Some(Namespace::Html)
                            || node.is_mathml_text_integration_point()
                            || node.is_html_integration_point()
                        {
                            break;
                        }
                        if self.is_fragment && self.open_elements.len() <= 1 {
                            hit_fragment_root = true;
                            break;
                        }
                        self.open_elements.pop();
                    }
                    if hit_fragment_root {
                        // Fragment context root is foreign with no integration
                        // point. Process directly in InBody to avoid infinite
                        // re-entry into foreign content.
                        self.process_in_body(token);
                    } else {
                        self.process_token(token);
                    }
                    return;
                }

                let current_ns = self
                    .current_node()
                    .and_then(|id| self.parser_namespace(id))
                    .unwrap_or(Namespace::Html);

                let adjusted_name = if current_ns == Namespace::Svg {
                    adjust_svg_tag_name(tag)
                } else {
                    tag.to_owned()
                };

                let adjusted_attrs = if current_ns == Namespace::Svg {
                    let svg_adjusted = adjust_svg_attributes(attributes);
                    adjust_foreign_attributes(&svg_adjusted)
                } else if current_ns == Namespace::MathML {
                    let math_adjusted = adjust_mathml_attributes(attributes);
                    adjust_foreign_attributes(&math_adjusted)
                } else {
                    adjust_foreign_attributes(attributes)
                };

                self.insert_element_for_token_with_self_closing(
                    &adjusted_name,
                    &adjusted_attrs,
                    *span,
                    current_ns,
                    *self_closing,
                );

                self.self_closing_is_acknowledged = true;
                if *self_closing {
                    self.open_elements.pop();
                }
            }
            Token::EndTag { tag_name, .. } => {
                // > An end tag whose tag name is "br", "p"
                // > […] While the current node is not a MathML text integration point, an HTML integration point, or an
                // > element in the HTML namespace, pop elements from the stack of open elements.
                if matches!(tag_name.as_str(), "br" | "p") {
                    // In a `template` that patches into SVG or MathML they break out of nothing: the Standard ignores
                    // the token, as it does a start tag there
                    if self.exits_into_foreign_content_template() {
                        return;
                    }
                    // Pop until integration point or HTML namespace.
                    let mut hit_fragment_root = false;
                    while let Some(id) = self.current_node() {
                        let node = self.arena.get(id);
                        if node.namespace() == Some(Namespace::Html)
                            || node.is_mathml_text_integration_point()
                            || node.is_html_integration_point()
                        {
                            break;
                        }
                        if self.is_fragment && self.open_elements.len() <= 1 {
                            hit_fragment_root = true;
                            break;
                        }
                        self.open_elements.pop();
                    }
                    // The current node is now an HTML element or an integration point, and the token is
                    // reprocessed by the current insertion mode: through the dispatcher an end tag at an HTML
                    // integration point (`</p>` in `<svg><title>`) would come back here
                    if hit_fragment_root {
                        self.process_in_body(token);
                    } else {
                        self.process_in_current_mode(token);
                    }
                    return;
                }

                // > Loop: If node is the topmost element in the stack of open elements, then return. (fragment case)
                // > If node's tag name, converted to ASCII lowercase, is the same as the tag name of the token, pop
                // > elements from the stack of open elements until node has been popped from the stack, and then return.
                // > Set node to the previous entry in the stack of open elements.
                // > If node is not an element in the HTML namespace, return to the step labeled loop.
                // > Otherwise, process the token according to the rules given in the section corresponding to the
                // > current insertion mode in HTML content.
                for i in (1..self.open_elements.len()).rev() {
                    let Some(node_id) = self.open_elements.get(i) else {
                        continue;
                    };
                    let node = self.arena.get(node_id);
                    // The element of the HTML namespace first: its name closes it only by the rules of HTML content,
                    // which look at the scope (`<div><svg><foreignObject><math></div>`). A `template` that patches
                    // into SVG or MathML is the current node and one of them.
                    //
                    // Not through the dispatcher: the current node is still a foreign element, so the token would come
                    // back here
                    if node.namespace() == Some(Namespace::Html) {
                        self.process_in_current_mode(token);
                        return;
                    }
                    if node.tag_name().is_some_and(|name| name.eq_ignore_ascii_case(tag_name)) {
                        while self.open_elements.len() > i {
                            self.open_elements.pop();
                        }
                        return;
                    }
                }
                // Of the end tags that close nothing here, parse5 gives the error of this one a code
                if tag_name == "template" {
                    self.error("end-tag-without-matching-open-element", &token);
                }
            }
            _ => {}
        }
    }

    pub(super) fn process_svg_start_tag(&mut self, attributes: &[RawAttribute], span: Span) {
        let adjusted = adjust_svg_attributes(attributes);
        let adjusted = adjust_foreign_attributes(&adjusted);
        self.insert_element_for_token("svg", &adjusted, span, Namespace::Svg);
    }

    pub(super) fn process_math_start_tag(&mut self, attributes: &[RawAttribute], span: Span) {
        let adjusted = adjust_mathml_attributes(attributes);
        let adjusted = adjust_foreign_attributes(&adjusted);
        self.insert_element_for_token("math", &adjusted, span, Namespace::MathML);
    }
}

/// Foreign content attribute namespace adjustments per WHATWG §13.2.6.5.
/// These map `xlink:href` → `xlink href`, `xml:lang` → `xml lang`, etc.
const FOREIGN_ATTR_ADJUSTMENTS: &[(&str, &str)] = &[
    ("xlink:actuate", "xlink actuate"),
    ("xlink:arcrole", "xlink arcrole"),
    ("xlink:href", "xlink href"),
    ("xlink:role", "xlink role"),
    ("xlink:show", "xlink show"),
    ("xlink:title", "xlink title"),
    ("xlink:type", "xlink type"),
    ("xml:lang", "xml lang"),
    ("xml:space", "xml space"),
    ("xmlns", "xmlns"),
    ("xmlns:xlink", "xmlns xlink"),
];

fn adjust_svg_attributes(attrs: &[RawAttribute]) -> Vec<RawAttribute> {
    attrs
        .iter()
        .map(|attr| {
            let adjusted_name = SVG_ATTR_ADJUSTMENTS
                .iter()
                .find(|(from, _)| *from == attr.raw_name)
                .map_or_else(|| attr.raw_name.clone(), |(_, to)| (*to).to_owned());
            RawAttribute {
                raw_name: adjusted_name,
                ..attr.clone()
            }
        })
        .collect()
}

fn adjust_mathml_attributes(attrs: &[RawAttribute]) -> Vec<RawAttribute> {
    attrs
        .iter()
        .map(|attr| {
            let adjusted_name = MATHML_ATTR_ADJUSTMENTS
                .iter()
                .find(|(from, _)| *from == attr.raw_name)
                .map_or_else(|| attr.raw_name.clone(), |(_, to)| (*to).to_owned());
            RawAttribute {
                raw_name: adjusted_name,
                ..attr.clone()
            }
        })
        .collect()
}

fn adjust_foreign_attributes(attrs: &[RawAttribute]) -> Vec<RawAttribute> {
    attrs
        .iter()
        .map(|attr| {
            let adjusted_name = FOREIGN_ATTR_ADJUSTMENTS
                .iter()
                .find(|(from, _)| *from == attr.raw_name)
                .map_or_else(|| attr.raw_name.clone(), |(_, to)| (*to).to_owned());
            RawAttribute {
                raw_name: adjusted_name,
                ..attr.clone()
            }
        })
        .collect()
}

/// The name that the tree builder gives an SVG element: the case of a name that is not all lower case is restored
/// (`textpath` is `textPath`), as the table of the rule for a start tag in foreign content says.
///
/// @see <https://html.spec.whatwg.org/multipage/parsing.html#parsing-main-inforeign>
#[must_use]
pub fn adjust_svg_tag_name(name: &str) -> String {
    for &(from, to) in SVG_TAG_ADJUSTMENTS {
        if name == from {
            return to.to_owned();
        }
    }
    name.to_owned()
}

fn has_font_attrs(attributes: &[RawAttribute]) -> bool {
    attributes
        .iter()
        .any(|a| matches!(a.raw_name.as_str(), "color" | "face" | "size"))
}

#[must_use]
pub fn is_mathml_text_integration_point(tag_name: &str) -> bool {
    MATHML_TEXT_INTEGRATION.contains(&tag_name)
}
