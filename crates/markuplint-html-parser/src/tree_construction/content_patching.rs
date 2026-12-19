//! Content patching of a `template` that patches a range (`<template for>`): port of `content-patching.ts` of
//! `@markuplint/html-parser` (dev 8542de73b).
//!
//! The tree keeps the `template` element and its content as the tree construction builds them (the content stays in
//! the `template`, as the AST and the rules read it); what changes is the namespace that the content is read in:
//!
//! - at the start tag of a `template` that has a `for` attribute, the markers that it patches are found, with the
//!   namespace of their parent (`template content namespace`);
//! - when that is not the HTML namespace, the content is read by the rules for parsing tokens in foreign content, with
//!   the `template` standing for the element that the content is inserted into (the adjusted current node's parser
//!   namespace is the content namespace), and the insertion mode that the `template` pushes is "in body".
//!
//! A `template` that patches takes the markers it patches: its `<?start?>` and `<?end?>`, or `<?marker?>`, and the
//! nodes between them, are not found by a `template` after it. A `template` in the content of a `template` that
//! patches does not patch.
//!
//! Known limitations, as in TS: a customized built-in `template` (`is`) is patched as any other, as its definition is
//! in a script that is not run; a start tag that breaks out of foreign content in the content of a `template` that
//! patches into SVG or `MathML` is ignored, as the Standard says, so no rule sees it. The markers are looked for in the
//! content of a `template` that patches where the `template` is in the tree (TS looks there at its start marker,
//! where the Standard inserts the content).
//!
//! > Let mode be "in template" if namespace is the HTML namespace; otherwise "in body".
//!
//! > If target is a template element whose template content namespace is not the HTML namespace, then ignore the
//! > token and return.
//!
//! @see <https://html.spec.whatwg.org/multipage/scripting.html#the-template-element>
//! @see <https://html.spec.whatwg.org/multipage/parsing.html#parsing-main-inhead>
//! @see <https://html.spec.whatwg.org/multipage/parsing.html#parsing-main-inforeign>

use super::TreeBuilder;
use super::insertion_mode::InsertionMode;
use crate::input::Span;
use crate::processing_instruction::{ProcessingInstruction, read_processing_instruction};
use crate::tokenizer::token::RawAttribute;
use crate::tree::node::{Namespace, NodeId, NodeKind};

impl TreeBuilder<'_> {
    /// The start tag of a `template` in "in head": the element is inserted, and its content namespace decides the
    /// insertion mode that it pushes.
    pub(super) fn insert_template_element(&mut self, tag_name: &str, attributes: &[RawAttribute], span: Span) {
        // > Nested patching is not supported
        let nested = self
            .current_node()
            .is_some_and(|current| self.patching.contains(&current));
        let template = self.insert_html_element(tag_name, attributes, span);
        self.active_formatting.push_marker();
        self.frameset_ok = false;
        let namespace = if nested {
            None
        } else {
            self.prepare_content_patching(template)
        };
        let mode = match namespace {
            Some(namespace) if namespace != Namespace::Html => {
                self.content_namespaces.insert(template, namespace);
                InsertionMode::InBody
            }
            _ => InsertionMode::InTemplate,
        };
        self.mode = mode;
        self.template_insertion_modes.push(mode);
    }

    /// The parser namespace of a node: the content namespace of a `template` that patches into SVG or `MathML`, else
    /// the namespace of the element.
    pub(super) fn parser_namespace(&self, id: NodeId) -> Option<Namespace> {
        self.content_namespaces
            .get(&id)
            .copied()
            .or_else(|| self.arena.get(id).namespace())
    }

    /// Whether `id` is a `template` whose content namespace is not the HTML namespace.
    pub(super) fn is_foreign_content_template(&self, id: NodeId) -> bool {
        self.content_namespaces.contains_key(&id)
    }

    /// Whether the element that a tag breaks out of foreign content into is a `template` whose content namespace is
    /// not HTML:
    ///
    /// > Let target be the last element in the stack of open elements that is a `MathML` text integration point, an
    /// > HTML integration point, or an element in the HTML namespace.
    pub(super) fn exits_into_foreign_content_template(&self) -> bool {
        for &id in self.open_elements.iter_top_to_bottom() {
            let node = self.arena.get(id);
            if node.namespace() == Some(Namespace::Html)
                || node.is_mathml_text_integration_point()
                || node.is_html_integration_point()
            {
                return self.is_foreign_content_template(id);
            }
        }
        false
    }

    /// TS `#prepareContentPatching`: finds the markers of the `for` of `template`, and the namespace of their parent.
    /// It takes the markers (and what is between them) when it succeeds.
    ///
    /// > If markerName is the empty string, then return false.
    ///
    /// > Let patchTarget be start's parent.
    ///
    /// > If patchTarget is a `MathML` annotation-xml element or a `MathML` text integration point, then return false.
    ///
    /// > Let targetNamespace be the result of resolving a parser context namespace given patchTarget.
    fn prepare_content_patching(&mut self, template: NodeId) -> Option<Namespace> {
        let name = self
            .arena
            .get(template)
            .attribute_value("for")
            .filter(|name| !name.is_empty())?
            .to_owned();
        let mut scope = self.arena.get(template).parent?;
        if self.arena.get(scope).is_html_element("body")
            && self.open_elements.contains(scope)
            && let Some(parent) = self.arena.get(scope).parent
            && matches!(self.arena.get(parent).kind, NodeKind::Element { .. })
        {
            scope = parent;
        }
        let (start, end) = self.find_markers(scope, &name)?;
        let target = self.arena.get(start).parent;
        if let Some(target) = target {
            let node = self.arena.get(target);
            if node.namespace() == Some(Namespace::MathML)
                && matches!(
                    node.tag_name(),
                    Some("annotation-xml" | "mi" | "mo" | "mn" | "ms" | "mtext")
                )
            {
                return None;
            }
        }
        self.take(start, end);
        self.patching.insert(template);
        self.patched_at.insert(start, template);
        Some(self.parser_context_namespace(target))
    }

    /// TS `#findMarkers`: the first marker in tree order that is named so (`<?marker?>` is both of its ends).
    fn find_markers(&self, scope: NodeId, name: &str) -> Option<(NodeId, Option<NodeId>)> {
        for &child in &self.arena.get(scope).children {
            let instruction = if self.taken.contains(&child) {
                None
            } else {
                self.instruction_of(child)
            };
            if let Some(instruction) = instruction
                && instruction.attributes.get("name").is_some_and(|n| n == name)
            {
                match instruction.target.as_str() {
                    "marker" => return Some((child, Some(child))),
                    "start" => return Some((child, self.find_end(child))),
                    _ => {}
                }
            }
            // The content of a `template` that patches nothing is in no tree that the markers are looked for in
            let node = self.arena.get(child);
            if node.is_html_element("template") && !self.patching.contains(&child) {
                continue;
            }
            if let Some(found) = self.find_markers(child, name) {
                return Some(found);
            }
        }
        None
    }

    /// TS `#findEnd`: the `<?end?>` that closes `start` among its siblings, or `None` (the range is to the end of
    /// the parent).
    fn find_end(&self, start: NodeId) -> Option<NodeId> {
        let parent = self.arena.get(start).parent?;
        let siblings = &self.arena.get(parent).children;
        let from = siblings.iter().position(|&id| id == start)?;
        let mut nesting_level = 0_usize;
        for &sibling in &siblings[from + 1..] {
            if self.taken.contains(&sibling) {
                continue;
            }
            match self.instruction_of(sibling).map(|pi| pi.target) {
                Some(target) if target == "start" => nesting_level += 1,
                Some(target) if target == "end" => {
                    if nesting_level == 0 {
                        return Some(sibling);
                    }
                    nesting_level -= 1;
                }
                _ => {}
            }
        }
        None
    }

    /// TS `#take`: the range from `start` to `end` (to the end of the parent when `None`), with what is in it, is
    /// not found by a later `template`.
    fn take(&mut self, start: NodeId, end: Option<NodeId>) {
        let Some(parent) = self.arena.get(start).parent else {
            return;
        };
        let siblings = self.arena.get(parent).children.clone();
        let Some(from) = siblings.iter().position(|&id| id == start) else {
            return;
        };
        for &node in &siblings[from..] {
            self.take_with_descendants(node);
            if Some(node) == end {
                break;
            }
        }
    }

    fn take_with_descendants(&mut self, node: NodeId) {
        self.taken.insert(node);
        for child in self.arena.get(node).children.clone() {
            self.take_with_descendants(child);
        }
        // The content that a `template` patches at this marker
        if let Some(&template) = self.patched_at.get(&node) {
            for child in self.arena.get(template).children.clone() {
                self.take_with_descendants(child);
            }
        }
    }

    /// The processing instruction that a comment is, read from its source.
    fn instruction_of(&self, node: NodeId) -> Option<ProcessingInstruction> {
        let node = self.arena.get(node);
        if !matches!(node.kind, NodeKind::Comment { .. }) {
            return None;
        }
        let raw = self.source.get(node.span.start.offset..node.span.end.offset)?;
        read_processing_instruction(raw)
    }

    /// TS `#parserContextNamespace`: resolving a parser context namespace given the parent of the start marker.
    ///
    /// > If node is not an Element node, then return the HTML namespace.
    ///
    /// > If node is a template element, then return node's template content namespace.
    ///
    /// > If node is an HTML integration point, then return the HTML namespace.
    ///
    /// > If node's namespace is the SVG namespace or the `MathML` namespace, then return node's namespace.
    fn parser_context_namespace(&self, node: Option<NodeId>) -> Namespace {
        let Some(id) = node else {
            return Namespace::Html;
        };
        let element = self.arena.get(id);
        if !matches!(element.kind, NodeKind::Element { .. }) {
            return Namespace::Html;
        }
        if element.is_html_element("template") {
            return self.content_namespaces.get(&id).copied().unwrap_or(Namespace::Html);
        }
        if element.is_html_integration_point() {
            return Namespace::Html;
        }
        match element.namespace() {
            Some(namespace @ (Namespace::Svg | Namespace::MathML)) => namespace,
            _ => Namespace::Html,
        }
    }
}

/// Mirrors of `packages/@markuplint/html-parser/src/content-patching.spec.ts` (TS test names in each `TS:` line).
#[cfg(test)]
mod tests {
    use crate::tree::Arena;
    use crate::tree::node::{Namespace, NodeId, NodeKind};

    fn collect(arena: &Arena, id: NodeId, depth: usize, out: &mut Vec<(String, Namespace, usize)>) {
        for &child in &arena.get(id).children {
            let node = arena.get(child);
            let mut next = depth;
            if let NodeKind::Element {
                tag_name, namespace, ..
            } = &node.kind
                && !node.is_implicit
            {
                out.push((tag_name.clone(), *namespace, depth));
                next = depth + 1;
            }
            collect(arena, child, next, out);
        }
    }

    fn tree(code: &str) -> Vec<(String, Namespace, usize)> {
        let arena = crate::parse(code);
        let mut out = Vec::new();
        collect(&arena, arena.document_id(), 0, &mut out);
        out
    }

    /// Every element of the source in tree order: its name and its namespace.
    fn elements(code: &str) -> Vec<String> {
        tree(code)
            .into_iter()
            .map(|(name, ns, _)| {
                let ns = match ns {
                    Namespace::Html => "html",
                    Namespace::Svg => "svg",
                    Namespace::MathML => "mathml",
                };
                format!("{name} {ns}")
            })
            .collect()
    }

    fn circle(code: &str) -> String {
        elements(code)
            .into_iter()
            .find(|e| e.starts_with("circle"))
            .unwrap_or_default()
    }

    /// TS: an <?start?>…<?end?> range / a <?marker?> of an svg element / of a math element / the instruction that ends
    /// with > alone / to any depth
    #[test]
    fn v6_content_patching_namespace() {
        let expected = ["svg svg", "template html", "circle svg"];
        assert_eq!(
            elements(r#"<svg><?start name="x"?><?end?></svg><template for="x"><circle></circle></template>"#),
            expected
        );
        assert_eq!(
            elements(r#"<svg><?marker name="x"?></svg><template for="x"><circle></circle></template>"#),
            expected
        );
        assert_eq!(
            elements(r#"<svg><?start name="x"><?end></svg><template for="x"><circle></circle></template>"#),
            expected
        );
        assert_eq!(
            elements(r#"<math><?marker name="x"?></math><template for="x"><mi></mi><mo></mo></template>"#),
            ["math mathml", "template html", "mi mathml", "mo mathml"]
        );
        assert_eq!(
            elements(r#"<svg><?marker name="x"?></svg><template for="x"><g><g><circle></circle></g></g></template>"#),
            ["svg svg", "template html", "g svg", "g svg", "circle svg"]
        );
        // TS: a template with `is` is patched as any other
        assert_eq!(
            elements(r#"<svg><?marker name="x"?></svg><template for="x" is="x-a"><circle></circle></template>"#),
            expected
        );
    }

    /// TS: the content is not patched into an html element / … : the content stays HTML / the target is … : the
    /// content is not patched into it and stays HTML
    #[test]
    fn v6_content_patching_stays_html() {
        for code in [
            r#"<p><?marker name="x"?></p><template for="x"><circle></circle></template>"#,
            r#"<svg><?marker name="other"?></svg><template for="x"><circle></circle></template>"#,
            r#"<svg><?marker name=""?></svg><template for=""><circle></circle></template>"#,
            r#"<svg><?marker name="x"?></svg><template><circle></circle></template>"#,
            r#"<svg></svg><template for="x"><circle></circle></template>"#,
            r#"<template for="x"><circle></circle></template><svg><?marker name="x"?></svg>"#,
            r#"<svg><!--?marker name="x"?--></svg><template for="x"><circle></circle></template>"#,
            r#"<svg><?xml name="x"?></svg><template for="x"><circle></circle></template>"#,
            r#"<svg><?marker?></svg><template for="x"><circle></circle></template>"#,
            r#"<svg><?start name="y"?></svg><template for="x"><circle></circle></template>"#,
            r#"<math><annotation-xml><?marker name="x"?></annotation-xml></math><template for="x"><circle></circle></template>"#,
            r#"<math><mi><?marker name="x"?></mi></math><template for="x"><circle></circle></template>"#,
            r#"<math><mtext><?marker name="x"?></mtext></math><template for="x"><circle></circle></template>"#,
            r#"<svg><foreignObject><?marker name="x"?></foreignObject></svg><template for="x"><circle></circle></template>"#,
            r#"<svg><desc><?marker name="x"?></desc></svg><template for="x"><circle></circle></template>"#,
            r#"<math><annotation-xml encoding="text/html"><?marker name="x"?></annotation-xml></math><template for="x"><circle></circle></template>"#,
            // TS: the markers are looked for in the parent of the template: one outside of it is not found
            r#"<svg><?marker name="x"?></svg><div><template for="x"><circle></circle></template></div>"#,
        ] {
            assert_eq!(circle(code), "circle html", "{code}");
        }
    }

    /// TS: the second template of a name finds no instruction / a range takes the instructions in it too / a start
    /// that nests another start ends at its own end / a start with no end ranges to the end of its parent / nested
    /// patching / the content is in the tree where the markers are / an instruction in the content that a range takes
    /// is taken with it / a template in body finds a marker in head
    #[test]
    fn v6_content_patching_takes_markers() {
        assert_eq!(
            elements(
                r#"<svg><?marker name="x"?></svg><template for="x"><circle></circle></template><template for="x"><circle></circle></template>"#
            ),
            ["svg svg", "template html", "circle svg", "template html", "circle html"]
        );
        assert_eq!(
            elements(
                r#"<svg><?start name="x"?><g><?marker name="y"?></g><?end?></svg><template for="x"><circle></circle></template><template for="y"><rect></rect></template>"#
            ),
            [
                "svg svg",
                "g svg",
                "template html",
                "circle svg",
                "template html",
                "rect html"
            ]
        );
        assert_eq!(
            elements(
                r#"<svg><?start name="x"?><?start name="y"?><?end?><?end?><?start name="z"?></svg><template for="z"><circle></circle></template>"#
            ),
            ["svg svg", "template html", "circle svg"]
        );
        assert_eq!(
            elements(r#"<svg><?start name="x"?><g></g></svg><template for="x"><circle></circle></template>"#),
            ["svg svg", "g svg", "template html", "circle svg"]
        );
        assert_eq!(
            circle(
                r#"<svg><?marker name="x"?><?marker name="y"?></svg><template for="x"><template for="y"><circle></circle></template></template>"#
            ),
            "circle svg"
        );
        assert_eq!(
            elements(
                r#"<svg><?marker name="a"?></svg><template for="a"><g><?marker name="b"?></g></template><template for="b"><circle></circle></template>"#
            ),
            ["svg svg", "template html", "g svg", "template html", "circle svg"]
        );
        assert_eq!(
            elements(
                r#"<svg><?marker name="a"?></svg><template for="a"><?marker name="b"?></template><template for="b"><circle></circle></template>"#
            ),
            ["svg svg", "template html", "template html", "circle svg"]
        );
        assert_eq!(
            elements(
                r#"<p><?marker name="a"?></p><template for="a"><?marker name="b"?></template><template for="b"><circle></circle></template>"#
            ),
            ["p html", "template html", "template html", "circle html"]
        );
        assert_eq!(
            elements(r#"<template><?marker name="b"?></template><template for="b"><circle></circle></template>"#),
            ["template html", "template html", "circle html"]
        );
        assert_eq!(
            elements(concat!(
                r#"<svg><?start name="a"?><?marker name="m"?><?end?></svg>"#,
                r#"<template for="m"><g><?marker name="b"?></g></template>"#,
                r#"<template for="a"><rect></rect></template>"#,
                r#"<template for="b"><circle></circle></template>"#,
            )),
            [
                "svg svg",
                "template html",
                "g svg",
                "template html",
                "rect svg",
                "template html",
                "circle html"
            ]
        );
        let circles: Vec<String> = elements(concat!(
            r#"<!DOCTYPE html><head><?marker name="x"?></head><body><svg><?marker name="x"?></svg>"#,
            r#"<template for="x"><circle></circle></template><template for="x"><circle></circle></template></body>"#,
        ))
        .into_iter()
        .filter(|e| e.starts_with("circle"))
        .collect();
        assert_eq!(circles, ["circle html", "circle svg"]);
    }

    /// TS: a template that patches nothing has the namespaces of the markup in place / a template inside an svg
    /// element / an element that is left open at the end of the content / the elements of the content are in the
    /// template / the content after the template is HTML again / a template that the end of the source leaves open
    #[test]
    fn v6_content_patching_tree() {
        assert_eq!(
            elements("<template><math><mi>x</mi></math></template>"),
            ["template html", "math mathml", "mi mathml"]
        );
        assert_eq!(
            elements("<svg><template><circle></circle></template></svg>"),
            ["svg svg", "template svg", "circle svg"]
        );
        assert_eq!(
            elements(r#"<svg><?marker name="x"?></svg><template for="x"><g></template><circle></circle>"#),
            ["svg svg", "template html", "g svg", "circle html"]
        );
        let depths: Vec<(String, usize)> = tree(
            r#"<svg><?marker name="x"?></svg><template for="x"><g><circle></circle></g><rect/></template><p></p>"#,
        )
        .into_iter()
        .map(|(name, _, depth)| (name, depth))
        .collect();
        let expected: Vec<(String, usize)> = [
            ("svg", 0),
            ("template", 0),
            ("g", 1),
            ("circle", 2),
            ("rect", 1),
            ("p", 0),
        ]
        .into_iter()
        .map(|(n, d)| (n.to_owned(), d))
        .collect();
        assert_eq!(depths, expected);
        assert_eq!(
            elements(
                r#"<svg><?marker name="x"?></svg><template for="x"><circle></circle></template><p></p><svg></svg>"#
            ),
            ["svg svg", "template html", "circle svg", "p html", "svg svg"]
        );
        assert_eq!(
            elements(r#"<svg><?marker name="x"?></svg><template for="x"><g><circle></circle>"#),
            ["svg svg", "template html", "g svg", "circle svg"]
        );
    }

    /// TS: the same tree as the markup written in place (SVG and `MathML`)
    #[test]
    fn v6_content_patching_same_tree_as_in_place() {
        for (root, markup) in [
            ("svg", r#"<circle r="1"></circle>"#),
            ("svg", r#"<circle r="1"/><rect></rect>"#),
            ("svg", "<g><circle/><title>t</title></g>"),
            ("svg", "<text>a<tspan>b</tspan>c</text>"),
            ("svg", "<foreignObject><p>x</p><div></div></foreignObject>"),
            (
                "svg",
                "<foreignObject><table><tr><td></td></tr></table></foreignObject>",
            ),
            ("svg", "<desc><div>x</div></desc>"),
            ("svg", "<template><circle></circle></template>"),
            ("svg", "<style>a <g></g> b</style>"),
            ("svg", "<script>a <g></g> b</script>"),
            ("svg", "<a><circle></circle></a>"),
            ("svg", "<clippath><path></path></clippath>"),
            ("svg", "<foreignobject><div></div></foreignobject>"),
            ("math", "<mi>x</mi><mo>+</mo><mn>1</mn>"),
            ("math", "<mrow><mi>x</mi></mrow>"),
            ("math", "<mi><span>x</span></mi>"),
            ("math", "<mtext><div></div></mtext>"),
            (
                "math",
                r#"<annotation-xml encoding="text/html"><div></div></annotation-xml>"#,
            ),
            (
                "math",
                "<semantics><annotation-xml><svg><rect></rect></svg></annotation-xml></semantics>",
            ),
        ] {
            let in_place = elements(&format!("<{root}>{markup}</{root}>"));
            let patched = elements(&format!(
                r#"<{root}><?marker name="x"?></{root}><template for="x">{markup}</template>"#
            ));
            let mut expected = vec![in_place[0].clone(), "template html".to_owned()];
            expected.extend_from_slice(&in_place[1..]);
            assert_eq!(patched, expected, "{markup}");
        }
    }

    /// TS: a tag that breaks out of foreign content is ignored: the template stands for the element that it patches
    #[test]
    fn v6_content_patching_breakout_ignored() {
        for (markup, expected) in [
            ("<div></div><circle></circle>", &["circle svg"][..]),
            ("<g><div>x</div><circle></circle></g>", &["g svg", "circle svg"][..]),
            ("<g><p>x</p></g>", &["g svg"][..]),
            ("<g></br></g>", &["g svg"][..]),
            (
                r#"<g><font size="1"></font><circle></circle></g>"#,
                &["g svg", "circle svg"][..],
            ),
        ] {
            let mut full = vec!["svg svg".to_owned(), "template html".to_owned()];
            full.extend(expected.iter().map(|s| (*s).to_owned()));
            assert_eq!(
                elements(&format!(
                    r#"<svg><?marker name="x"?></svg><template for="x">{markup}</template>"#
                )),
                full,
                "{markup}"
            );
        }
        assert_eq!(
            elements(
                r#"<math><?marker name="x"?></math><template for="x"><mrow><div>x</div><mi></mi></mrow></template>"#
            ),
            ["math mathml", "template html", "mrow mathml", "mi mathml"]
        );
        assert_eq!(
            elements("<template><g><div>x</div></g></template>"),
            ["template html", "g html", "div html"]
        );
    }

    /// TS: a CDATA section in the content is not a parse error: it is foreign content (its data is text) / the
    /// position of an element in the content is its position in the source
    #[test]
    fn v6_content_patching_cdata_and_position() {
        let arena = crate::parse(r#"<svg><?marker name="x"?></svg><template for="x"><![CDATA[x]]></template>"#);
        let has_text = arena
            .iter()
            .any(|(_, node)| matches!(&node.kind, NodeKind::Text { data } if data == "x"));
        assert!(has_text);
        let code = "<svg><?marker name=\"x\"?></svg>\n<template for=\"x\">\n  <circle r=\"-1\"></circle></template>";
        let arena = crate::parse(code);
        let (_, circle) = arena
            .iter()
            .find(|(_, node)| node.tag_name() == Some("circle"))
            .expect("circle");
        assert_eq!(circle.namespace(), Some(Namespace::Svg));
        assert_eq!(circle.span.start.offset, code.find("<circle").unwrap());
        assert_eq!((circle.span.start.line, circle.span.start.col), (3, 3));
    }
}
