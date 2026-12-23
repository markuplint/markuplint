//! The names that the HTML parser gives the elements of the foreign namespaces, which the parser of this workspace and
//! the DOM of a document that another parser read (`markuplint_dom::tree`) both need.

/// The names of SVG elements that are not all lower case, after the lower-cased name of each: the table of the rule
/// for a start tag in foreign content.
///
/// @see <https://html.spec.whatwg.org/multipage/parsing.html#parsing-main-inforeign>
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

/// The name that the tree builder gives an SVG element: the case of a name that is not all lower case is restored
/// (`textpath` is `textPath`), as the table of the rule for a start tag in foreign content says.
///
/// @see <https://html.spec.whatwg.org/multipage/parsing.html#parsing-main-inforeign>
#[must_use]
pub fn adjust_svg_tag_name(lower_case_name: &str) -> &str {
    SVG_TAG_ADJUSTMENTS
        .iter()
        .find(|(from, _)| *from == lower_case_name)
        .map_or(lower_case_name, |(_, to)| to)
}
