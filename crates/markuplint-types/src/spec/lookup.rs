//! Corresponds to `@markuplint/ml-spec/src/utils/`.

use super::attr_specs::get_attr_specs_list;
use super::types::{Attribute, ElementSpec, MLMLSpec};
use std::collections::HashMap;

/// The element that the spec names `name`: the local name, after `svg:` for an element of SVG and `mml:` for one of
/// `MathML`. The names are compared as they are: whether the case of a tag name means anything is for the language to say
/// (`<Button>` of JSX is a component, `<BUTTON>` of HTML is `button`), so the caller gives the local name.
pub fn get_spec<'a>(spec: &'a MLMLSpec, name: &str) -> Option<&'a ElementSpec> {
    spec.specs.iter().find(|s| s.name == name)
}

/// TS `getSpecByTagName`: the element of that local name in that namespace, and no other of the same local name
/// (`<image>` of HTML is not the `image` of SVG, nor `<tr>` in `<math>` the row of a table).
///
/// The HTML parser gives `<svg:circle>` that local name, prefix and all, and no namespace but the one of HTML, so it
/// is not the `circle` of SVG, which the spec writes the same.
///
/// @see <https://html.spec.whatwg.org/multipage/parsing.html#creating-and-inserting-nodes>
pub fn get_spec_by_tag_name<'a>(spec: &'a MLMLSpec, local_name: &str, namespace: &str) -> Option<&'a ElementSpec> {
    let prefix = namespace_to_prefix(namespace);
    if prefix.is_empty() {
        return if local_name.contains(':') {
            None
        } else {
            get_spec(spec, local_name)
        };
    }
    spec.specs.iter().find(|s| {
        s.name
            .strip_prefix(prefix)
            .and_then(|rest| rest.strip_prefix(':'))
            .is_some_and(|name| name == local_name)
    })
}

/// The void elements of the HTML standard, by local name. Port of `@markuplint/ml-spec`
/// `isVoidElement()` (`algorithm/html/is-void-element.ts`), which is a fixed list rather
/// than spec data: an `iframe` has no content in the spec data, yet is not void.
///
/// <https://html.spec.whatwg.org/multipage/syntax.html#void-elements>
#[must_use]
pub fn is_void_element_name(local_name: &str) -> bool {
    matches!(
        local_name,
        "area"
            | "base"
            | "br"
            | "col"
            | "embed"
            | "hr"
            | "img"
            | "input"
            | "link"
            | "meta"
            | "source"
            | "track"
            | "wbr"
    )
}

/// Whether an element uses the "nothing" content model: a void element, `iframe`, `template` or
/// `fencedframe`. Port of `@markuplint/ml-spec` `isNothingContentModel()`
/// (`algorithm/html/is-nothing-content-model.ts`), whose list is written by hand as this one is.
///
/// <https://html.spec.whatwg.org/multipage/dom.html#the-nothing-content-model>
/// <https://wicg.github.io/fenced-frame/#the-fencedframe-element>
/// > Content model: Nothing.
#[must_use]
pub fn is_nothing_content_model_name(local_name: &str) -> bool {
    is_void_element_name(local_name) || matches!(local_name, "iframe" | "template" | "fencedframe")
}

/// Categories are prefixed with `#` (e.g., `"#flow"`, `"#phrasing"`, `"#metadata"`).
pub fn get_content_model_tags<'a>(spec: &'a MLMLSpec, category: &str) -> Option<&'a [String]> {
    spec.def.content_models.get(category).map(std::vec::Vec::as_slice)
}

/// The attributes of an element by name: its own and those of the global categories it enables
/// ([`get_attr_specs_list`], the port of TS `getAttrSpecs`). Empty when the spec has no such element.
#[must_use]
pub fn get_attr_specs(spec: &MLMLSpec, element_name: &str) -> HashMap<String, Attribute> {
    let Some(list) = get_attr_specs_list(spec, element_name) else {
        return HashMap::new();
    };
    list.iter()
        .filter_map(|attr| Some((attr.name.clone()?, attr.clone())))
        .collect()
}

fn namespace_to_prefix(namespace: &str) -> &str {
    match namespace {
        "http://www.w3.org/2000/svg" => "svg",
        // The spec names MathML elements with the `mml:` prefix (`mml:annotation`).
        "http://www.w3.org/1998/Math/MathML" => "mml",
        _ => "",
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::spec::load_spec;

    fn html_spec() -> MLMLSpec {
        let json = include_str!("../../../../packages/@markuplint/html-spec/index.json");
        load_spec(json).unwrap()
    }

    #[test]
    fn get_spec_by_tag_name_uses_the_mml_prefix_for_mathml() {
        let spec = html_spec();
        let found = get_spec_by_tag_name(&spec, "annotation", "http://www.w3.org/1998/Math/MathML");
        assert_eq!(found.map(|el| el.name.as_str()), Some("mml:annotation"));
    }

    #[test]
    fn get_spec_by_tag_name_does_not_leave_the_namespace() {
        let spec = html_spec();
        let html = "http://www.w3.org/1999/xhtml";
        let math = "http://www.w3.org/1998/Math/MathML";
        assert!(get_spec_by_tag_name(&spec, "image", html).is_none());
        assert!(get_spec_by_tag_name(&spec, "tr", math).is_none());
        assert!(get_spec_by_tag_name(&spec, "tr", html).is_some());
        assert!(get_spec_by_tag_name(&spec, "svg:image", html).is_none());
    }

    // --- get_spec ---

    #[test]
    fn get_spec_finds_div() {
        let spec = html_spec();
        let div = get_spec(&spec, "div");
        assert!(div.is_some());
        assert_eq!(div.unwrap().name, "div");
    }

    #[test]
    fn get_spec_compares_the_name_as_it_is() {
        let spec = html_spec();
        assert!(get_spec(&spec, "DIV").is_none());
        assert!(get_spec(&spec, "Div").is_none());
    }

    #[test]
    fn get_spec_finds_svg_prefixed() {
        let spec = html_spec();
        let svg = get_spec(&spec, "svg:svg");
        assert!(svg.is_some());
    }

    #[test]
    fn get_spec_nonexistent() {
        let spec = html_spec();
        assert!(get_spec(&spec, "nonexistent-element").is_none());
    }

    // --- get_spec_by_tag_name ---

    #[test]
    fn get_spec_by_tag_name_with_svg_namespace() {
        let spec = html_spec();
        let svg = get_spec_by_tag_name(&spec, "svg", "http://www.w3.org/2000/svg");
        assert!(svg.is_some());
        assert_eq!(svg.unwrap().name, "svg:svg");
    }

    #[test]
    fn get_spec_by_tag_name_with_html_namespace() {
        let spec = html_spec();
        let div = get_spec_by_tag_name(&spec, "div", "http://www.w3.org/1999/xhtml");
        assert!(div.is_some());
        assert_eq!(div.unwrap().name, "div");
    }

    // --- is_nothing_content_model_name ---

    #[test]
    fn nothing_content_model_names() {
        for name in ["br", "img", "input", "iframe", "template", "fencedframe"] {
            assert!(is_nothing_content_model_name(name), "{name} should be nothing");
        }
        for name in ["div", "p", "textarea", "video", "svg", ""] {
            assert!(!is_nothing_content_model_name(name), "{name} should not be nothing");
        }
    }

    // --- get_content_model_tags ---

    #[test]
    fn content_model_flow() {
        let spec = html_spec();
        let flow = get_content_model_tags(&spec, "#flow");
        assert!(flow.is_some());
        let tags = flow.unwrap();
        assert!(tags.contains(&"div".to_string()));
        assert!(tags.contains(&"p".to_string()));
    }

    #[test]
    fn content_model_metadata() {
        let spec = html_spec();
        let metadata = get_content_model_tags(&spec, "#metadata");
        assert!(metadata.is_some());
        let tags = metadata.unwrap();
        assert!(tags.contains(&"link".to_string()));
        assert!(tags.contains(&"meta".to_string()));
    }

    #[test]
    fn content_model_nonexistent() {
        let spec = html_spec();
        assert!(get_content_model_tags(&spec, "#nonexistent").is_none());
    }

    // --- get_attr_specs ---

    #[test]
    fn attr_specs_for_input() {
        let spec = html_spec();
        let attrs = get_attr_specs(&spec, "input");
        assert!(attrs.contains_key("type"), "input should have 'type' attr");
        assert!(attrs.contains_key("name"), "input should have 'name' attr");
        assert!(attrs.contains_key("value"), "input should have 'value' attr");
    }

    #[test]
    fn attr_specs_for_a() {
        let spec = html_spec();
        let attrs = get_attr_specs(&spec, "a");
        assert!(attrs.contains_key("href"), "a should have 'href' attr");
        assert!(attrs.contains_key("target"), "a should have 'target' attr");
    }

    #[test]
    fn attr_specs_for_nonexistent() {
        let spec = html_spec();
        let attrs = get_attr_specs(&spec, "nonexistent");
        assert!(attrs.is_empty());
    }

    // --- Edge cases ---

    #[test]
    fn empty_name_returns_none() {
        let spec = html_spec();
        assert!(get_spec(&spec, "").is_none());
        assert!(get_attr_specs(&spec, "").is_empty());
    }
}
