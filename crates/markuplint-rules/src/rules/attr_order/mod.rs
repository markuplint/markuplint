//! `attr-order` rule: attributes appear in a configured (by default alphabetical) order.
//!
//! The fix rewrites the attribute list in the expected order (see [`reorder_fix`]).

use std::cmp::Ordering;
use std::collections::HashSet;

use markuplint_core::mlast::{MLASTAttr, MLASTHTMLAttr};
use markuplint_dom::arena::DomArena;
use markuplint_types::spec::types::MLMLSpec;
use serde_json::Value;

use crate::aria_check::attr_name;
use crate::attr_name_key::AttrNames;
use crate::create_message::Kw;
use crate::fix::Fix;
use crate::rule::{Rule, RuleConfigSet};
use crate::violation::{Severity, Violation};

#[cfg(test)]
mod tests;

pub struct AttrOrder;

/// TS `SortOrder`.
enum SortOrder {
    Alphabetical,
    SourceOrder,
    /// The listed names first, in list order. A non-string item takes a position
    /// but matches no attribute, as in TS `order.indexOf(name)`.
    Fixed(Vec<Option<String>>),
    /// An order string TS does not recognise: every pair compares equal.
    Unknown,
}

/// TS `CompiledEntry.match`.
enum Matcher<'s> {
    Name(String),
    Pattern(std::rc::Rc<markuplint_types::check::js_regex::JsRegex>),
    /// The `global` and `event` groups: membership in a set of names from the spec.
    InSet(&'s GroupNames),
    Aria,
    Role,
    Data,
    Spread,
    Never,
}

/// TS `CompiledEntry`; its position in the list is the TS `entryIndex`.
struct CompiledEntry<'s> {
    order: SortOrder,
    matcher: Matcher<'s>,
}

/// TS `AttrInfo`.
struct AttrInfo<'a> {
    /// The name as written (`pattern`, messages).
    name: &'a str,
    /// TS `namespaceKeyOf`: the name the DOM gives the attribute, which the alphabetical order
    /// and the predefined groups go by.
    key: String,
    /// What the DOM makes of the names of the configuration (TS `MLAttr#isNamedBy`).
    names: &'a AttrNames<'a>,
    index: usize,
    is_spread: bool,
    /// TS `scopeNode` (`nameNode ?? spacesBeforeName`) as `(line, col, raw)`: absent
    /// for a spread attribute, which has neither token.
    scope: Option<(u32, u32, &'a str)>,
    /// The attribute whose tokens the fix moves; absent for a spread attribute, which has
    /// none (TS reads empty text from its absent tokens).
    tokens: Option<&'a MLASTHTMLAttr>,
}

impl AttrInfo<'_> {
    /// TS `attr.isNamedBy(name)`: a spread attribute is named `#spread`.
    fn is_named_by(&self, name: &str) -> bool {
        self.tokens
            .map_or(name == "#spread", |attr| self.names.is_named_by(attr, name))
    }

    /// TS `spacing`: the whitespace before the name.
    fn spacing(&self) -> &str {
        self.tokens.map_or("", |attr| attr.spaces_before_name.raw.as_str())
    }

    /// TS `buildAttrContent`: everything after the whitespace before the name.
    fn content(&self) -> String {
        self.tokens.map_or_else(String::new, |attr| {
            [
                &attr.name,
                &attr.spaces_before_equal,
                &attr.equal,
                &attr.spaces_after_equal,
                &attr.start_quote,
                &attr.value,
                &attr.end_quote,
            ]
            .iter()
            .map(|token| token.raw.as_str())
            .collect()
        })
    }
}

/// TS `getAttrRange` and the replacement the fix puts there: the attributes in `sorted`
/// order, each position keeping the whitespace the attribute that stood there had. The
/// range runs from the first attribute's leading whitespace to the end of the last
/// attribute's last token with text. `None` when either end is a spread attribute, which
/// has no tokens to measure from — TS makes the same fix a no-op.
fn reorder_fix(infos: &[AttrInfo<'_>], sorted: &[usize]) -> Option<Fix> {
    let first = infos.first()?.tokens?;
    let last = infos.last()?.tokens?;
    let last_token = [
        &last.end_quote,
        &last.value,
        &last.start_quote,
        &last.spaces_after_equal,
        &last.equal,
        &last.spaces_before_equal,
        &last.name,
        &last.spaces_before_name,
    ]
    .into_iter()
    .find(|token| !token.raw.is_empty())?;

    let mut text = String::new();
    for (slot, &moved) in infos.iter().zip(sorted) {
        text.push_str(slot.spacing());
        text.push_str(&infos[moved].content());
    }
    Some(Fix::replace_range(
        first.spaces_before_name.offset,
        last_token.offset + last_token.raw.len(),
        text,
    ))
}

impl Rule for AttrOrder {
    fn id(&self) -> &'static str {
        "attr-order"
    }

    /// Matches TS `createRule({ defaultSeverity: 'warning' })`.
    fn default_severity(&self) -> Severity {
        Severity::Warning
    }

    fn verify(&self, arena: &DomArena, spec: &MLMLSpec, config: &RuleConfigSet) -> Vec<Violation> {
        let global_attrs = spec_attr_names(spec, "#HTMLGlobalAttrs");
        let event_attrs = spec_attr_names(spec, "#GlobalEventAttrs");
        let tr = config.translator();
        let mut violations = Vec::new();

        for (node_id, el) in arena.elements() {
            let rule_config = config.get(node_id);
            // An attribute that a pretender made is not in the source, so it has no place in the
            // order of it
            let attrs: Vec<&MLASTAttr> = el
                .attributes
                .iter()
                .filter(|attr| !crate::pretending::is_pretended_attr(attr))
                .collect();
            if rule_config.disabled || attrs.len() <= 1 {
                continue;
            }

            let alphabetical = rule_config
                .options
                .get("alphabetical")
                .and_then(Value::as_bool)
                .unwrap_or(true);
            let ms = if rule_config.severity == Severity::Error {
                "must"
            } else {
                "should"
            };
            // TS `defaultValue: []`: `true` (or anything that is not a list) is the empty
            // list, which means "alphabetical only".
            let entries: &[Value] = rule_config.value.as_array().map_or(&[], Vec::as_slice);
            let compiled = compile_entries(entries, &global_attrs, &event_attrs);

            let names = AttrNames::new(el);
            let infos: Vec<AttrInfo<'_>> = attrs
                .into_iter()
                .enumerate()
                .map(|(index, attr)| match attr {
                    MLASTAttr::HTMLAttr(html_attr) => AttrInfo {
                        name: attr_name(html_attr),
                        key: names.namespace_key_of(html_attr),
                        names: &names,
                        index,
                        is_spread: false,
                        scope: Some((
                            html_attr.name.line,
                            html_attr.name.col,
                            markuplint_dom::helpers::get_raw_attr_name(html_attr),
                        )),
                        tokens: Some(html_attr),
                    },
                    // TS `MLAttr.name` of a spread attribute.
                    MLASTAttr::Spread(_) => AttrInfo {
                        name: "#spread",
                        key: "#spread".to_owned(),
                        names: &names,
                        index,
                        is_spread: true,
                        scope: None,
                        tokens: None,
                    },
                })
                .collect();

            let sorted: Vec<usize> = if compiled.is_empty() {
                let mut order: Vec<usize> = (0..infos.len()).collect();
                if alphabetical {
                    order.sort_by(|&a, &b| compare_strings(&infos[a].key, &infos[b].key));
                }
                order
            } else {
                sort_attrs(&infos, &compiled, alphabetical)
            };

            // The first position holding an attribute other than the expected one is
            // reported, at the attribute that belongs there. A spread attribute has no
            // position to report at, so the search moves on.
            for (i, actual) in infos.iter().enumerate() {
                if actual.index == sorted[i] {
                    continue;
                }
                let expected = &infos[sorted[i]];
                let Some((line, col, raw)) = expected.scope else {
                    continue;
                };
                violations.push(Violation {
                    spec_conformance: None,
                    rule_id: self.id().to_string(),
                    name: None,
                    severity: rule_config.severity,
                    message: tr.finish(&tr.t(
                        &format!("{{0}} {ms} be before {{1}}"),
                        &[
                            Kw::S(&format!("\"{}\"", display_name(expected.name))),
                            Kw::S(&format!("\"{}\"", display_name(actual.name))),
                        ],
                    )),
                    line,
                    col,
                    raw: raw.to_owned(),
                    reason: rule_config.reason.clone(),
                    fix: reorder_fix(&infos, &sorted),
                });
                break;
            }
        }

        violations
    }
}

/// TS `name || '(spread)'`.
fn display_name(name: &str) -> &str {
    if name.is_empty() { "(spread)" } else { name }
}

/// TS `GroupNames`: the names of a predefined group of attributes, the keys of a category of the
/// spec data, a key ending with `-*` being a family of names (`msg-*`), whose members it matches
/// and which is no name itself.
struct GroupNames {
    exact: HashSet<String>,
    /// The prefixes of the families (`msg-`).
    families: Vec<String>,
}

impl GroupNames {
    /// TS `inGroup`: `key` (TS `namespaceKeyOf`) is a name of the group, or a member of a family of
    /// it (TS `matchesNamePattern`).
    fn contains(&self, key: &str) -> bool {
        self.exact.contains(key)
            || self.families.iter().any(|prefix| {
                key.strip_prefix(prefix.as_str())
                    .is_some_and(|rest| !rest.is_empty() && !rest.chars().any(|c| c.is_ascii_uppercase() || c == '*'))
            })
    }
}

/// The attribute names of one `#globalAttrs` category (`#HTMLGlobalAttrs`,
/// `#GlobalEventAttrs`), as TS reads them from `document.specs.def` (TS `groupNamesOf`).
fn spec_attr_names(spec: &MLMLSpec, category: &str) -> GroupNames {
    let mut names = GroupNames {
        exact: HashSet::new(),
        families: Vec::new(),
    };
    for key in spec
        .def
        .global_attrs
        .get(category)
        .into_iter()
        .flat_map(|attrs| attrs.keys())
    {
        match key.strip_suffix('*').filter(|prefix| prefix.ends_with('-')) {
            Some(prefix) => names.families.push(prefix.to_owned()),
            None => {
                names.exact.insert(key.clone());
            }
        }
    }
    names
}

/// The flag letters of a JavaScript regular expression literal (TS `regexParser`).
const REGEX_FLAGS: &str = "dgimsuvy";

/// What an entry `pattern` matches the name as written with (TS `compileEntries`).
///
/// `/pattern/flags` is read with its flags (TS `regexParser` of `@markuplint/shared`). A literal
/// that `RegExp` rejects (a pattern that cannot be read, a flag given twice, `u` with `v`) fails the
/// file with the configuration that holds it (TS `InvalidRegexLiteralError`). `g` and `y` would
/// carry `lastIndex` from one attribute to the next, which TS resets: `g` changes nothing then, and
/// `y` anchors the match at the start of the name. Any other string is a pattern with no flags, and
/// one that cannot be read matches nothing.
fn compile_pattern(pattern: &str) -> Option<std::rc::Rc<markuplint_types::check::js_regex::JsRegex>> {
    use markuplint_types::check::js_regex::{JsRegex, split_literal};
    let Some((body, flags)) = split_literal(pattern, REGEX_FLAGS).filter(|(body, _)| !body.is_empty()) else {
        return JsRegex::cached(pattern, "");
    };
    let repeated = flags.char_indices().any(|(i, c)| flags[i + c.len_utf8()..].contains(c));
    let compiled = if repeated || (flags.contains('u') && flags.contains('v')) {
        None
    } else if flags.contains('y') {
        JsRegex::cached(&format!("^(?:{body})"), &flags.replace('m', ""))
    } else {
        JsRegex::cached(body, flags)
    };
    if compiled.is_none() {
        crate::diagnostic::report_option_error(
            "attr-order pattern",
            pattern,
            &format!("Invalid regular expression literal \"{pattern}\""),
        );
    }
    compiled
}

/// TS `compareStrings`: the `<` of JavaScript strings, which compares UTF-16 code units.
fn compare_strings(a: &str, b: &str) -> Ordering {
    a.encode_utf16().cmp(b.encode_utf16())
}

/// TS `entry.order ?? 'alphabetical'`.
fn parse_order(value: Option<&Value>) -> SortOrder {
    match value {
        None => SortOrder::Alphabetical,
        Some(Value::String(s)) if s == "alphabetical" => SortOrder::Alphabetical,
        Some(Value::String(s)) if s == "source-order" => SortOrder::SourceOrder,
        Some(Value::Array(items)) => SortOrder::Fixed(items.iter().map(|v| v.as_str().map(str::to_owned)).collect()),
        Some(_) => SortOrder::Unknown,
    }
}

/// TS `compileEntries`. Of `name`, `pattern` and `group`, the first one present decides
/// what an object entry matches.
fn compile_entries<'s>(
    entries: &[Value],
    global_attrs: &'s GroupNames,
    event_attrs: &'s GroupNames,
) -> Vec<CompiledEntry<'s>> {
    entries
        .iter()
        .map(|entry| {
            let Value::Object(obj) = entry else {
                return CompiledEntry {
                    order: SortOrder::Alphabetical,
                    matcher: entry
                        .as_str()
                        .map_or(Matcher::Never, |name| Matcher::Name(name.to_owned())),
                };
            };
            let present = |key: &str| obj.get(key).filter(|v| !v.is_null());
            let order_value = present("order");
            let order = parse_order(order_value);

            if let Some(name) = present("name") {
                let matcher = name.as_str().map_or(Matcher::Never, |n| Matcher::Name(n.to_owned()));
                return CompiledEntry { order, matcher };
            }

            if let Some(pattern) = present("pattern") {
                let matcher = pattern
                    .as_str()
                    .and_then(compile_pattern)
                    .map_or(Matcher::Never, Matcher::Pattern);
                return CompiledEntry { order, matcher };
            }

            if let Some(group) = present("group") {
                let matcher = match group.as_str().unwrap_or_default() {
                    "global" => Matcher::InSet(global_attrs),
                    "event" => Matcher::InSet(event_attrs),
                    "aria" => Matcher::Aria,
                    "role" => Matcher::Role,
                    "data" => Matcher::Data,
                    "spread" => Matcher::Spread,
                    _ => Matcher::Never,
                };
                // A spread group keeps the attributes as written unless told otherwise.
                let order = if matches!(matcher, Matcher::Spread) && order_value.is_none() {
                    SortOrder::SourceOrder
                } else {
                    order
                };
                return CompiledEntry { order, matcher };
            }

            CompiledEntry {
                order,
                matcher: Matcher::Never,
            }
        })
        .collect()
}

impl Matcher<'_> {
    fn matches(&self, info: &AttrInfo<'_>) -> bool {
        // The name as written for a `pattern`, which takes no flags and so is not folded; the name
        // the DOM gives the attribute for a group (TS `namespaceKeyOf`).
        let name = info.name;
        let key = info.key.as_str();
        match self {
            Self::Name(n) => info.is_named_by(n),
            Self::Pattern(re) => re.is_match(name),
            Self::InSet(names) => names.contains(key),
            // TS `/^aria-.+$/` and `/^data-.+$/`.
            Self::Aria => prefixed_by(key, "aria-"),
            Self::Role => key == "role",
            Self::Data => prefixed_by(key, "data-"),
            Self::Spread => info.is_spread,
            Self::Never => false,
        }
    }
}

/// `^<prefix>.+$` of a JavaScript regular expression without flags: something follows
/// the prefix, and `.` matches no line terminator.
fn prefixed_by(name: &str, prefix: &str) -> bool {
    name.strip_prefix(prefix)
        .is_some_and(|rest| !rest.is_empty() && !rest.contains(['\n', '\r', '\u{2028}', '\u{2029}']))
}

/// TS `compareWithinGroup`.
fn compare_within_group(a: &AttrInfo<'_>, b: &AttrInfo<'_>, order: &SortOrder) -> Ordering {
    match order {
        SortOrder::Alphabetical => compare_strings(&a.key, &b.key),
        SortOrder::SourceOrder => a.index.cmp(&b.index),
        SortOrder::Fixed(list) => {
            // TS `order.findIndex(name => attr.isNamedBy(name))`.
            let position = |info: &AttrInfo<'_>| {
                list.iter()
                    .position(|n| n.as_deref().is_some_and(|name| info.is_named_by(name)))
            };
            let (ai, bi) = (position(a), position(b));
            let a_idx = ai.unwrap_or(list.len());
            let b_idx = bi.unwrap_or(list.len());
            if a_idx != b_idx {
                return a_idx.cmp(&b_idx);
            }
            if ai.is_none() && bi.is_none() {
                return compare_strings(&a.key, &b.key);
            }
            Ordering::Equal
        }
        SortOrder::Unknown => Ordering::Equal,
    }
}

/// TS `sortAttrs`: the attribute indices in the expected order. Every attribute takes
/// the first entry it matches; unmatched ones go last, alphabetically or (with
/// `alphabetical: false`) as written.
fn sort_attrs(infos: &[AttrInfo<'_>], compiled: &[CompiledEntry<'_>], alphabetical: bool) -> Vec<usize> {
    // `(attribute index, entry index, entry order)`; an unmatched attribute takes the
    // entry index after the last entry and no order.
    let mut tagged: Vec<(usize, usize, Option<&SortOrder>)> = infos
        .iter()
        .map(|info| {
            compiled
                .iter()
                .enumerate()
                .find(|(_, entry)| entry.matcher.matches(info))
                .map_or((info.index, compiled.len(), None), |(i, entry)| {
                    (info.index, i, Some(&entry.order))
                })
        })
        .collect();

    // A stable sort, as TS `toSorted`.
    tagged.sort_by(|&(a, a_entry, a_order), &(b, b_entry, _)| {
        if a_entry != b_entry {
            return a_entry.cmp(&b_entry);
        }
        let (a, b) = (&infos[a], &infos[b]);
        match a_order {
            None if alphabetical => compare_strings(&a.key, &b.key),
            None => a.index.cmp(&b.index),
            Some(order) => compare_within_group(a, b, order),
        }
    });
    tagged.into_iter().map(|(index, _, _)| index).collect()
}
