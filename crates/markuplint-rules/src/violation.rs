use std::ops::Deref;

use serde::{Serialize, Serializer};

use crate::fix::Fix;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Severity {
    Error,
    Warning,
    Info,
}

/// The `reason` of a rule config. A rule gives a violation the one of the config that it reports by, and what becomes of
/// it is up to that config as well, so the two go together.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Reason {
    text: String,
    /// `reasonOnly`: the reason replaces the message of a violation instead of going with it.
    is_message: bool,
}

impl Reason {
    #[must_use]
    pub fn new(text: impl Into<String>, is_message: bool) -> Self {
        Self {
            text: text.into(),
            is_message,
        }
    }

    #[must_use]
    pub fn is_message(&self) -> bool {
        self.is_message
    }
}

impl Deref for Reason {
    type Target = str;

    fn deref(&self) -> &str {
        &self.text
    }
}

impl From<Reason> for String {
    fn from(reason: Reason) -> Self {
        reason.text
    }
}

impl Serialize for Reason {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        serializer.serialize_str(&self.text)
    }
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Violation {
    /// Always the base rule name (e.g., `"no-restricted-attr"`), never the alias.
    pub rule_id: String,
    /// Alias name (e.g., `"a11y/no-accesskey"`), populated when the violation
    /// originates from a `NamedRuleGroup` or named `nodeRule`.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
    pub severity: Severity,
    pub message: String,
    /// 1-based line number.
    pub line: u32,
    /// 1-based column number.
    pub col: u32,
    pub raw: String,
    /// The `reason` of the rule config of what is reported.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub reason: Option<Reason>,
    /// TS `Violation#specConformance`: what the named rule group or named node rule the violation came
    /// from declares (`"specConformance": "non-normative"`). A violation of a rule that is not named has
    /// none.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub spec_conformance: Option<String>,
    /// The edits that resolve this violation (TS `Violation.fix`). A rule builds it in
    /// byte offsets; `lint()` converts it to UTF-16 code units, see [`crate::fix`].
    #[serde(skip_serializing_if = "Option::is_none")]
    pub fix: Option<Fix>,
}
