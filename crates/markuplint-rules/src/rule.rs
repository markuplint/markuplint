use std::collections::HashMap;

use markuplint_dom::arena::{DomArena, NodeId};
use markuplint_types::spec::types::MLMLSpec;
use serde_json::Value;

use crate::violation::Violation;

pub trait Rule: Send + Sync {
    fn id(&self) -> &str;

    /// Matches TS `defaultSeverity` in `createRule()`.
    fn default_severity(&self) -> crate::violation::Severity {
        crate::violation::Severity::Error
    }

    /// The parse error codes that this rule reports by itself (TS `meta.mirrorsParseErrorCodes`). The `parse-error`
    /// channel ([`crate::parse_error_channel`]) leaves them to the rule when the configuration mentions it.
    fn mirrored_parse_error_codes(&self) -> &'static [&'static str] {
        &[]
    }

    /// `config` may include per-node overrides from `nodeRules`/`childNodeRules`.
    fn verify(&self, arena: &DomArena, spec: &MLMLSpec, config: &RuleConfigSet) -> Vec<Violation>;
}

#[derive(Debug, Clone)]
pub struct RuleConfig {
    pub severity: crate::violation::Severity,
    /// The `value` field from config.
    pub value: Value,
    /// The `options` field from config.
    pub options: Value,
    pub disabled: bool,
    pub reason: Option<String>,
    /// `reasonOnly`: the `reason` replaces the message of a violation instead of going with it.
    pub reason_only: Option<bool>,
}

impl Default for RuleConfig {
    fn default() -> Self {
        Self {
            severity: crate::violation::Severity::Error,
            value: Value::Bool(true),
            options: Value::Null,
            disabled: false,
            reason: None,
            reason_only: None,
        }
    }
}

/// The config's `ruleCommonSettings`: settings shared by several rules that are not
/// part of any one rule's own `options`.
///
/// Only `ariaVersion` exists so far. The ARIA rules read it as the fallback for
/// `options.version` (TS: `document.ruleCommonSettings?.ariaVersion`).
#[derive(Debug, Clone, Default, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RuleCommonSettings {
    #[serde(default, alias = "aria_version")]
    pub aria_version: Option<String>,
    /// The browserslist targets and the BCD data of the file that is linted, for
    /// `no-unsupported-browser-features` (resolved by the caller; see that rule).
    #[serde(default, alias = "browser_support")]
    pub browser_support: Option<crate::rules::no_unsupported_browser_features::BrowserSupport>,

    /// The file name of the document being linted (TS `document.filename`), for a rule that
    /// resolves a path relative to it (`no-mismatched-aspect-ratio`). It is not a user setting:
    /// the engine adds it beside the user's `ruleCommonSettings` in the config JSON.
    #[serde(default)]
    pub filename: Option<String>,

    /// The name of the locale of the messages (`en`, `ja`), resolved by the caller as
    /// `packages/markuplint/src/i18n.ts` resolves it (option, then OS, `en` when there is no
    /// dictionary). Like `filename` it is not a user setting: the engine adds it. A rule reads it
    /// through [`RuleConfigSet::translator`].
    #[serde(default)]
    pub locale: Option<String>,
}

#[derive(Debug, Clone)]
pub struct RuleConfigSet {
    /// From top-level `rules`.
    global: RuleConfig,
    /// From `nodeRules`/`childNodeRules`.
    overrides: HashMap<NodeId, RuleConfig>,
    /// From top-level `ruleCommonSettings`; shared by every rule of one lint run.
    common_settings: RuleCommonSettings,
}

impl RuleConfigSet {
    pub fn new(global: RuleConfig, overrides: HashMap<NodeId, RuleConfig>) -> Self {
        Self {
            global,
            overrides,
            common_settings: RuleCommonSettings::default(),
        }
    }

    pub fn global_only(global: RuleConfig) -> Self {
        Self::new(global, HashMap::new())
    }

    /// Attaches the config's `ruleCommonSettings`. Kept apart from [`Self::new`] so the
    /// constructors stay source-compatible; `lint()` is the one caller that has the
    /// settings at hand.
    #[must_use]
    pub fn with_common_settings(mut self, common_settings: RuleCommonSettings) -> Self {
        self.common_settings = common_settings;
        self
    }

    pub fn common_settings(&self) -> &RuleCommonSettings {
        &self.common_settings
    }

    /// The `t()` of `@markuplint/i18n` for the locale of this lint run: what a rule builds its
    /// message with (TS `context.translate`).
    pub fn translator(&self) -> markuplint_core::i18n::Translator<'static> {
        markuplint_core::i18n::Translator::new(self.common_settings.locale.as_deref())
    }

    /// TS `t(template, ...keywords)` of this lint run's locale; see [`Translator::t`].
    ///
    /// [`Translator::t`]: markuplint_core::i18n::Translator::t
    pub fn t(&self, template: &str, keywords: &[markuplint_core::i18n::Primitive<'_>]) -> String {
        self.translator().t(template, keywords)
    }

    /// TS `t(list, useLastSeparator)` of this lint run's locale; see [`Translator::t_list`].
    ///
    /// [`Translator::t_list`]: markuplint_core::i18n::Translator::t_list
    pub fn t_list<S: AsRef<str>>(&self, items: &[S], use_last_separator: bool) -> String {
        self.translator().t_list(items, use_last_separator)
    }

    /// Returns the per-node override if present, otherwise the global config.
    pub fn get(&self, node_id: NodeId) -> &RuleConfig {
        self.overrides.get(&node_id).unwrap_or(&self.global)
    }

    pub fn global(&self) -> &RuleConfig {
        &self.global
    }

    pub fn has_overrides(&self) -> bool {
        !self.overrides.is_empty()
    }

    /// Whether the config that gave a violation its `reason` says `reasonOnly`. A rule copies the
    /// `reason` of the config of the node it reports on, so the text tells the config apart.
    pub fn is_reason_only(&self, reason: &str) -> bool {
        std::iter::once(&self.global)
            .chain(self.overrides.values())
            .any(|config| config.reason.as_deref() == Some(reason) && config.reason_only == Some(true))
    }
}
