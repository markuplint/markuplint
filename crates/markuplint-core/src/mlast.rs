//! These types mirror the TS definitions in `@markuplint/ml-ast/src/types.ts`.
//! Unknown fields are silently ignored by serde (forward-compatibility).

use serde::{Deserialize, Serialize};

use crate::attr_value::{AttrValueDecoding, DecodedAttrValue, decode_attr_value};

/// How a parser expects end tags (TS `MLParser.endTag`).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum EndTagType {
    /// HTML: some end tags may be left out.
    #[default]
    Omittable,
    /// XML-like (JSX, Vue, Svelte, Astro): every element is closed, by an end tag or a `/`.
    Xml,
    /// Indentation-based (Pug): no element has an end tag.
    Never,
}

/// TS `AttrNameRoute`: how the name of an attribute gets into the DOM of the browser, which
/// decides whether another spelling of the name is the same attribute.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Deserialize)]
pub enum AttrNameRoute {
    /// The HTML parser of the browser reads the name: it lower-cases it and restores the case of
    /// the names of SVG and `MathML`. Absent means this.
    #[default]
    #[serde(rename = "html-parser")]
    HtmlParser,
    /// Code sets the name as written (`setAttribute`): JSX, MDX and Vue.
    #[serde(rename = "dom-api")]
    DomApi,
    /// A static attribute is in an HTML string and a dynamic one is set by code: Svelte.
    #[serde(rename = "dom-api-when-dynamic")]
    DomApiWhenDynamic,
}

impl AttrNameRoute {
    /// TS `MLAttr#isSetThroughDOMAPI`: whether code sets an attribute whose value is written as code or not.
    #[must_use]
    pub fn is_dom_api(self, is_expression_value: bool) -> bool {
        match self {
            Self::HtmlParser => false,
            Self::DomApi => true,
            Self::DomApiWhenDynamic => is_expression_value,
        }
    }
}

/// TS `MLParser#slotElement`: what the `slot` element is in the language of the document.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Deserialize)]
pub enum SlotElement {
    /// The HTML `slot` element, which has a slot assignment when it is in a shadow root. Absent
    /// means this.
    #[default]
    #[serde(rename = "html")]
    Html,
    /// The placeholder of a framework's component (Vue, Svelte, Astro): replaced with what it is
    /// given, so no slot assignment is computed.
    #[serde(rename = "framework")]
    Framework,
}

/// TS `MLParser#templateContent`: where the framework holds the children of a `template` element that the
/// author wrote without a directive of the framework. What the spec says (`MLMLSpec#templateContent`)
/// wins over this.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
pub enum TemplateContent {
    /// In the `content` of the element, a tree of its own: the HTML behavior.
    #[serde(rename = "separate-tree")]
    SeparateTree,
    /// In the element itself: Vue.
    #[serde(rename = "in-place")]
    InPlace,
}

/// TS `IntegrationPoints` (`MLParser#integrationPoints`): the elements of SVG and `MathML` whose children the language
/// takes for elements of HTML.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Deserialize)]
pub enum IntegrationPoints {
    /// Those of the HTML parser. Absent means this.
    #[default]
    #[serde(rename = "html")]
    Html,
    /// `foreignObject` alone, as the DOM builder of React: JSX and MDX.
    #[serde(rename = "foreign-object")]
    ForeignObject,
}

/// TS `MLParser#duplicateAttrPrecedence`: which one of two attributes of one name the element has.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum DuplicateAttrPrecedence {
    /// The first, as in HTML. Absent means this.
    #[default]
    First,
    /// The last, as code that sets one property twice (JSX).
    Last,
}

/// What the TS `Document` takes from the parser besides its nodes (the options of `MLParser` that have the names of
/// the fields). The TS engine sends them next to the `MLASTDocument` fields in the same JSON, and every field may be
/// absent, as it is for the HTML parser.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
#[allow(clippy::struct_excessive_bools)] // one flag per option of the TS `MLParser`, read as the JSON has them
pub struct DocumentSettings {
    #[serde(default)]
    pub end_tag: EndTagType,
    /// An attribute written without a value counts as `true` (`<Component aria-hidden />`).
    #[serde(default)]
    pub booleanish: bool,
    #[serde(default)]
    pub tag_name_case_sensitive: bool,
    /// JSX and MDX: `onClick` is a distinct prop, not the HTML attribute `onclick`.
    #[serde(default)]
    pub attr_name_case_sensitive: bool,
    /// How the name of an attribute gets into the DOM (TS `MLParser.attrNameRoute`).
    #[serde(default)]
    pub attr_name_route: AttrNameRoute,
    /// A component is referred to by any spelling of its name, and the attribute of its usage
    /// site is a prop that Vue camelizes (TS `MLParser.componentNameVariants`).
    #[serde(default)]
    pub component_name_variants: bool,
    /// What the `slot` element is (TS `MLParser.slotElement`).
    #[serde(default)]
    pub slot_element: SlotElement,
    /// Where the framework holds the children of a `template` element (TS `MLParser.templateContent`);
    /// absent when the parser does not declare it.
    #[serde(default)]
    pub template_content: Option<TemplateContent>,
    /// The integration points of SVG and `MathML` that the language follows (TS `MLParser.integrationPoints`).
    #[serde(default)]
    pub integration_points: IntegrationPoints,
    /// How the character references of an attribute value written in the markup are decoded (TS
    /// `MLParser.attrValueDecoding`).
    #[serde(default)]
    pub attr_value_decoding: AttrValueDecoding,
    /// The same for an attribute of a component or a custom element (TS `MLParser.componentAttrValueDecoding`); absent
    /// when it does not differ. [`Self::attr_value_decoding_of`] is the answer for an element.
    #[serde(default)]
    pub component_attr_value_decoding: Option<AttrValueDecoding>,
    /// Which one of two attributes of one name the element has (TS `MLParser.duplicateAttrPrecedence`).
    #[serde(default)]
    pub duplicate_attr_precedence: DuplicateAttrPrecedence,
    /// The same for a component or a custom element (TS `MLParser.componentDuplicateAttrPrecedence`); absent when it
    /// does not differ. [`Self::duplicate_attr_precedence_of`] is the answer for an element.
    #[serde(default)]
    pub component_duplicate_attr_precedence: Option<DuplicateAttrPrecedence>,
}

impl DocumentSettings {
    /// A framework may pass an attribute to a component or a custom element otherwise than it writes one of an HTML
    /// element, so which of the two settings says it depends on the element.
    #[must_use]
    pub fn attr_value_decoding_of(&self, element_type: &ElementType) -> AttrValueDecoding {
        self.component_attr_value_decoding
            .filter(|_| *element_type != ElementType::Html)
            .unwrap_or(self.attr_value_decoding)
    }

    /// As [`Self::attr_value_decoding_of`]: Astro writes the attributes of an HTML element into a string, of which the
    /// HTML parser keeps the first, and passes those of a component as an object, whose later key replaces an earlier one.
    #[must_use]
    pub fn duplicate_attr_precedence_of(&self, element_type: &ElementType) -> DuplicateAttrPrecedence {
        self.component_duplicate_attr_precedence
            .filter(|_| *element_type != ElementType::Html)
            .unwrap_or(self.duplicate_attr_precedence)
    }
}

/// What the language makes of the case of a tag name (TS `MLElement#localName`). Its prefix is another matter:
/// `local_name_of` of `markuplint-dom` has both.
///
/// - <https://html.spec.whatwg.org/multipage/parsing.html#tag-name-state>
/// - <https://html.spec.whatwg.org/multipage/parsing.html#parsing-main-inforeign>
/// - <https://dom.spec.whatwg.org/#dom-document-createelement>
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub enum TagNameFold {
    /// The HTML parser of the browser reads the name: it lower-cases it, and restores the case of a name of SVG.
    #[default]
    HtmlParser,
    /// Code makes the element: `createElement` lower-cases the name of an element of HTML, and `createElementNS`
    /// keeps the name of any other (Vue).
    DomApi,
    /// The language tells names by their case, so every name is the one that is written (JSX, Svelte, Astro).
    Exact,
}

impl TagNameFold {
    /// A language that does not tell names by their case and whose attributes do not go through the HTML parser makes
    /// its elements with the DOM API (Vue).
    #[must_use]
    pub fn of(settings: &DocumentSettings) -> Self {
        if settings.tag_name_case_sensitive {
            Self::Exact
        } else if settings.attr_name_route == AttrNameRoute::HtmlParser {
            Self::HtmlParser
        } else {
            Self::DomApi
        }
    }
}

/// Corresponds to `MLASTDocument` in TS.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MLASTDocument {
    pub raw: String,
    pub node_list: Vec<MLASTNode>,
    pub is_fragment: bool,
    #[serde(default)]
    pub unknown_parse_error: Option<String>,
    /// The errors that the parser reported without giving up on the document.
    #[serde(default)]
    pub parse_errors: Vec<MLASTParseError>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(tag = "type")]
pub enum MLASTNode {
    #[serde(rename = "starttag")]
    Element(MLASTElement),
    #[serde(rename = "endtag")]
    EndTag(MLASTElementCloseTag),
    #[serde(rename = "text")]
    Text(MLASTText),
    #[serde(rename = "comment")]
    Comment(MLASTComment),
    #[serde(rename = "doctype")]
    Doctype(MLASTDoctype),
    #[serde(rename = "psblock")]
    PSBlock(MLASTPSBlock),
    #[serde(rename = "omittedtag")]
    OmittedTag(MLASTOmittedTag),
    #[serde(rename = "invalid")]
    Invalid(MLASTInvalid),
}

/// Corresponds to `MLASTElement` in TS.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MLASTElement {
    pub uuid: String,
    pub raw: String,
    pub offset: usize,
    pub line: u32,
    pub col: u32,
    pub node_name: String,
    pub depth: u32,
    pub namespace: NamespaceURI,
    pub element_type: ElementType,
    pub is_fragment: bool,
    pub attributes: Vec<MLASTAttr>,
    #[serde(default)]
    pub has_spread_attr: Option<bool>,
    pub child_nodes: Vec<MLASTChildNode>,
    pub block_behavior: Option<MLASTBlockBehavior>,
    /// TS `MLASTElement#renderedAway`: what the parser says of whether the framework renders this element
    /// away and renders its children in its place (Vue's `<template v-if>`). Absent for a parser that does
    /// not say: the directive attributes tell.
    #[serde(default)]
    pub rendered_away: Option<bool>,
    /// TS `MLASTElement#renderedRawText`: the text that the element renders when it is a raw-text element
    /// (`script`, `style`, or a component that a pretender makes one) and its language writes it otherwise than as
    /// the source between the tags (JSX renders its children). Absent for a parser that does not say.
    #[serde(default, deserialize_with = "deserialize_rendered_raw_text")]
    pub rendered_raw_text: Option<RenderedRawText>,
    /// TS `MLASTElement#slotTarget`: the slot of the parent component that the children of a `v-slot`
    /// template are passed to. Absent for an element that is not a `v-slot` template.
    #[serde(default, deserialize_with = "deserialize_slot_target")]
    pub slot_target: Option<SlotTarget>,
    /// TS `MLParser#isPassThroughComponent` of the name as written: the language takes the component for one that
    /// renders what it is given and brings nothing of its own into the tree (Vue's built-in components). The parser
    /// rule is a function, so the TS side asks it and sends the answer on the element.
    #[serde(default)]
    pub is_pass_through_component: bool,
    /// TS `MLParser#isNativeTag` of the name as written: whether the language takes the tag for a native element.
    /// Absent for a parser that has no rule of its own, whose native elements are those of the spec. The rule is a
    /// function, so the TS side asks it and sends the answer on the element.
    #[serde(default)]
    pub is_native_tag: Option<bool>,
    pub pair_node_uuid: Option<String>,
    pub tag_open_char: String,
    pub tag_close_char: String,
    pub is_ghost: bool,
    pub parent_node_uuid: Option<String>,
}

/// The slot that the children of a `v-slot` template are passed to (TS `MLASTElement#slotTarget`).
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum SlotTarget {
    /// `'default'`: what is passed to it is what the component renders for its children.
    Default,
    /// A named slot, which the component places where it says.
    Named(String),
    /// A dynamic name (`#[name]`), which is `null` in TS: not known from the markup.
    Dynamic,
}

/// What a parser says of the text that a raw-text element renders (TS `MLASTElement#renderedRawText`).
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum RenderedRawText {
    /// The text that the children render.
    Text(String),
    /// The content is code whose value the markup does not tell (`{JSON.stringify(map)}`), or holds an element
    /// (TS `null`).
    Unknown,
}

/// `null` is a content that is not known and a string is its text, as TS has them; an absent key is `None` through
/// `default`.
fn deserialize_rendered_raw_text<'de, D>(deserializer: D) -> Result<Option<RenderedRawText>, D::Error>
where
    D: serde::Deserializer<'de>,
{
    let text: Option<String> = Option::deserialize(deserializer)?;
    Ok(Some(text.map_or(RenderedRawText::Unknown, RenderedRawText::Text)))
}

/// `null` is a dynamic name and a string is a name, as TS has them; an absent key is `None` through `default`.
fn deserialize_slot_target<'de, D>(deserializer: D) -> Result<Option<SlotTarget>, D::Error>
where
    D: serde::Deserializer<'de>,
{
    let name: Option<String> = Option::deserialize(deserializer)?;
    Ok(Some(match name {
        None => SlotTarget::Dynamic,
        Some(name) if name == "default" => SlotTarget::Default,
        Some(name) => SlotTarget::Named(name),
    }))
}

/// Corresponds to `MLASTElementCloseTag` in TS.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MLASTElementCloseTag {
    pub uuid: String,
    pub raw: String,
    pub offset: usize,
    pub line: u32,
    pub col: u32,
    pub node_name: String,
    pub depth: u32,
    pub pair_node_uuid: Option<String>,
    pub tag_open_char: String,
    pub tag_close_char: String,
    pub parent_node_uuid: Option<String>,
}

/// Corresponds to `MLASTPreprocessorSpecificBlock` in TS.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MLASTPSBlock {
    pub uuid: String,
    pub raw: String,
    pub offset: usize,
    pub line: u32,
    pub col: u32,
    pub node_name: String,
    pub depth: u32,
    pub is_fragment: bool,
    pub child_nodes: Vec<MLASTChildNode>,
    pub block_behavior: Option<MLASTBlockBehavior>,
    pub is_bogus: bool,
    pub parent_node_uuid: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MLASTOmittedTag {
    pub uuid: String,
    pub raw: String,
    pub offset: usize,
    pub line: u32,
    pub col: u32,
    pub node_name: String,
    pub depth: u32,
    pub parent_node_uuid: Option<String>,
}

/// Corresponds to `MLASTComment` in TS.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MLASTComment {
    pub uuid: String,
    pub raw: String,
    pub offset: usize,
    pub line: u32,
    pub col: u32,
    pub node_name: String,
    pub depth: u32,
    pub is_bogus: bool,
    pub parent_node_uuid: Option<String>,
}

/// Corresponds to `MLASTText` in TS.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MLASTText {
    pub uuid: String,
    pub raw: String,
    pub offset: usize,
    pub line: u32,
    pub col: u32,
    pub node_name: String,
    pub depth: u32,
    pub parent_node_uuid: Option<String>,
    /// The characters of the text as its language reads them, when that is not how the HTML
    /// tokenizer reads `raw` (JSX decodes its own set of character references, Markdown keeps a
    /// code span as written). `None` for HTML.
    #[serde(default)]
    pub data: Option<String>,
}

/// Corresponds to `MLASTDoctype` in TS.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MLASTDoctype {
    pub uuid: String,
    pub raw: String,
    pub offset: usize,
    pub line: u32,
    pub col: u32,
    pub node_name: String,
    pub depth: u32,
    pub name: String,
    pub public_id: String,
    pub system_id: String,
    pub parent_node_uuid: Option<String>,
}

/// Corresponds to `MLASTInvalid` in TS.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MLASTInvalid {
    pub uuid: String,
    pub raw: String,
    pub offset: usize,
    pub line: u32,
    pub col: u32,
    pub node_name: String,
    pub depth: u32,
    /// The kind of node this was intended to be before parsing failed.
    #[serde(default)]
    pub kind: Option<String>,
    pub is_bogus: bool,
    pub parent_node_uuid: Option<String>,
}

/// Child node types (nodes that can appear inside an element or psblock).
#[derive(Debug, Clone, Deserialize)]
#[serde(tag = "type")]
pub enum MLASTChildNode {
    #[serde(rename = "starttag")]
    Element(MLASTElement),
    #[serde(rename = "endtag")]
    EndTag(MLASTElementCloseTag),
    #[serde(rename = "text")]
    Text(MLASTText),
    #[serde(rename = "comment")]
    Comment(MLASTComment),
    #[serde(rename = "psblock")]
    PSBlock(MLASTPSBlock),
    #[serde(rename = "invalid")]
    Invalid(MLASTInvalid),
}

#[derive(Debug, Clone, Deserialize)]
pub struct MLASTBlockBehavior {
    #[serde(rename = "type")]
    pub behavior_type: MLASTBlockBehaviorType,
    pub expression: String,
}

#[derive(Debug, Clone, Deserialize, PartialEq, Eq)]
pub enum MLASTBlockBehaviorType {
    #[serde(rename = "if")]
    If,
    #[serde(rename = "if:elseif")]
    IfElseIf,
    #[serde(rename = "if:else")]
    IfElse,
    #[serde(rename = "switch:case")]
    SwitchCase,
    #[serde(rename = "switch:default")]
    SwitchDefault,
    #[serde(rename = "each")]
    Each,
    #[serde(rename = "each:empty")]
    EachEmpty,
    #[serde(rename = "await")]
    Await,
    #[serde(rename = "await:then")]
    AwaitThen,
    #[serde(rename = "await:catch")]
    AwaitCatch,
    #[serde(rename = "end")]
    End,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(tag = "type")]
pub enum MLASTAttr {
    #[serde(rename = "attr")]
    HTMLAttr(Box<MLASTHTMLAttr>),
    #[serde(rename = "spread")]
    Spread(MLASTSpreadAttr),
}

impl MLASTAttr {
    /// TS `MLAttr#isSpread` (`packages/@markuplint/ml-core/src/ml-dom/node/attr.ts`): the attribute is a spread of the syntax tree (`{...props}`), or the spec says that
    /// a directive is one (`v-bind="obj"`, [`MLASTHTMLAttr::is_spread`]). `MLElement#hasSpreadAttr` is whether an
    /// element has one.
    #[must_use]
    pub fn is_spread(&self) -> bool {
        match self {
            Self::Spread(_) => true,
            Self::HTMLAttr(attr) => attr.is_spread == Some(true),
        }
    }

    /// TS `MLAttr#spreadOverridesWritten`: a spread that overrides the attributes wherever they are written. A
    /// spread of the syntax tree (`{...props}`) overrides only the ones before it.
    #[must_use]
    pub fn spread_overrides_written(&self) -> bool {
        match self {
            Self::Spread(_) => false,
            Self::HTMLAttr(attr) => attr.is_spread == Some(true) && attr.spread_overrides_written == Some(true),
        }
    }
}

/// Corresponds to `MLASTHTMLAttr` in TS.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MLASTHTMLAttr {
    pub uuid: String,
    pub raw: String,
    pub offset: usize,
    pub line: u32,
    pub col: u32,
    pub node_name: String,
    pub spaces_before_name: MLASTToken,
    pub name: MLASTToken,
    pub spaces_before_equal: MLASTToken,
    pub equal: MLASTToken,
    pub spaces_after_equal: MLASTToken,
    pub start_quote: MLASTToken,
    pub value: MLASTToken,
    pub end_quote: MLASTToken,
    /// TS `MLAttr#isDynamicValue`: the value is not known (code that is not a literal, a literal
    /// the framework renders in a way that is not known, or an attribute that is not output). The
    /// TS side of the MLAST path renders the value of a framework attribute before it hands the AST
    /// over; the HTML parser never sets it.
    #[serde(default)]
    pub is_dynamic_value: Option<bool>,
    /// TS `MLAttr#isExpressionValue`: the value is written as code. A literal written as code
    /// (`aria-busy={true}`) is an expression whose value is known, so this is not
    /// [`Self::is_dynamic_value`]: a rule that asks how a value is written (its quotes, its escapes)
    /// reads this one.
    #[serde(default)]
    pub is_expression_value: Option<bool>,
    /// TS `MLAttr#isAbsent`: the framework does not output the attribute, as its value is a
    /// literal it drops (`disabled={false}`). It is still among the attributes of the element, so a
    /// rule that judges the name sees it, but a lookup by name does not find it, as the DOM does not.
    #[serde(default)]
    pub is_absent: Option<bool>,
    /// TS `MLAttr#isSetThroughDOMAPI`: the name reaches the DOM through `setAttribute`, not through the HTML parser of
    /// the browser. Of two attributes of one name, it is one of what decides which the element has
    /// (`markuplint_dom::helpers::find_deciding_attr`). [`Self::belong_to`] decides it.
    #[serde(skip)]
    pub is_set_through_dom_api: bool,
    /// Whether the element that the attribute is one of keeps the last of two attributes of one name
    /// ([`DocumentSettings::duplicate_attr_precedence_of`]). [`Self::belong_to`] decides it.
    #[serde(skip)]
    pub keeps_last: bool,
    /// Whether the value (`potentialValue`, else the written one) is not a value of the markup with character references
    /// to decode: the TS side of the MLAST path read it from what the framework renders, or the parser resolved it. The
    /// HTML parser never sets it.
    #[serde(default)]
    pub value_decoded: Option<bool>,
    /// The value written in the markup with its character references decoded (TS `MLAttr#value`), when it has any: see
    /// [`Self::decode_value`].
    #[serde(skip)]
    pub decoded_value: Option<String>,
    /// How the character references of the value are decoded: that of the element that the attribute is one of.
    #[serde(skip)]
    pub value_decoding: AttrValueDecoding,
    /// TS `MLASTHTMLAttr#isUnescapedValue` (`!=` of Pug): the value is output without the escape of its characters, so
    /// that the HTML parser of the browser reads its character references.
    #[serde(default)]
    pub is_unescaped_value: Option<bool>,
    /// TS `MLAttr#isSpread` (`packages/@markuplint/ml-core/src/ml-dom/node/attr.ts`) of an attribute that is not a spread of the syntax tree: the spec says that
    /// the directive is one (`DirectivePattern#isSpread`, `v-bind="obj"` of Vue), as it gives the
    /// element the attributes of an object that the template does not show. The name of the attribute stays as
    /// written. A spread of the syntax tree is [`MLASTAttr::Spread`]; [`MLASTAttr::is_spread`] is the
    /// answer for both.
    #[serde(default)]
    pub is_spread: Option<bool>,
    /// TS `MLAttr#spreadOverridesWritten` (`DirectivePattern#spreadOverridesWritten`): the spread overrides an
    /// attribute of the same name wherever that one is written (`x-bind="obj"` of Alpine.js), not only the ones
    /// before it. [`MLASTAttr::spread_overrides_written`] is the answer for every attribute.
    #[serde(default)]
    pub spread_overrides_written: Option<bool>,
    /// TS `MLAttr#isInnerHTML` (`DirectivePattern#isInnerHTML`): the attribute replaces the children of the element
    /// with markup that the template does not show (`v-html`, `x-html`, `dangerouslySetInnerHTML`).
    #[serde(default, rename = "isInnerHTML")]
    pub is_inner_html: Option<bool>,
    /// The code of the value when it is nothing but a literal (TS `literalToExpression` of
    /// `MLAttr#literal`: `false`, `"x"`, `0`). The value of a component's attribute is the string
    /// form of the literal, which a string `"false"` and a boolean `false` share, so the code is what
    /// tells them apart when a pretender forwards the attribute (`{ fromAttr }`).
    #[serde(default)]
    pub literal_expression: Option<String>,
    /// TS `MLDocument#isComponentName` of the value, as the document folds it for a tag name: whether the element
    /// that the attribute names (`as="Tabs.Root"`) is a component. The rule is a function of the parser, so the TS
    /// side asks it and sends the answer; absent, the form that most languages share tells
    /// (`markuplint_rules::pretending`).
    #[serde(default)]
    pub is_component_name: Option<bool>,
    #[serde(default)]
    pub is_directive: Option<bool>,
    #[serde(default)]
    pub potential_name: Option<String>,
    #[serde(default)]
    pub potential_value: Option<String>,
    #[serde(default)]
    pub value_type: Option<String>,
    /// How the DOM keys the name of this attribute (TS `MLAttr#keyOf`). `DomArena::set_settings`
    /// decides it from the settings of the parser and the element; `None` is what the HTML parser
    /// does ([`AttrNameFold::of_parser`]).
    #[serde(skip)]
    pub name_fold: Option<AttrNameFold>,
    #[serde(default)]
    pub candidate: Option<String>,
    pub is_duplicatable: bool,
    /// What the directive pattern of the spec that resolved the name says of a repeat (TS
    /// `MLAttr#duplicateKey`); `None` when no pattern matched.
    #[serde(default)]
    pub directive_key: Option<DirectiveKey>,
}

impl MLASTHTMLAttr {
    /// Whether the value is one that is written in the markup, whose character references the language decodes (TS
    /// `MLAttr#locateInValue` is not null): not code, not a directive, and not a value that the parser or the framework
    /// gives.
    #[must_use]
    pub fn is_markup_value(&self) -> bool {
        self.potential_value.is_none()
            && self.value_decoded != Some(true)
            && self.is_expression_value != Some(true)
            && self.is_directive != Some(true)
    }

    /// Makes the attribute one of an element of `element_type` in `namespace`, which decides the key of its name, which
    /// of two attributes of one name the element has, and how its value is decoded. It is done again when the attribute
    /// becomes one of another element (a pretender that takes it over).
    pub fn belong_to(&mut self, element_type: &ElementType, namespace: &NamespaceURI, settings: &DocumentSettings) {
        let is_expression = self.is_expression_value == Some(true);
        self.name_fold = Some(AttrNameFold::of(settings, element_type, namespace, is_expression));
        self.is_set_through_dom_api = settings.attr_name_route.is_dom_api(is_expression);
        self.keeps_last = settings.duplicate_attr_precedence_of(element_type) == DuplicateAttrPrecedence::Last;
        self.decode_value(settings.attr_value_decoding_of(element_type));
    }

    /// Decodes the value as `decoding` says.
    pub fn decode_value(&mut self, decoding: AttrValueDecoding) {
        self.value_decoding = decoding;
        self.decoded_value = if self.value.raw.contains('&') {
            self.markup_value().map(|decoded| decoded.value)
        } else {
            None
        };
    }

    /// The value with where each character of it is written, when it is written in the markup ([`Self::is_markup_value`]).
    #[must_use]
    pub fn markup_value(&self) -> Option<DecodedAttrValue> {
        self.is_markup_value()
            .then(|| decode_attr_value(&self.value.raw, self.value_decoding))
    }
}

/// The part of a matching directive pattern that decides what `no-duplicate-attr` compares
/// (TS `DirectiveResolution#duplicateKey` and `duplicateKeyFolds`).
#[derive(Debug, Clone, Default, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DirectiveKey {
    /// The key the pattern declares; `None` when it says nothing of it.
    #[serde(default)]
    pub key: Option<String>,
    /// The pattern never counts a repeat (a declared `null` key).
    #[serde(default)]
    pub never: bool,
    /// The declared key is the name of an attribute, which the element folds.
    #[serde(default)]
    pub folds: bool,
}

/// How two spellings of an attribute name are one attribute: the key that TS `MLAttr#keyOf`
/// gives a name. It is up to how the name gets into the DOM and to the element.
///
/// - <https://html.spec.whatwg.org/multipage/parsing.html#attribute-name-state>
/// - <https://html.spec.whatwg.org/multipage/parsing.html#adjust-svg-attributes>
/// - <https://dom.spec.whatwg.org/#dom-element-setattribute>
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum AttrNameFold {
    /// An element of the HTML namespace that the HTML parser reads: the ASCII letters fold.
    Ascii,
    /// An element of the HTML namespace whose attributes code sets (`setAttribute`): the ASCII
    /// letters fold, but a name with a capital letter is a prop of the framework (`defaultValue` of
    /// React), which only its exact spelling names (TS `MLAttr#isFrameworkPropName`).
    DomApi,
    /// An element of SVG that the HTML parser reads: the ASCII letters fold, and the parser restores the case of the
    /// names that SVG writes in another (`viewbox` is `viewBox`).
    Svg,
    /// The same for `MathML` (`definitionurl` is `definitionURL`).
    MathMl,
    /// The name as written: an element of SVG or `MathML` whose attributes code sets, or the prop
    /// of a component.
    Exact,
    /// The prop of a Vue component: the camelCase of the name (`my-label` is `myLabel`).
    VueProp,
}

impl AttrNameFold {
    /// TS `MLAttr#nameCaseInsensitive`: a selector names the attribute without regard to ASCII case.
    #[must_use]
    pub fn is_case_insensitive(self) -> bool {
        matches!(self, Self::Ascii | Self::DomApi)
    }

    /// What the HTML parser does with the name of an attribute of an element in `namespace`.
    #[must_use]
    pub fn of_parser(namespace: &NamespaceURI) -> Self {
        match namespace {
            NamespaceURI::SVG => Self::Svg,
            NamespaceURI::MathML => Self::MathMl,
            NamespaceURI::XHTML | NamespaceURI::XLink => Self::Ascii,
        }
    }

    /// TS `MLAttr#keyOf`: how an attribute is keyed, by the settings of the parser, the element
    /// and whether the value of the attribute is written as code.
    #[must_use]
    pub fn of(
        settings: &DocumentSettings,
        element_type: &ElementType,
        namespace: &NamespaceURI,
        is_expression_value: bool,
    ) -> Self {
        if *element_type == ElementType::Authored {
            return if settings.component_name_variants {
                Self::VueProp
            } else {
                Self::Exact
            };
        }
        match (namespace, settings.attr_name_route.is_dom_api(is_expression_value)) {
            (_, false) => Self::of_parser(namespace),
            (NamespaceURI::XHTML, true) => Self::DomApi,
            (_, true) => Self::Exact,
        }
    }
}

/// Corresponds to `MLASTSpreadAttr` in TS.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MLASTSpreadAttr {
    pub uuid: String,
    pub raw: String,
    pub offset: usize,
    pub line: u32,
    pub col: u32,
    pub node_name: String,
}

/// Corresponds to `MLASTParseError` in TS: a non-fatal parse error the parser
/// reported, which does not abort linting but which rules can read.
#[derive(Debug, Clone, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct MLASTParseError {
    /// The parse error code, kebab-case (parse5's `ERR` names).
    pub code: String,
    pub start_offset: usize,
    pub start_line: u32,
    pub start_col: u32,
    pub end_offset: usize,
    pub end_line: u32,
    pub end_col: u32,
    pub raw: String,
}

/// Corresponds to `MLASTToken` in TS.
#[derive(Debug, Clone, Deserialize)]
pub struct MLASTToken {
    pub uuid: String,
    pub raw: String,
    pub offset: usize,
    pub line: u32,
    pub col: u32,
}

/// Corresponds to `ElementType` in TS.
#[derive(Debug, Clone, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "kebab-case")]
pub enum ElementType {
    Html,
    WebComponent,
    Authored,
}

/// Corresponds to `NamespaceURI` in TS.
#[derive(Debug, Clone, Deserialize, Serialize, PartialEq, Eq)]
pub enum NamespaceURI {
    #[serde(rename = "http://www.w3.org/1999/xhtml")]
    XHTML,
    #[serde(rename = "http://www.w3.org/2000/svg")]
    SVG,
    #[serde(rename = "http://www.w3.org/1998/Math/MathML")]
    MathML,
    #[serde(rename = "http://www.w3.org/1999/xlink")]
    XLink,
}

/// Corresponds to `Namespace` in TS.
#[derive(Debug, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Namespace {
    Html,
    Svg,
    Mml,
    Xlink,
}

/// `serde_json` has a default recursion limit of 128. For deeply nested
/// documents, consider using `parse_mlast_deep` instead.
///
/// # Errors
///
/// Returns an error if the JSON string is not valid MLAST.
pub fn parse_mlast(json: &str) -> Result<MLASTDocument, serde_json::Error> {
    serde_json::from_str(json)
}

/// How many levels of JSON the engine reads when it reads without the limit of `serde_json`
/// ([`parse_mlast_deep`], [`parse_document_settings`]). An element is two levels (its node and its
/// `childNodes`), so a document can nest about 256 elements: the levels around the nodes and the structures
/// inside a node (`attributes`) are counted too.
///
/// Without the limit (128 levels, which is 64 elements) the depth of the JSON is the depth of the native
/// stack: reading, building the DOM and a rule that walks the ancestors recurse once per element, which is
/// about 12 KB per element in a debug build. A thread of 2 MB overflows at 170 elements, one of 4 MB (the
/// default of a Node.js worker) at 340 and one of 8 MB at 680, measured on `lint_from_json` with twelve rules
/// that walk the tree. A stack overflow aborts the process instead of returning an error, so a document that
/// is deeper than this is refused before it is read. A release build, which uses less stack, was not measured.
pub const MAX_JSON_DEPTH: usize = 512;

/// Refuses JSON that nests more than [`MAX_JSON_DEPTH`] levels, without reading it: the text is scanned for
/// its brackets, and the ones in a string are skipped.
fn check_json_depth(json: &str) -> Result<(), serde_json::Error> {
    let mut depth = 0_usize;
    let mut in_string = false;
    let mut escaped = false;
    for &byte in json.as_bytes() {
        if in_string {
            if escaped {
                escaped = false;
            } else if byte == b'\\' {
                escaped = true;
            } else if byte == b'"' {
                in_string = false;
            }
            continue;
        }
        match byte {
            b'"' => in_string = true,
            b'[' | b'{' => {
                depth += 1;
                if depth > MAX_JSON_DEPTH {
                    return Err(serde::de::Error::custom(format!(
                        "the document is nested too deeply to be read: more than {MAX_JSON_DEPTH} levels of its syntax tree (about {} elements deep)",
                        MAX_JSON_DEPTH / 2
                    )));
                }
            }
            b']' | b'}' => depth = depth.saturating_sub(1),
            _ => {}
        }
    }
    Ok(())
}

/// The settings the parser sent next to the nodes; see [`DocumentSettings`].
///
/// It reads the same text as [`parse_mlast_deep`], so it has the same limit ([`MAX_JSON_DEPTH`]): the nodes
/// that it skips are as deep as the document.
///
/// # Errors
///
/// Returns an error if the JSON string is not valid JSON, it is nested more than [`MAX_JSON_DEPTH`] levels,
/// or a setting has an unknown value.
pub fn parse_document_settings(json: &str) -> Result<DocumentSettings, serde_json::Error> {
    check_json_depth(json)?;
    let mut deserializer = serde_json::Deserializer::from_str(json);
    deserializer.disable_recursion_limit();
    serde::Deserialize::deserialize(&mut deserializer)
}

/// For deeply nested documents that exceed `serde_json`'s default 128-level
/// recursion limit, up to [`MAX_JSON_DEPTH`] levels.
///
/// # Errors
///
/// Returns an error if the JSON string is not valid MLAST or it is nested more than [`MAX_JSON_DEPTH`] levels.
pub fn parse_mlast_deep(json: &str) -> Result<MLASTDocument, serde_json::Error> {
    check_json_depth(json)?;
    let mut deserializer = serde_json::Deserializer::from_str(json);
    deserializer.disable_recursion_limit();
    serde::Deserialize::deserialize(&mut deserializer)
}
