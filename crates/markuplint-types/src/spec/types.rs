//! These types mirror the TypeScript definitions in `@markuplint/ml-spec/src/types/`.
//! Fields marked with `serde_json::Value` are intentionally untyped — see the inline
//! comments for each field explaining when they will be typed (tracked in #3521).

use std::collections::HashMap;

use serde::Deserialize;
use serde_json::Value;

// ============================================================
// Typed enums
// ============================================================

/// TS: `true | { alt: string }`
#[derive(Debug, Deserialize)]
#[serde(untagged)]
pub enum Obsolete {
    Flag(bool),
    Info { alt: String },
}

/// TS: `false | string` — implicit ARIA role.
#[derive(Debug, Deserialize)]
#[serde(untagged)]
pub enum ImplicitRole {
    None(bool),
    Role(String),
}

/// TS: `AttributeCondition = string | [string, ...string[]]`
#[derive(Debug, Clone, Deserialize)]
#[serde(untagged)]
pub enum AttributeCondition {
    Single(String),
    Multiple(Vec<String>),
}

/// TS: `bool | AttributeCondition`
#[derive(Debug, Clone, Deserialize)]
#[serde(untagged)]
pub enum AttributeRequired {
    Flag(bool),
    Conditional(AttributeCondition),
}

/// TS: `'property' | 'state'`
#[derive(Debug, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ARIAPropertyType {
    Property,
    State,
}

/// TS: `ARIAAttributeValue` — 10 literal string union.
#[derive(Debug, Deserialize)]
pub enum ARIAAttributeValue {
    #[serde(rename = "true/false")]
    TrueFalse,
    #[serde(rename = "tristate")]
    Tristate,
    #[serde(rename = "true/false/undefined")]
    TrueFalseUndefined,
    #[serde(rename = "ID reference")]
    IdReference,
    #[serde(rename = "ID reference list")]
    IdReferenceList,
    #[serde(rename = "integer")]
    Integer,
    #[serde(rename = "number")]
    Number,
    #[serde(rename = "string")]
    StringValue,
    #[serde(rename = "token")]
    Token,
    #[serde(rename = "token list")]
    TokenList,
    #[serde(rename = "URI")]
    Uri,
}

/// TS: `'idl' | 'both'`
#[derive(Debug, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum AcceptedAttrNames {
    Idl,
    Both,
}

/// TS: `'string' | 'number' | 'boolean' | 'code'`
#[derive(Debug, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum DirectiveValueType {
    String,
    Number,
    Boolean,
    Code,
}

/// TS: `true | readonly string[]`
#[derive(Debug, Deserialize)]
#[serde(untagged)]
pub enum IsDuplicatable {
    All(bool),
    Specific(Vec<String>),
}

// ============================================================
// Top-level spec
// ============================================================

#[derive(Debug, Deserialize)]
pub struct MLMLSpec {
    pub def: SpecDefs,
    pub specs: Vec<ElementSpec>,
    #[serde(default, rename = "directivePatterns")]
    pub directive_patterns: Vec<DirectivePattern>,
    #[serde(default, rename = "acceptedAttrNames")]
    pub accepted_attr_names: Option<AcceptedAttrNames>,
    /// TS `MLMLSpec.templateContent`: where the `template` element of a framework puts its
    /// children. `in-place` (React, Vue) keeps them in the element itself, so such a `template` is
    /// not an HTML `template` element; absent or `separate-tree` is the HTML behavior.
    #[serde(default, rename = "templateContent")]
    pub template_content: Option<TemplateContent>,
    /// TS `MLMLSpec.movedToHead`: selectors of the elements that the framework places in the
    /// `<head>` wherever they are written, so the parent they are written in does not contain them.
    #[serde(default, rename = "movedToHead")]
    pub moved_to_head: Option<Vec<String>>,
    /// What [`super::attr_specs::get_attr_specs_list`] built for each element.
    #[serde(skip)]
    pub attr_specs_cache: super::attr_specs::AttrSpecsCache,
}

/// See [`MLMLSpec::template_content`].
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum TemplateContent {
    SeparateTree,
    InPlace,
}

#[derive(Debug, Deserialize)]
pub struct SpecDefs {
    /// Value remains `Value` — complex nested structure with 15+ known keys.
    /// Will be typed when global attr merging is implemented (#3521).
    #[serde(rename = "#globalAttrs")]
    pub global_attrs: HashMap<String, HashMap<String, Value>>,
    #[serde(rename = "#aria")]
    pub aria: ARIAVersions,
    #[serde(rename = "#contentModels")]
    pub content_models: HashMap<String, Vec<String>>,
}

#[derive(Debug, Deserialize)]
pub struct ARIAVersions {
    #[serde(rename = "1.3")]
    pub v1_3: ARIASpec,
    #[serde(rename = "1.2")]
    pub v1_2: ARIASpec,
    #[serde(rename = "1.1")]
    pub v1_1: ARIASpec,
}

#[derive(Debug, Deserialize)]
pub struct ARIASpec {
    pub roles: Vec<ARIARoleInSchema>,
    /// WAI-ARIA Graphics Module roles.
    #[serde(default, rename = "graphicsRoles")]
    pub graphics_roles: Vec<ARIARoleInSchema>,
    /// DPUB-ARIA (Digital Publishing) roles.
    #[serde(default, rename = "dpubRoles")]
    pub dpub_roles: Vec<ARIARoleInSchema>,
    pub props: Vec<ARIAProperty>,
}

// ============================================================
// Element spec
// ============================================================

#[derive(Debug, Deserialize)]
pub struct ElementSpec {
    pub name: String,
    #[serde(default)]
    pub namespace: Option<String>,
    #[serde(default)]
    pub cite: String,
    #[serde(default)]
    pub experimental: Option<bool>,
    /// TS: `true | { alt: string }`
    #[serde(default)]
    pub obsolete: Option<Obsolete>,
    #[serde(default)]
    pub deprecated: Option<bool>,
    #[serde(default, rename = "nonStandard")]
    pub non_standard: Option<bool>,
    /// Remains `Value` — deserialized on demand via `get_content_model()`.
    #[serde(default, rename = "contentModel")]
    pub content_model: Value,
    /// Remains `Value` — 15+ known keys + pattern properties (#3521).
    #[serde(default, rename = "globalAttrs")]
    pub global_attrs: HashMap<String, Value>,
    #[serde(default)]
    pub attributes: HashMap<String, Attribute>,
    #[serde(default)]
    pub aria: ElementARIA,
    #[serde(default, rename = "possibleToAddProperties")]
    pub possible_to_add_properties: Option<bool>,
}

// ============================================================
// Attribute
// ============================================================

#[derive(Debug, Clone, Deserialize)]
pub struct Attribute {
    /// Populated during resolution, not always present in the source JSON.
    #[serde(default)]
    pub name: Option<String>,
    /// Remains `Value` — 900+ CSS property keyword types as discriminated union.
    /// Will be typed in Phase 8-9.
    #[serde(default, rename = "type")]
    pub attr_type: Value,
    #[serde(default, rename = "caseSensitive")]
    pub case_sensitive: Option<bool>,
    #[serde(default)]
    pub experimental: Option<bool>,
    #[serde(default)]
    pub obsolete: Option<bool>,
    #[serde(default)]
    pub deprecated: Option<bool>,
    /// TS `deprecatedWhen`: the attribute is `deprecated` for the elements that one of the selectors
    /// matches (the "obsolete but conforming" features of the HTML Standard depend on a value or on
    /// another attribute). `deprecated: true` is the unconditional one.
    #[serde(default, rename = "deprecatedWhen")]
    pub deprecated_when: Option<AttributeCondition>,
    #[serde(default, rename = "nonStandard")]
    pub non_standard: Option<bool>,
    /// TS `sameValueAs`: the name of another attribute of the same element whose value this attribute
    /// has to have, compared as ASCII case-insensitive strings (`xml:lang` has the value of `lang`).
    #[serde(default, rename = "sameValueAs")]
    pub same_value_as: Option<String>,
    #[serde(default, rename = "defaultValue")]
    pub default_value: Option<String>,
    /// TS: `bool | AttributeCondition`
    #[serde(default)]
    pub required: Option<AttributeRequired>,
    /// At least one of these attributes must be present.
    /// E.g., `img[src]` has `requiredEither: ["srcset"]` — either `src` or `srcset` is required.
    #[serde(default, rename = "requiredEither")]
    pub required_either: Option<Vec<String>>,
    /// TS: `AttributeCondition` (CSS selector string or array of selector strings).
    #[serde(default)]
    pub condition: Option<AttributeCondition>,
    /// Remains `Value` — open dictionary `{[k: string]: unknown}`.
    #[serde(default, rename = "sameStates")]
    pub same_states: Option<Value>,
    /// TS: `AttributeCondition`
    #[serde(default)]
    pub ineffective: Option<AttributeCondition>,
    #[serde(default, rename = "animationType")]
    pub animation_type: Option<String>,
    #[serde(default, rename = "noUse")]
    pub no_use: Option<bool>,
    /// TS `clockValueNotGreaterThan`: the name of another attribute of the same element whose SMIL
    /// clock value this attribute's must not be greater than (`min` of an animation and `max`).
    #[serde(default, rename = "clockValueNotGreaterThan")]
    pub clock_value_not_greater_than: Option<String>,
    /// TS `experimentalValues`: the values of the attribute that are experimental features.
    #[serde(default, rename = "experimentalValues")]
    pub experimental_values: Option<Vec<String>>,
    /// TS `experimentalTokens`: the tokens of a list value that are experimental features.
    #[serde(default, rename = "experimentalTokens")]
    pub experimental_tokens: Option<Vec<String>>,
    /// TS `inherited`: the attribute is a presentation attribute of an inherited property, so an
    /// element that leaves it out takes its parent's value, not the default value.
    #[serde(default)]
    pub inherited: Option<bool>,
    /// TS `presentationAttribute`: the attribute is a presentation attribute of SVG, which takes the
    /// CSS-wide keywords as its property does.
    #[serde(default, rename = "presentationAttribute")]
    pub presentation_attribute: Option<bool>,
    /// TS `animatable`.
    #[serde(default)]
    pub animatable: Option<bool>,
}

impl Attribute {
    /// `{ ...self, ...own }`: the fields `own` has replace those of `self` (TS spreads the
    /// attribute an element defines over the global one).
    pub fn overlay(&mut self, own: &Attribute) {
        if !own.attr_type.is_null() {
            self.attr_type = own.attr_type.clone();
        }
        macro_rules! take {
            ($($field:ident),*) => {
                $(if own.$field.is_some() {
                    self.$field = own.$field.clone();
                })*
            };
        }
        take!(
            case_sensitive,
            experimental,
            obsolete,
            deprecated,
            deprecated_when,
            non_standard,
            same_value_as,
            default_value,
            required,
            required_either,
            condition,
            same_states,
            ineffective,
            animation_type,
            no_use,
            clock_value_not_greater_than,
            experimental_values,
            experimental_tokens,
            inherited,
            presentation_attribute,
            animatable
        );
    }
}

// ============================================================
// ARIA types
// ============================================================

#[derive(Debug, Default, Deserialize)]
pub struct ElementARIA {
    /// TS: `false | string`
    #[serde(default, rename = "implicitRole")]
    pub implicit_role: Option<ImplicitRole>,
    /// Remains `Value` — complex 3-way union: `bool | (string | {name, deprecated})[] | AAMInfo`.
    /// Will be typed in Phase 2-3 (ARIA computation).
    #[serde(default, rename = "permittedRoles")]
    pub permitted_roles: Option<Value>,
    /// Remains `Value` — `{ "aria-*": string }`; typed by the consumer
    /// (`markuplint-rules`' `aria_check`).
    #[serde(default, rename = "implicitProperties")]
    pub implicit_properties: Option<Value>,
    /// Remains `Value` — `false | { global?, role?, only?, without? }`; typed by the
    /// consumer (`markuplint-rules`' `aria_check`).
    #[serde(default)]
    pub properties: Option<Value>,
    #[serde(default, rename = "namingProhibited")]
    pub naming_prohibited: Option<bool>,
    /// Keys are CSS selectors; the values stay `Value` (the same override shape as
    /// [`ElementARIAVersionBlock`] without `conditions`). Source order is kept because
    /// a TS `getARIA()` applies every matching condition in object order, so a later
    /// match wins.
    #[serde(default)]
    pub conditions: Option<ARIAConditions>,
    #[serde(default, rename = "1.1")]
    pub v1_1: Option<ElementARIAVersionBlock>,
    #[serde(default, rename = "1.2")]
    pub v1_2: Option<ElementARIAVersionBlock>,
    #[serde(default, rename = "1.3")]
    pub v1_3: Option<ElementARIAVersionBlock>,
}

/// The ARIA-version-specific override block of an element (`aria["1.1"]` etc.).
///
/// Same shape as [`ElementARIA`] minus the version blocks, except that `conditions`
/// may also be `false`, which removes the base conditions for that version.
#[derive(Debug, Default, Deserialize)]
pub struct ElementARIAVersionBlock {
    #[serde(default, rename = "implicitRole")]
    pub implicit_role: Option<ImplicitRole>,
    #[serde(default, rename = "permittedRoles")]
    pub permitted_roles: Option<Value>,
    #[serde(default, rename = "implicitProperties")]
    pub implicit_properties: Option<Value>,
    #[serde(default)]
    pub properties: Option<Value>,
    #[serde(default, rename = "namingProhibited")]
    pub naming_prohibited: Option<bool>,
    #[serde(default)]
    pub conditions: Option<ARIAConditionsOrFalse>,
}

/// TS: `ConditionsOrFalse = false | Conditions`.
#[derive(Debug, Deserialize)]
#[serde(untagged)]
pub enum ARIAConditionsOrFalse {
    /// `false` removes the base conditions; `true` is not valid spec data and is
    /// treated as absent by the consumer.
    Flag(bool),
    Conditions(ARIAConditions),
}

/// `{ [selector]: override }` with the keys kept in source order.
///
/// A `HashMap` or `serde_json::Map` would lose that order (the latter sorts keys
/// without the `preserve_order` feature, which this workspace does not enable).
#[derive(Debug, Default)]
pub struct ARIAConditions(Vec<(String, Value)>);

impl ARIAConditions {
    pub fn iter(&self) -> std::slice::Iter<'_, (String, Value)> {
        self.0.iter()
    }

    #[must_use]
    pub fn is_empty(&self) -> bool {
        self.0.is_empty()
    }
}

impl<'a> IntoIterator for &'a ARIAConditions {
    type Item = &'a (String, Value);
    type IntoIter = std::slice::Iter<'a, (String, Value)>;

    fn into_iter(self) -> Self::IntoIter {
        self.0.iter()
    }
}

impl<'de> Deserialize<'de> for ARIAConditions {
    fn deserialize<D: serde::Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        struct OrderedVisitor;

        impl<'de> serde::de::Visitor<'de> for OrderedVisitor {
            type Value = ARIAConditions;

            fn expecting(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
                f.write_str("a map of selector to ARIA override")
            }

            fn visit_map<A: serde::de::MapAccess<'de>>(self, mut map: A) -> Result<Self::Value, A::Error> {
                let mut entries = Vec::with_capacity(map.size_hint().unwrap_or(0));
                while let Some(entry) = map.next_entry::<String, Value>()? {
                    entries.push(entry);
                }
                Ok(ARIAConditions(entries))
            }
        }

        deserializer.deserialize_map(OrderedVisitor)
    }
}

#[derive(Debug, Deserialize, PartialEq)]
pub struct ARIARoleInSchema {
    pub name: String,
    #[serde(default, rename = "isAbstract")]
    pub is_abstract: Option<bool>,
    #[serde(default)]
    pub deprecated: Option<bool>,
    #[serde(default)]
    pub generalization: Vec<String>,
    #[serde(default, rename = "requiredAccessibilityParentRole")]
    pub required_accessibility_parent_role: Vec<String>,
    #[serde(default, rename = "allowedAccessibilityChildRoles")]
    pub allowed_accessibility_child_roles: Vec<String>,
    #[serde(default, rename = "accessibleNameRequired")]
    pub accessible_name_required: Option<bool>,
    #[serde(default, rename = "accessibleNameFromAuthor")]
    pub accessible_name_from_author: Option<bool>,
    #[serde(default, rename = "accessibleNameFromContent")]
    pub accessible_name_from_content: Option<bool>,
    #[serde(default, rename = "accessibleNameProhibited")]
    pub accessible_name_prohibited: Option<bool>,
    #[serde(default, rename = "childrenPresentational")]
    pub children_presentational: Option<bool>,
    #[serde(default, rename = "ownedProperties")]
    pub owned_properties: Vec<ARIARoleOwnedProperty>,
    #[serde(default, rename = "prohibitedProperties")]
    pub prohibited_properties: Vec<String>,
}

#[derive(Debug, Deserialize, PartialEq)]
pub struct ARIARoleOwnedProperty {
    pub name: String,
    #[serde(default)]
    pub inherited: Option<bool>,
    #[serde(default)]
    pub required: Option<bool>,
    /// Qualifies `required: true`: the property is required only while the condition
    /// holds. The only value in the spec data is `"focusable"` (`aria-valuenow` of
    /// `separator`), resolved with `mayBeFocusable` by `require-aria-prop`.
    #[serde(default, rename = "requiredCondition")]
    pub required_condition: Option<String>,
    #[serde(default)]
    pub deprecated: Option<bool>,
}

#[derive(Debug, Deserialize)]
pub struct ARIAProperty {
    pub name: String,
    #[serde(rename = "type")]
    pub prop_type: ARIAPropertyType,
    #[serde(default)]
    pub deprecated: Option<bool>,
    #[serde(default, rename = "isGlobal")]
    pub is_global: Option<bool>,
    pub value: ARIAAttributeValue,
    #[serde(default, rename = "conditionalValue")]
    pub conditional_value: Option<Vec<ConditionalARIAValue>>,
    #[serde(default, rename = "enum")]
    pub enum_values: Vec<String>,
    #[serde(default, rename = "defaultValue")]
    pub default_value: Option<String>,
    #[serde(default, rename = "equivalentHtmlAttrs")]
    pub equivalent_html_attrs: Option<Vec<EquivalentHtmlAttr>>,
}

#[derive(Debug, Deserialize)]
pub struct ConditionalARIAValue {
    pub role: Vec<String>,
    pub value: ARIAAttributeValue,
}

#[derive(Debug, Deserialize)]
pub struct EquivalentHtmlAttr {
    #[serde(rename = "htmlAttrName")]
    pub html_attr_name: String,
    #[serde(default, rename = "isNotStrictEquivalent")]
    pub is_not_strict_equivalent: Option<bool>,
    /// The state of the element that the attribute gives the property in (`"editable"`: the editable state of
    /// `contenteditable`, which needs the ancestors of the element). `None`: the attribute gives it wherever it is.
    #[serde(default)]
    pub condition: Option<String>,
    /// `None` matches any value.
    pub value: Option<String>,
}

// ============================================================
// Directive pattern
// ============================================================

#[derive(Debug, Deserialize)]
pub struct DirectivePattern {
    pub pattern: String,
    #[serde(default)]
    pub flags: Option<String>,
    /// Template for the resolved name; uses `$1`, `$2` capture-group references.
    #[serde(default, rename = "potentialName")]
    pub potential_name: Option<String>,
    #[serde(default, rename = "isDirective")]
    pub is_directive: Option<bool>,
    #[serde(default, rename = "isDynamicValue")]
    pub is_dynamic_value: Option<bool>,
    #[serde(default, rename = "valueType")]
    pub value_type: Option<DirectiveValueType>,
    /// TS: `true | readonly string[]`
    #[serde(default, rename = "isDuplicatable")]
    pub is_duplicatable: Option<IsDuplicatable>,
}
