//! The namespace that an element gets from where it is: the Rust counterpart of `getChildNamespace` of
//! `@markuplint/parser-utils` (`packages/@markuplint/parser-utils/src/get-namespace.ts`).
//!
//! The HTML parser of this workspace follows the tree construction itself. This is for an element whose place is not the
//! one that it is parsed in: what a pretender makes of a component, and what is written inside the component.

use crate::mlast::{IntegrationPoints, NamespaceURI};

/// The element that another one is a child of. The names are compared without regard to case, as a parser that keeps the
/// name as written means the same element.
#[derive(Debug, Clone, Copy)]
pub struct NamespaceParent<'a> {
    pub namespace: &'a NamespaceURI,
    /// `None` for what is no element (a component), which is no integration point whatever its name is.
    pub name: Option<&'a str>,
    /// The value of its `encoding` attribute, which decides whether an `annotation-xml` is an integration point.
    pub encoding: Option<&'a str>,
}

/// The HTML integration points of SVG.
const SVG_HTML_INTEGRATION_POINTS: [&str; 3] = ["foreignobject", "desc", "title"];

const MATHML_TEXT_INTEGRATION_POINTS: [&str; 5] = ["mi", "mo", "mn", "ms", "mtext"];

/// The namespace of a child named `name` of `parent`. With no name, it is the one that `parent` gives any element.
///
/// > If the adjusted current node is a `MathML` text integration point and the token is a start tag whose tag name is
/// > neither "mglyph" nor "malignmark"
///
/// > If the adjusted current node is a `MathML` annotation-xml element and the token is a start tag whose tag name is
/// > "svg"
///
/// > If the adjusted current node is an HTML integration point and the token is a start tag
///
/// - <https://html.spec.whatwg.org/multipage/parsing.html#tree-construction-dispatcher>
/// - <https://html.spec.whatwg.org/multipage/parsing.html#mathml-text-integration-point>
/// - <https://html.spec.whatwg.org/multipage/parsing.html#html-integration-point>
#[must_use]
pub fn get_child_namespace(
    name: Option<&str>,
    parent: NamespaceParent<'_>,
    integration_points: IntegrationPoints,
) -> NamespaceURI {
    let is_named = |expected: &str| name.is_some_and(|name| name.eq_ignore_ascii_case(expected));
    let parent_is_one_of = |names: &[&str]| {
        parent
            .name
            .is_some_and(|name| names.iter().any(|point| name.eq_ignore_ascii_case(point)))
    };
    let enters_html = match (integration_points, parent.namespace) {
        // The name as the code writes it
        (IntegrationPoints::ForeignObject, NamespaceURI::SVG) => parent.name == Some("foreignObject"),
        (IntegrationPoints::Html, NamespaceURI::SVG) => parent_is_one_of(&SVG_HTML_INTEGRATION_POINTS),
        (IntegrationPoints::Html, NamespaceURI::MathML) => {
            if parent_is_one_of(&["annotation-xml"]) {
                if is_named("svg") {
                    return NamespaceURI::SVG;
                }
                parent.encoding.is_some_and(is_html_encoding)
            } else {
                parent_is_one_of(&MATHML_TEXT_INTEGRATION_POINTS) && !is_named("mglyph") && !is_named("malignmark")
            }
        }
        _ => false,
    };
    let namespace = if enters_html {
        &NamespaceURI::XHTML
    } else {
        parent.namespace
    };
    match namespace {
        NamespaceURI::XHTML if is_named("svg") => NamespaceURI::SVG,
        NamespaceURI::XHTML if is_named("math") => NamespaceURI::MathML,
        _ => namespace.clone(),
    }
}

/// > A `MathML` annotation-xml element whose start tag token had an attribute with the name "encoding" whose value was an
/// > ASCII case-insensitive match for "text/html"
///
/// and the same for "application/xhtml+xml".
fn is_html_encoding(encoding: &str) -> bool {
    encoding.eq_ignore_ascii_case("text/html") || encoding.eq_ignore_ascii_case("application/xhtml+xml")
}

#[cfg(test)]
mod tests {
    use super::*;

    fn child(name: Option<&str>, namespace: &NamespaceURI, parent: &str, encoding: Option<&str>) -> NamespaceURI {
        let parent = NamespaceParent {
            namespace,
            name: Some(parent),
            encoding,
        };
        get_child_namespace(name, parent, IntegrationPoints::Html)
    }

    #[test]
    fn v6_child_namespace_of_svg() {
        let svg = &NamespaceURI::SVG;
        assert_eq!(child(Some("path"), svg, "g", None), NamespaceURI::SVG);
        for point in ["foreignObject", "foreignobject", "desc", "title"] {
            assert_eq!(child(Some("p"), svg, point, None), NamespaceURI::XHTML, "{point}");
            assert_eq!(child(Some("svg"), svg, point, None), NamespaceURI::SVG, "{point}");
            assert_eq!(child(None, svg, point, None), NamespaceURI::XHTML, "{point}");
        }
    }

    #[test]
    fn v6_child_namespace_of_mathml() {
        let math = &NamespaceURI::MathML;
        assert_eq!(child(Some("mi"), math, "mrow", None), NamespaceURI::MathML);
        assert_eq!(child(Some("b"), math, "mi", None), NamespaceURI::XHTML);
        assert_eq!(child(Some("mglyph"), math, "mi", None), NamespaceURI::MathML);
        assert_eq!(child(Some("malignmark"), math, "mtext", None), NamespaceURI::MathML);
        assert_eq!(child(Some("svg"), math, "annotation-xml", None), NamespaceURI::SVG);
        assert_eq!(child(Some("p"), math, "annotation-xml", None), NamespaceURI::MathML);
        assert_eq!(
            child(Some("p"), math, "annotation-xml", Some("Text/HTML")),
            NamespaceURI::XHTML
        );
        assert_eq!(
            child(Some("p"), math, "annotation-xml", Some("application/xhtml+xml")),
            NamespaceURI::XHTML
        );
        assert_eq!(
            child(Some("p"), math, "annotation-xml", Some("application/mathml+xml")),
            NamespaceURI::MathML
        );
    }

    #[test]
    fn v6_child_namespace_of_html() {
        let html = &NamespaceURI::XHTML;
        assert_eq!(child(Some("SVG"), html, "div", None), NamespaceURI::SVG);
        assert_eq!(child(Some("math"), html, "div", None), NamespaceURI::MathML);
        assert_eq!(child(None, html, "title", None), NamespaceURI::XHTML);
    }

    #[test]
    fn v6_child_namespace_where_only_foreign_object_is_an_integration_point() {
        let child = |name: &str, namespace: &NamespaceURI, parent: &str| {
            let parent = NamespaceParent {
                namespace,
                name: Some(parent),
                encoding: Some("text/html"),
            };
            get_child_namespace(Some(name), parent, IntegrationPoints::ForeignObject)
        };
        assert_eq!(child("p", &NamespaceURI::SVG, "foreignObject"), NamespaceURI::XHTML);
        assert_eq!(child("p", &NamespaceURI::SVG, "foreignobject"), NamespaceURI::SVG);
        assert_eq!(child("p", &NamespaceURI::SVG, "desc"), NamespaceURI::SVG);
        assert_eq!(child("p", &NamespaceURI::MathML, "mi"), NamespaceURI::MathML);
        assert_eq!(
            child("svg", &NamespaceURI::MathML, "annotation-xml"),
            NamespaceURI::MathML
        );
    }

    #[test]
    fn v6_child_namespace_of_what_has_no_name() {
        let parent = NamespaceParent {
            namespace: &NamespaceURI::SVG,
            name: None,
            encoding: None,
        };
        assert_eq!(
            get_child_namespace(Some("p"), parent, IntegrationPoints::Html),
            NamespaceURI::SVG
        );
    }
}
