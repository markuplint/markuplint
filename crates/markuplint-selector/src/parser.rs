//! CSS selector parser: port of what TS `selector.ts` does when a selector is created (`Ruleset`, `StructuredSelector`,
//! `SelectorTarget#add`, `compilePseudo`), over the syntax tree of [`crate::syntax`]. What the engine does not support
//! is found here, not when the selector meets an element, so that a selector of a configuration is rejected for every
//! document.

use markuplint_core::js::is_js_whitespace;
use markuplint_types::spec::aria::ARIAVersion;

use crate::ast::{
    AttrOperator, AttributeSelector, Combinator, ComplexSelector, CompoundSelector, DisplaySizeOperator,
    PseudoClassSelector, SelectorList, SimpleSelector,
};
use crate::syntax::{self, Attribute, Namespace, Node, NodeKind, Selector, SyntaxError};

/// Reads a selector without a spec: the categories of `:model()` and the roles of `:role()`, which only a spec lists,
/// are for [`crate::extended::validate_arguments`].
///
/// # Errors
///
/// The message of the `InvalidSelectorError` that TS `createSelector` throws.
pub fn parse(input: &str) -> Result<SelectorList, String> {
    let selectors = syntax::parse(input).map_err(|error| match error {
        SyntaxError::Rejected(message) => format!("Invalid selector: \"{input}\" ({message})"),
        SyntaxError::Defect => format!("Invalid selector: \"{input}\""),
    })?;
    let list = read_list(selectors.iter(), Place::Top)?;
    // TS tests the first selector of the list only: `a, > b` is read, and its `> b` matches nothing
    if let Some(first) = selectors.first()
        && starts_with_combinator(first)
    {
        return Err(format!("Invalid selector: \"{first}\""));
    }
    Ok(list)
}

/// Where a selector list stands, which decides what a combinator at the start of a selector relates to.
#[derive(Clone, Copy, PartialEq, Eq)]
enum Place {
    /// Not in a pseudo-class: nothing.
    Top,
    /// In `:not()`, `:is()` and `:where()`: `:scope`, which TS puts before it.
    Argument,
    /// In `:has()`: the element that `:has()` is applied to.
    Relative,
}

fn read_list<'a>(selectors: impl Iterator<Item = &'a Selector>, place: Place) -> Result<SelectorList, String> {
    Ok(SelectorList {
        selectors: selectors
            .map(|selector| read_complex_selector(selector, place))
            .collect::<Result<_, _>>()?,
    })
}

fn starts_with_combinator(selector: &Selector) -> bool {
    matches!(selector.nodes.first(), Some(node) if matches!(node.kind, NodeKind::Combinator))
}

fn read_complex_selector(selector: &Selector, place: Place) -> Result<ComplexSelector, String> {
    let mut head_combinator = None;
    let mut chain = Vec::new();
    let mut compound = Compound::default();
    if place == Place::Argument && starts_with_combinator(selector) {
        compound.pseudo_classes.push(PseudoClassSelector::Scope);
    }
    for (i, node) in selector.nodes.iter().enumerate() {
        match &node.kind {
            NodeKind::Combinator => {
                let combinator = read_combinator(&node.value)?;
                if i == 0 && place == Place::Relative {
                    head_combinator = Some(combinator);
                } else {
                    chain.push((combinator, std::mem::take(&mut compound).finish()));
                }
            }
            NodeKind::Str => return Err(format!("Unsupported selector: {selector}")),
            NodeKind::Nesting => return Err(format!("Unsupported nested selector: {selector}")),
            NodeKind::Comment => return Err(format!("Unsupported comment in selector: {selector}")),
            NodeKind::Tag(namespace) => {
                compound.set_type(namespace.as_ref(), SimpleSelector::Type(node.value.clone()))?;
            }
            NodeKind::Universal(namespace) => compound.set_type(namespace.as_ref(), SimpleSelector::Universal)?,
            NodeKind::Id => compound.others.push(SimpleSelector::Id(node.value.clone())),
            NodeKind::Class => compound.others.push(SimpleSelector::Class(node.value.clone())),
            NodeKind::Attribute(attribute) => compound
                .others
                .push(SimpleSelector::Attribute(read_attribute(attribute))),
            NodeKind::Pseudo(arguments) => {
                compound
                    .pseudo_classes
                    .push(read_pseudo_class(node, arguments, selector)?);
            }
        }
    }
    chain.reverse();
    Ok(ComplexSelector {
        subject: compound.finish(),
        chain,
        head_combinator,
    })
}

/// The parts of a compound selector, in the order TS tests them as far as it matters: the pseudo-classes last, which
/// are the ones that take time and that a failure of another part spares.
#[derive(Default)]
struct Compound {
    /// The type selector, with its namespace. Of several (`div*`), TS reads the last one.
    type_selector: Vec<SimpleSelector>,
    others: Vec<SimpleSelector>,
    pseudo_classes: Vec<PseudoClassSelector>,
}

impl Compound {
    /// TS finds a namespace that the engine does not support when the selector meets an element, and only then: here
    /// it is found when the selector is created, as every other part of a selector is.
    fn set_type(&mut self, namespace: Option<&Namespace>, selector: SimpleSelector) -> Result<(), String> {
        self.type_selector.clear();
        if let Some(Namespace::Named { name, .. }) = namespace {
            match name.to_lowercase().as_str() {
                "*" => {}
                name @ ("svg" | "mml") => self.type_selector.push(SimpleSelector::Namespace(name.to_owned())),
                name => return Err(format!("The {name} namespace is not supported")),
            }
        }
        self.type_selector.push(selector);
        Ok(())
    }

    fn finish(self) -> CompoundSelector {
        let mut parts = self.type_selector;
        parts.extend(self.others);
        parts.extend(self.pseudo_classes.into_iter().map(SimpleSelector::PseudoClass));
        CompoundSelector { parts }
    }
}

const REQUEST: &str =
    "If you want it, please request it as the issue (https://github.com/markuplint/markuplint/issues/new).";

/// TS `assertSupportedCombinator`.
fn read_combinator(value: &str) -> Result<Combinator, String> {
    match value.trim_matches(is_js_whitespace) {
        "" => Ok(Combinator::Descendant),
        ">" => Ok(Combinator::Child),
        "+" => Ok(Combinator::NextSibling),
        "~" => Ok(Combinator::SubsequentSibling),
        "||" => Err(format!("Unsupported column combinator yet. {REQUEST}")),
        _ => Err(format!("Unsupported {value} combinator in selector")),
    }
}

fn read_attribute(attribute: &Attribute) -> AttributeSelector {
    AttributeSelector {
        namespace: match &attribute.namespace {
            Some(Namespace::Named { name, .. }) if name != "*" => Some(name.clone()),
            _ => None,
        },
        name: attribute.name.clone(),
        operator: match attribute.operator.as_deref() {
            Some("=") => Some(AttrOperator::Equals),
            Some("~=") => Some(AttrOperator::Includes),
            Some("|=") => Some(AttrOperator::DashMatch),
            Some("^=") => Some(AttrOperator::PrefixMatch),
            Some("$=") => Some(AttrOperator::SuffixMatch),
            Some("*=") => Some(AttrOperator::SubstringMatch),
            _ => None,
        },
        value: attribute.value.clone(),
        case_insensitive: attribute.insensitive,
    }
}

/// TS `UNSUPPORTED_YET_PSEUDOS`.
const UNSUPPORTED_YET_PSEUDOS: [&str; 28] = [
    ":enable",
    ":disable",
    ":read-write",
    ":read-only",
    ":placeholder-shown",
    ":default",
    ":checked",
    ":indeterminate",
    ":valid",
    ":invalid",
    ":in-range",
    ":out-of-range",
    ":required",
    ":optional",
    ":blank",
    ":user-invalid",
    ":empty",
    ":nth-child",
    ":nth-last-child",
    ":last-child",
    ":only-child",
    ":nth-of-type",
    ":nth-last-of-type",
    ":first-of-type",
    ":last-of-type",
    ":only-of-type",
    ":nth-last-col",
    ":nth-col",
];

/// TS `compilePseudo`. `selector` is the one that the pseudo-class belongs to, and `arguments` the selectors in its
/// parentheses.
fn read_pseudo_class(node: &Node, arguments: &[Selector], selector: &Selector) -> Result<PseudoClassSelector, String> {
    let name = node.value.to_ascii_lowercase();
    if UNSUPPORTED_YET_PSEUDOS.contains(&name.as_str()) {
        return Err(format!("Unsupported pseudo {node} selector yet. {REQUEST}"));
    }
    // The parser splits the argument at each comma: joined by the commas, it is what the author wrote
    let content = || arguments.iter().map(ToString::to_string).collect::<Vec<_>>().join(",");
    let list = |is_forgiving| read_argument_list(node, arguments, selector, is_forgiving);
    match name.as_str() {
        ":not" => Ok(PseudoClassSelector::Not(read_list(
            list(false)?.into_iter(),
            Place::Argument,
        )?)),
        ":is" => Ok(PseudoClassSelector::Is(read_list(
            list(true)?.into_iter(),
            Place::Argument,
        )?)),
        ":where" => Ok(PseudoClassSelector::Where(read_list(
            list(true)?.into_iter(),
            Place::Argument,
        )?)),
        ":has" => Ok(PseudoClassSelector::Has(read_list(
            list(false)?.into_iter(),
            Place::Relative,
        )?)),
        ":scope" | ":root" | ":first-child" => {
            if !arguments.is_empty() {
                return Err(format!(
                    "Invalid selector: \"{selector}\" ({} takes no argument)",
                    node.value
                ));
            }
            Ok(match name.as_str() {
                ":scope" => PseudoClassSelector::Scope,
                ":root" => PseudoClassSelector::Root,
                _ => PseudoClassSelector::FirstChild,
            })
        }
        ":heading" => read_heading_levels(node, arguments, selector).map(PseudoClassSelector::Heading),
        ":display-size" => read_display_size(&content()),
        ":model" => Ok(PseudoClassSelector::Model(content())),
        ":role" => read_role(&content()),
        ":aria" => read_aria(&content()),
        _ => Err(format!("Unsupported pseudo {node} selector.")),
    }
}

/// TS `readSelectorList`: the selectors of the argument of `:not()`, `:is()`, `:where()` and `:has()`, without the empty
/// ones, which only a forgiving list (`:is()`, `:where()`) may have.
fn read_argument_list<'a>(
    node: &Node,
    arguments: &'a [Selector],
    selector: &Selector,
    is_forgiving: bool,
) -> Result<Vec<&'a Selector>, String> {
    let list: Vec<_> = arguments.iter().filter(|item| !is_empty_selector(item)).collect();
    if !is_forgiving {
        let name = &node.value;
        if list.len() != arguments.len() {
            return Err(format!(
                "Invalid selector: \"{selector}\" (the selector list of {name}() has an empty item)"
            ));
        }
        // TS reads it, and fails with an error that says nothing of the selector when it meets an element
        if list.is_empty() {
            return Err(format!(
                "Invalid selector: \"{selector}\" ({name} takes a selector list)"
            ));
        }
    }
    Ok(list)
}

/// TS `isEmptySelector`.
fn is_empty_selector(selector: &Selector) -> bool {
    selector
        .nodes
        .iter()
        .all(|node| matches!(node.kind, NodeKind::Str) && node.value.trim_matches(is_js_whitespace).is_empty())
}

/// TS `readHeadingLevels`: the levels that `:heading()` lists, or `None` for `:heading`.
fn read_heading_levels(node: &Node, arguments: &[Selector], selector: &Selector) -> Result<Option<Vec<i64>>, String> {
    if arguments.is_empty() {
        return Ok(None);
    }
    arguments
        .iter()
        .map(|argument| {
            let argument = argument.to_string();
            let item = argument.trim_matches(is_js_whitespace);
            let digits = item.strip_prefix(['+', '-']).unwrap_or(item);
            if digits.is_empty() || !digits.bytes().all(|byte| byte.is_ascii_digit()) {
                return Err(format!(
                    "Invalid selector: \"{selector}\" (the argument of {}() is a comma-separated list of integers)",
                    node.value
                ));
            }
            // A number that does not fit is no level of a heading
            Ok(item.parse().unwrap_or(i64::MAX))
        })
        .collect::<Result<_, _>>()
        .map(Some)
}

/// The content of `:display-size()`: an operator (`=`, `>`, `>=`, `<`, `<=`) and a number of
/// digits, with whitespace around either (TS `parse` of `display-size-pseudo-class.ts`).
fn read_display_size(content: &str) -> Result<PseudoClassSelector, String> {
    let unsupported = || format!("Unsupported syntax: {content}");
    let rest = content.trim_start_matches(is_js_whitespace);
    let (operator, rest) = [
        (">=", DisplaySizeOperator::GreaterOrEqual),
        ("<=", DisplaySizeOperator::LessOrEqual),
        ("=", DisplaySizeOperator::Equal),
        (">", DisplaySizeOperator::Greater),
        ("<", DisplaySizeOperator::Less),
    ]
    .into_iter()
    .find_map(|(token, operator)| rest.strip_prefix(token).map(|rest| (operator, rest)))
    .ok_or_else(unsupported)?;
    let digits = rest.trim_matches(is_js_whitespace);
    if digits.is_empty() || !digits.bytes().all(|b| b.is_ascii_digit()) {
        return Err(unsupported());
    }
    let value = digits.parse::<f64>().map_err(|_| unsupported())?;
    Ok(PseudoClassSelector::DisplaySize(operator, value))
}

/// The two parts of the argument of `:role()` and `:aria()`, `<what>|<ARIA version>`. The version is compared as it is
/// written, and what follows a second `|` is not read.
fn split_version(content: &str) -> Result<(&str, ARIAVersion), String> {
    let mut parts = content.split('|');
    let what = parts.next().unwrap_or_default();
    match parts.next() {
        None => Ok((what, ARIAVersion::RECOMMENDED)),
        Some(version) => ARIAVersion::parse(version)
            .map(|version| (what, version))
            .ok_or_else(|| format!("Unsupported ARIA version: {version}")),
    }
}

/// TS `ariaRolePseudoClassParser`.
fn read_role(content: &str) -> Result<PseudoClassSelector, String> {
    let (role, version) = split_version(content)?;
    let role = role.trim_matches(is_js_whitespace).to_lowercase();
    Ok(PseudoClassSelector::Role { role, version })
}

/// TS `ariaPseudoClassParser`.
fn read_aria(content: &str) -> Result<PseudoClassSelector, String> {
    let (query, version) = split_version(content)?;
    let query: String = query.chars().filter(|c| !is_js_whitespace(*c)).collect();
    let has_name = match query.to_lowercase().as_str() {
        "hasname" => true,
        "hasnoname" => false,
        _ => return Err(format!("Unsupported syntax: {content}")),
    };
    Ok(PseudoClassSelector::Aria { has_name, version })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parse_tag() {
        let list = parse("div").unwrap();
        assert_eq!(list.selectors.len(), 1);
        let sel = &list.selectors[0];
        assert!(sel.chain.is_empty());
        assert_eq!(sel.subject.parts.len(), 1);
        assert!(matches!(&sel.subject.parts[0], SimpleSelector::Type(n) if n == "div"));
    }

    #[test]
    fn parse_id() {
        let list = parse("#foo").unwrap();
        assert!(matches!(&list.selectors[0].subject.parts[0], SimpleSelector::Id(n) if n == "foo"));
    }

    #[test]
    fn parse_class() {
        let list = parse(".bar").unwrap();
        assert!(matches!(&list.selectors[0].subject.parts[0], SimpleSelector::Class(n) if n == "bar"));
    }

    #[test]
    fn parse_universal() {
        let list = parse("*").unwrap();
        assert!(matches!(&list.selectors[0].subject.parts[0], SimpleSelector::Universal));
    }

    #[test]
    fn parse_attribute_exists() {
        let list = parse("[href]").unwrap();
        if let SimpleSelector::Attribute(attr) = &list.selectors[0].subject.parts[0] {
            assert_eq!(attr.name, "href");
            assert!(attr.operator.is_none());
        } else {
            panic!("Expected attribute selector");
        }
    }

    #[test]
    fn parse_attribute_equals() {
        let list = parse("[type=checkbox]").unwrap();
        if let SimpleSelector::Attribute(attr) = &list.selectors[0].subject.parts[0] {
            assert_eq!(attr.name, "type");
            assert_eq!(attr.operator, Some(AttrOperator::Equals));
            assert_eq!(attr.value.as_deref(), Some("checkbox"));
        } else {
            panic!("Expected attribute selector");
        }
    }

    #[test]
    fn parse_attribute_case_insensitive() {
        let list = parse("[type=checkbox i]").unwrap();
        if let SimpleSelector::Attribute(attr) = &list.selectors[0].subject.parts[0] {
            assert!(attr.case_insensitive);
        } else {
            panic!("Expected attribute selector");
        }
    }

    /// A namespace of any or of none, and an escaped name, as postcss-selector-parser reads them for
    /// TS (`[*|le\\vel="low"]` is `level`).
    #[test]
    fn v6_parse_attribute_namespace_and_escape() {
        let name_of = |selector: &str| {
            let list = parse(selector).unwrap();
            match &list.selectors[0].subject.parts[0] {
                SimpleSelector::Attribute(attr) => attr.name.clone(),
                _ => panic!("Expected attribute selector"),
            }
        };
        assert_eq!(name_of(r#"[*|le\vel="low"]"#), "level");
        assert_eq!(name_of("[|href]"), "href");
        assert_eq!(name_of("[xlink|href]"), "href");
        assert_eq!(name_of(r"[\31 a]"), "1a");
        assert_eq!(name_of(r"[data-\61 b]"), "data-ab");
        let list = parse("[a|=b]").unwrap();
        assert!(matches!(&list.selectors[0].subject.parts[0], SimpleSelector::Attribute(a) if a.name == "a"));
    }

    #[test]
    fn parse_attribute_quoted() {
        let list = parse(r#"[type="check box"]"#).unwrap();
        if let SimpleSelector::Attribute(attr) = &list.selectors[0].subject.parts[0] {
            assert_eq!(attr.value.as_deref(), Some("check box"));
        } else {
            panic!("Expected attribute selector");
        }
    }

    #[test]
    fn parse_descendant() {
        let list = parse("div p").unwrap();
        let sel = &list.selectors[0];
        assert!(matches!(&sel.subject.parts[0], SimpleSelector::Type(n) if n == "p"));
        assert_eq!(sel.chain.len(), 1);
        assert_eq!(sel.chain[0].0, Combinator::Descendant);
    }

    #[test]
    fn parse_child() {
        let list = parse("div > p").unwrap();
        let sel = &list.selectors[0];
        assert!(matches!(&sel.subject.parts[0], SimpleSelector::Type(n) if n == "p"));
        assert_eq!(sel.chain[0].0, Combinator::Child);
    }

    #[test]
    fn parse_sibling() {
        let list = parse("h1 + p").unwrap();
        assert_eq!(list.selectors[0].chain[0].0, Combinator::NextSibling);
    }

    #[test]
    fn parse_subsequent_sibling() {
        let list = parse("h1 ~ p").unwrap();
        assert_eq!(list.selectors[0].chain[0].0, Combinator::SubsequentSibling);
    }

    #[test]
    fn parse_comma_separated() {
        let list = parse("div, p, span").unwrap();
        assert_eq!(list.selectors.len(), 3);
    }

    #[test]
    fn parse_compound() {
        let list = parse("div.foo#bar").unwrap();
        let parts = &list.selectors[0].subject.parts;
        assert_eq!(parts.len(), 3);
        assert!(matches!(&parts[0], SimpleSelector::Type(n) if n == "div"));
        assert!(matches!(&parts[1], SimpleSelector::Class(n) if n == "foo"));
        assert!(matches!(&parts[2], SimpleSelector::Id(n) if n == "bar"));
    }

    #[test]
    fn parse_not() {
        let list = parse(":not([href])").unwrap();
        if let SimpleSelector::PseudoClass(PseudoClassSelector::Not(inner)) = &list.selectors[0].subject.parts[0] {
            assert_eq!(inner.selectors.len(), 1);
        } else {
            panic!("Expected :not()");
        }
    }

    #[test]
    fn parse_is() {
        let list = parse(":is(div, p)").unwrap();
        if let SimpleSelector::PseudoClass(PseudoClassSelector::Is(inner)) = &list.selectors[0].subject.parts[0] {
            assert_eq!(inner.selectors.len(), 2);
        } else {
            panic!("Expected :is()");
        }
    }

    #[test]
    fn parse_model_extension() {
        let list = parse(":model(flow)").unwrap();
        if let SimpleSelector::PseudoClass(PseudoClassSelector::Model(cat)) = &list.selectors[0].subject.parts[0] {
            assert_eq!(cat, "flow");
        } else {
            panic!("Expected :model()");
        }
    }

    #[test]
    fn parse_role_extension() {
        let list = parse(":role(button)").unwrap();
        if let SimpleSelector::PseudoClass(PseudoClassSelector::Role { role, .. }) = &list.selectors[0].subject.parts[0]
        {
            assert_eq!(role, "button");
        } else {
            panic!("Expected :role()");
        }
    }

    fn role_of(input: &str) -> (String, ARIAVersion) {
        let list = parse(input).unwrap();
        let SimpleSelector::PseudoClass(PseudoClassSelector::Role { role, version }) =
            &list.selectors[0].subject.parts[0]
        else {
            panic!("Expected :role()");
        };
        (role.clone(), *version)
    }

    #[test]
    fn parse_role_simple() {
        let (role, version) = role_of(":role(button)");
        assert_eq!(role, "button");
        assert!(matches!(version, ARIAVersion::V1_3));
    }

    #[test]
    fn parse_role_with_version() {
        let (role, version) = role_of(":role(button|1.1)");
        assert_eq!(role, "button");
        assert!(matches!(version, ARIAVersion::V1_1));
    }

    #[test]
    fn parse_role_case_insensitive() {
        assert_eq!(role_of(":role(BUTTON)").0, "button");
    }

    fn aria_of(input: &str) -> (bool, ARIAVersion) {
        let list = parse(input).unwrap();
        let SimpleSelector::PseudoClass(PseudoClassSelector::Aria { has_name, version }) =
            &list.selectors[0].subject.parts[0]
        else {
            panic!("Expected :aria()");
        };
        (*has_name, *version)
    }

    #[test]
    fn parse_aria_has_name() {
        let (has_name, version) = aria_of(":aria(has name)");
        assert!(has_name);
        assert!(matches!(version, ARIAVersion::V1_3));
    }

    #[test]
    fn parse_aria_has_no_name() {
        assert!(!aria_of(":aria(has no name)").0);
    }

    #[test]
    fn parse_aria_with_version() {
        let (has_name, version) = aria_of(":aria(hasName|1.2)");
        assert!(has_name);
        assert!(matches!(version, ARIAVersion::V1_2));
    }

    #[test]
    fn parse_complex_real_world() {
        // From html-spec: condition for <a> without href
        let list = parse(":not([href])").unwrap();
        assert_eq!(list.selectors.len(), 1);
    }

    #[test]
    fn parse_scope() {
        let list = parse(":scope").unwrap();
        assert!(matches!(
            &list.selectors[0].subject.parts[0],
            SimpleSelector::PseudoClass(PseudoClassSelector::Scope)
        ));
    }

    #[test]
    fn parse_has_descendant() {
        let list = parse(":has(div)").unwrap();
        assert!(matches!(
            &list.selectors[0].subject.parts[0],
            SimpleSelector::PseudoClass(PseudoClassSelector::Has(_))
        ));
    }

    #[test]
    fn parse_has_with_descendant() {
        let list = parse(":has(div span)").unwrap();
        assert!(matches!(
            &list.selectors[0].subject.parts[0],
            SimpleSelector::PseudoClass(PseudoClassSelector::Has(_))
        ));
    }

    #[test]
    fn parse_has_relative_head_combinators() {
        let heads = |input: &str| -> Vec<Option<Combinator>> {
            let list = parse(input).unwrap();
            let SimpleSelector::PseudoClass(PseudoClassSelector::Has(inner)) = &list.selectors[0].subject.parts[0]
            else {
                panic!("not :has()");
            };
            inner.selectors.iter().map(|s| s.head_combinator).collect()
        };
        assert_eq!(heads(":has(li)"), [None]);
        assert_eq!(heads(":has(>li)"), [Some(Combinator::Child)]);
        assert_eq!(heads(":has( + li)"), [Some(Combinator::NextSibling)]);
        assert_eq!(heads(":has(~ li, a)"), [Some(Combinator::SubsequentSibling), None]);
        assert_eq!(heads(":has(>:is(dt+dd))"), [Some(Combinator::Child)]);
    }

    #[test]
    fn error_leading_combinator_outside_pseudo_class() {
        assert!(parse(">li").is_err());
        assert!(parse(":is(>li)").is_ok());
    }

    #[test]
    fn parse_has_head_combinator_before_a_sequence() {
        let list = parse(":has(> a b)").unwrap();
        let SimpleSelector::PseudoClass(PseudoClassSelector::Has(inner)) = &list.selectors[0].subject.parts[0] else {
            panic!("not :has()");
        };
        assert_eq!(inner.selectors[0].head_combinator, Some(Combinator::Child));
        assert_eq!(inner.selectors[0].chain.len(), 1);
    }

    // --- Error cases ---

    #[test]
    fn empty_string_is_the_scope() {
        assert!(parse("").unwrap().selectors[0].subject.parts.is_empty());
    }

    #[test]
    fn error_bare_combinator() {
        assert!(parse(">").is_err());
        assert!(parse("+").is_err());
        assert!(parse("~").is_err());
    }

    #[test]
    fn error_unclosed_bracket() {
        assert!(parse("[href").is_err());
    }

    #[test]
    fn error_unclosed_paren() {
        assert!(parse(":not(div").is_err());
    }

    #[test]
    fn error_pseudo_element_rejected() {
        assert!(parse("::before").is_err());
        assert!(parse("::after").is_err());
    }

    #[test]
    fn error_unsupported_pseudo() {
        assert!(parse(":hover").is_err());
        assert!(parse(":focus").is_err());
    }

    #[test]
    fn v6_error_closest_is_not_supported() {
        assert_eq!(
            parse("p:closest(section)").unwrap_err(),
            "Unsupported pseudo :closest(section) selector."
        );
        assert!(parse("p:not(:closest(section))").is_err());
        assert!(parse("p:is(:closest(section))").is_err());
        assert!(parse("p:has(:closest(section))").is_err());
    }

    #[test]
    fn trailing_combinator_relates_to_the_scope() {
        let list = parse("div >").unwrap();
        assert!(list.selectors[0].subject.parts.is_empty());
        assert_eq!(list.selectors[0].chain.len(), 1);
    }

    #[test]
    fn double_comma_has_an_empty_selector() {
        let list = parse("div,,p").unwrap();
        assert_eq!(list.selectors.len(), 3);
        assert!(list.selectors[1].subject.parts.is_empty());
    }

    #[test]
    fn error_invalid_attribute_operator() {
        assert!(parse("[href!=val]").is_err());
    }

    #[test]
    fn first_child() {
        let list = parse("span:first-child").unwrap();
        assert!(matches!(
            list.selectors[0].subject.parts[1],
            SimpleSelector::PseudoClass(PseudoClassSelector::FirstChild)
        ));
    }

    #[test]
    fn display_size() {
        let list = parse("select:display-size( >= 2 )").unwrap();
        assert!(matches!(
            list.selectors[0].subject.parts[1],
            SimpleSelector::PseudoClass(PseudoClassSelector::DisplaySize(
                DisplaySizeOperator::GreaterOrEqual,
                v
            )) if (v - 2.0).abs() < f64::EPSILON
        ));
        assert!(parse(":display-size(> 1)").is_ok());
        assert!(parse(":display-size(=1)").is_ok());
        assert!(parse(":display-size(1)").is_err());
        assert!(parse(":display-size(> -1)").is_err());
        assert!(parse(":display-size(> 1.5)").is_err());
    }
}
