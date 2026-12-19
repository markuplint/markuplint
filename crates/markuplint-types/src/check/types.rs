#[derive(Debug, Clone)]
#[allow(clippy::large_enum_variant)]
pub enum CheckResult {
    Matched,
    Unmatched(UnmatchedResult),
}

impl CheckResult {
    #[must_use]
    pub fn is_matched(&self) -> bool {
        matches!(self, Self::Matched)
    }
}

#[derive(Debug, Clone)]
pub struct UnmatchedResult {
    pub ref_: Option<String>,
    pub raw: String,
    pub length: usize,
    pub offset: usize,
    pub line: usize,
    pub column: usize,
    pub reason: Reason,
    pub pass_count: Option<usize>,
    pub part_name: Option<String>,
    pub expects: Vec<Expect>,
    /// TS tells `expects: []` from no `expects`: a keyword type fills in the `expects` of its
    /// definition only when its checker gave none.
    pub expects_given: bool,
    pub extra: Option<Expect>,
    pub candidate: Option<String>,
    pub fallback_to: Option<String>,
}

#[derive(Debug, Clone, PartialEq)]
pub enum Reason {
    SyntaxError,
    Typo,
    MissingToken,
    MissingComma,
    UnexpectedToken,
    UnexpectedSpace,
    UnexpectedNewline,
    UnexpectedComma,
    EmptyToken,
    OutOfRange,
    DoesntExistInEnum,
    Duplicated,
    IllegalCombination,
    IllegalOrder,
    ExtraToken,
    MustBePercentEncoded,
    MustBeSerialized,
    OutOfRangeWithBounds {
        gt: Option<f64>,
        gte: Option<f64>,
        lt: Option<f64>,
        lte: Option<f64>,
    },
    OutOfRangeLengthChar {
        gte: usize,
        lte: Option<usize>,
    },
    OutOfRangeLengthDigit {
        gte: usize,
        lte: Option<usize>,
    },
}

#[derive(Debug, Clone)]
pub struct Expect {
    pub type_: ExpectType,
    pub value: String,
}

#[derive(Debug, Clone, PartialEq)]
pub enum ExpectType {
    Common,
    Const,
    Format,
    Syntax,
    Regexp,
}

/// Corresponds to the TS `Type` union.
#[derive(Debug, Clone)]
pub enum Type {
    Keyword(String),
    Enum(EnumType),
    List(ListType),
    Number(NumberType),
    Directive(DirectiveType),
    Pattern(PatternType),
}

#[derive(Debug, Clone)]
pub struct EnumType {
    pub enum_values: Vec<String>,
    pub case_insensitive: bool,
    pub disallow_to_surround_by_spaces: bool,
}

impl Default for EnumType {
    fn default() -> Self {
        Self {
            enum_values: Vec::new(),
            case_insensitive: true,
            disallow_to_surround_by_spaces: true,
        }
    }
}

#[derive(Debug, Clone)]
#[allow(clippy::struct_excessive_bools)]
pub struct ListType {
    pub token: Box<Type>,
    pub separator: Separator,
    pub allow_empty: bool,
    pub disallow_to_surround_by_spaces: bool,
    pub ordered: bool,
    pub unique: bool,
    /// TS `List.conflicts`: keywords of the list that must not be specified together; each
    /// entry's keyword must not be present when any keyword of its `with` is, and is the one
    /// reported.
    pub conflicts: Vec<ListConflict>,
    pub case_insensitive: bool,
    pub number: Option<ListNumber>,
}

/// An entry of TS `List.conflicts`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ListConflict {
    pub keyword: String,
    pub with: Vec<String>,
}

impl Default for ListType {
    fn default() -> Self {
        Self {
            token: Box::new(Type::Keyword("Any".into())),
            separator: Separator::Space,
            allow_empty: true,
            disallow_to_surround_by_spaces: false,
            ordered: false,
            unique: false,
            conflicts: Vec::new(),
            case_insensitive: true,
            number: None,
        }
    }
}

#[derive(Debug, Clone, PartialEq)]
pub enum Separator {
    Space,
    Comma,
}

#[derive(Debug, Clone)]
pub enum ListNumber {
    ZeroOrMore,
    OneOrMore,
    Range { min: Option<usize>, max: Option<usize> },
}

#[derive(Debug, Clone)]
pub struct NumberType {
    pub number_type: NumericKind,
    pub gt: Option<f64>,
    pub gte: Option<f64>,
    pub lt: Option<f64>,
    pub lte: Option<f64>,
    pub clampable: bool,
}

#[derive(Debug, Clone, PartialEq)]
pub enum NumericKind {
    Integer,
    Float,
}

#[derive(Debug, Clone)]
pub struct DirectiveType {
    pub directive: Vec<String>,
    pub token: Box<Type>,
    pub ref_: Option<String>,
}

#[derive(Debug, Clone)]
pub struct PatternType {
    pub pattern: String,
}

// --- Helper constructors ---

#[must_use]
pub fn matched() -> CheckResult {
    CheckResult::Matched
}

#[must_use]
pub fn unmatched(raw: &str, reason: Reason) -> CheckResult {
    CheckResult::Unmatched(UnmatchedResult {
        ref_: None,
        raw: raw.to_owned(),
        length: raw.len(),
        offset: 0,
        line: 1,
        column: 1,
        reason,
        pass_count: None,
        part_name: None,
        expects: Vec::new(),
        expects_given: false,
        extra: None,
        candidate: None,
        fallback_to: None,
    })
}

#[must_use]
pub fn unmatched_with(raw: &str, reason: Reason, opts: UnmatchedOpts) -> CheckResult {
    CheckResult::Unmatched(UnmatchedResult {
        ref_: opts.ref_,
        raw: raw.to_owned(),
        length: raw.len(),
        offset: opts.offset.unwrap_or(0),
        line: opts.line.unwrap_or(1),
        column: opts.column.unwrap_or(1),
        reason,
        pass_count: opts.pass_count,
        part_name: opts.part_name,
        expects_given: opts.expects.is_some(),
        expects: opts.expects.unwrap_or_default(),
        extra: opts.extra,
        candidate: opts.candidate,
        fallback_to: opts.fallback_to,
    })
}

#[derive(Debug, Clone, Default)]
pub struct UnmatchedOpts {
    pub ref_: Option<String>,
    pub offset: Option<usize>,
    pub line: Option<usize>,
    pub column: Option<usize>,
    pub pass_count: Option<usize>,
    pub part_name: Option<String>,
    pub expects: Option<Vec<Expect>>,
    pub extra: Option<Expect>,
    pub candidate: Option<String>,
    pub fallback_to: Option<String>,
}

// ============================================================
// JSON → Type conversion
// ============================================================

/// Handles these JSON formats:
/// - `"Boolean"`, `"Any"`, `"Number"`, etc. → `Type::Keyword`
/// - `{ "enum": ["a", "b"] }` → `Type::Enum`
/// - `{ "token": ..., "separator": "space"|"comma" }` → `Type::List`
/// - `{ "type": "integer"|"float", ... }` → `Type::Number`
/// - `{ "pattern": "..." }` → `Type::Pattern`
/// - `{ "directive": [...], "token": ... }` → `Type::Directive`
///
/// Returns `None` for `null`, `false`, or unrecognizable values.
#[must_use]
pub fn value_to_type(value: &serde_json::Value) -> Option<Type> {
    match value {
        serde_json::Value::String(s) => Some(Type::Keyword(s.clone())),
        serde_json::Value::Object(obj) => parse_object_type(obj),
        _ => None,
    }
}

fn parse_object_type(obj: &serde_json::Map<String, serde_json::Value>) -> Option<Type> {
    let flag = |key: &str| obj.get(key).and_then(serde_json::Value::as_bool);
    // The order of TS `checkBase`: list, enum, number, directive, pattern
    if obj.contains_key("separator") {
        let token_type = obj.get("token").and_then(value_to_type)?;
        let separator = match obj.get("separator").and_then(serde_json::Value::as_str) {
            Some("comma") => Separator::Comma,
            _ => Separator::Space,
        };
        let number = match obj.get("number") {
            Some(serde_json::Value::String(s)) if s == "zeroOrMore" => Some(ListNumber::ZeroOrMore),
            Some(serde_json::Value::String(s)) if s == "oneOrMore" => Some(ListNumber::OneOrMore),
            Some(serde_json::Value::Object(range)) => Some(ListNumber::Range {
                min: range
                    .get("min")
                    .and_then(serde_json::Value::as_u64)
                    .and_then(|n| usize::try_from(n).ok()),
                max: range
                    .get("max")
                    .and_then(serde_json::Value::as_u64)
                    .and_then(|n| usize::try_from(n).ok()),
            }),
            _ => None,
        };
        return Some(Type::List(ListType {
            token: Box::new(token_type),
            separator,
            allow_empty: flag("allowEmpty").unwrap_or(true),
            disallow_to_surround_by_spaces: flag("disallowToSurroundBySpaces").unwrap_or(false),
            ordered: flag("ordered").unwrap_or(false),
            unique: flag("unique").unwrap_or(false),
            conflicts: obj
                .get("conflicts")
                .and_then(serde_json::Value::as_array)
                .map(|entries| {
                    entries
                        .iter()
                        .filter_map(|entry| {
                            Some(ListConflict {
                                keyword: entry.get("keyword")?.as_str()?.to_owned(),
                                with: entry
                                    .get("with")?
                                    .as_array()?
                                    .iter()
                                    .filter_map(|w| w.as_str().map(str::to_owned))
                                    .collect(),
                            })
                        })
                        .collect()
                })
                .unwrap_or_default(),
            case_insensitive: flag("caseInsensitive").unwrap_or(true),
            number,
        }));
    }
    if let Some(enum_arr) = obj.get("enum").and_then(serde_json::Value::as_array) {
        return Some(Type::Enum(EnumType {
            enum_values: enum_arr.iter().filter_map(|v| v.as_str().map(String::from)).collect(),
            case_insensitive: flag("caseInsensitive").unwrap_or(true),
            disallow_to_surround_by_spaces: flag("disallowToSurroundBySpaces").unwrap_or(true),
        }));
    }
    if let Some(num_type @ ("float" | "integer")) = obj.get("type").and_then(serde_json::Value::as_str) {
        return Some(Type::Number(NumberType {
            number_type: if num_type == "float" {
                NumericKind::Float
            } else {
                NumericKind::Integer
            },
            gt: obj.get("gt").and_then(serde_json::Value::as_f64),
            gte: obj.get("gte").and_then(serde_json::Value::as_f64),
            lt: obj.get("lt").and_then(serde_json::Value::as_f64),
            lte: obj.get("lte").and_then(serde_json::Value::as_f64),
            clampable: flag("clampable").unwrap_or(false),
        }));
    }
    if let Some(dirs) = obj.get("directive").and_then(serde_json::Value::as_array) {
        let directive: Vec<String> = dirs.iter().filter_map(|v| v.as_str().map(String::from)).collect();
        let token = obj
            .get("token")
            .and_then(value_to_type)
            .unwrap_or(Type::Keyword("Any".into()));
        let ref_ = obj.get("ref").and_then(serde_json::Value::as_str).map(String::from);
        return Some(Type::Directive(DirectiveType {
            directive,
            token: Box::new(token),
            ref_,
        }));
    }
    if let Some(pattern) = obj.get("pattern").and_then(serde_json::Value::as_str) {
        return Some(Type::Pattern(PatternType {
            pattern: pattern.to_string(),
        }));
    }
    None
}
