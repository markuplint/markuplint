//! What Vite makes of a specifier by its `resolve.alias`.
//!
//! It is `@rollup/plugin-alias` that does it: the first alias that matches the specifier replaces the part that it matches, and
//! no other one is looked at then.
//!
//! @see <https://vite.dev/config/shared-options.html#resolve-alias>

use crate::host::Host;

/// A regular expression of JavaScript, as it is written.
#[derive(Debug, Clone)]
pub struct Pattern {
    pub source: String,
    pub flags: String,
}

#[derive(Debug, Clone)]
pub enum Find {
    Text(String),
    Pattern(Pattern),
    /// It can be anything
    Unknown,
    /// The keys of an object that are not known. They are taken to hide a key that is written after them only when that is a
    /// path (`@/a`), as one of them can be the start of it (`@`). Not covered: one of them is a longer path that starts with
    /// that key, and has a file for the import too.
    Keys,
}

#[derive(Debug, Clone)]
pub struct Alias {
    pub find: Find,
    /// Nothing when it is not known
    pub replacement: Option<String>,
}

/// The aliases of a config, in the order in which they are looked at.
#[derive(Debug, Clone, Default)]
pub struct Aliases {
    list: Vec<Alias>,
    /// Whether they are written as a list, and not as an object
    is_list: bool,
}

/// What becomes of a specifier.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Aliased {
    /// No alias has it
    No,
    /// One that is not known can have it
    Perhaps,
    /// It stands for something that is not known
    Somewhere,
    To(String),
}

impl Aliases {
    /// Those of which nothing is known.
    pub fn unknown() -> Self {
        Self::of_list(vec![Alias {
            find: Find::Unknown,
            replacement: None,
        }])
    }

    pub fn of_list(list: Vec<Alias>) -> Self {
        Self { list, is_list: true }
    }

    /// Adds a property to those of an object. One of the name keeps its place, and gets the value.
    pub fn set(&mut self, key: String, replacement: Option<String>) {
        let known = self
            .list
            .iter_mut()
            .find(|alias| matches!(&alias.find, Find::Text(text) if *text == key));
        if let Some(alias) = known {
            alias.replacement = replacement;
            return;
        }
        let alias = Alias {
            find: Find::Text(key),
            replacement,
        };
        // JavaScript has the keys that are numbers first, in their order
        let end = alias.number().map(|number| {
            let is_before = |other: &Alias| other.number().is_some_and(|other| other < number);
            self.list.iter().take_while(|other| is_before(other)).count()
        });
        self.list.insert(end.unwrap_or(self.list.len()), alias);
    }

    /// Adds properties of which nothing is known to those of an object. They can have another value for each that is there.
    pub fn add_unknown(&mut self) {
        for alias in &mut self.list {
            alias.replacement = None;
        }
        self.list.push(Alias {
            find: Find::Keys,
            replacement: None,
        });
    }

    /// `mergeConfig()` of Vite: the properties of two objects are those of one, and otherwise the later ones are first.
    pub fn merge(self, later: Self) -> Self {
        if self.is_list || later.is_list {
            let list = later.list.into_iter().chain(self.list).collect();
            return Self::of_list(list);
        }
        let mut merged = self;
        if later.list.iter().any(|alias| matches!(alias.find, Find::Keys)) {
            merged.add_unknown();
        }
        for alias in later.list {
            if let Find::Text(key) = alias.find {
                merged.set(key, alias.replacement);
            }
        }
        merged
    }

    pub fn apply(&self, host: &Host, specifier: &str) -> Aliased {
        let (mut has_unknown, mut has_keys) = (false, false);
        for alias in &self.list {
            has_unknown |= matches!(alias.find, Find::Unknown);
            has_keys |= matches!(alias.find, Find::Keys);
            match alias.apply(host, specifier) {
                Aliased::No => {}
                // One of the two has it
                _ if has_unknown || has_keys && !alias.is_name() => return Aliased::Somewhere,
                aliased => return aliased,
            }
        }
        if has_unknown || has_keys {
            Aliased::Perhaps
        } else {
            Aliased::No
        }
    }
}

impl Alias {
    /// Whether it is for a name, and not for a path.
    fn is_name(&self) -> bool {
        matches!(&self.find, Find::Text(find) if !without_slash(find).contains('/'))
    }

    /// The number that JavaScript takes the key for.
    fn number(&self) -> Option<u32> {
        let Find::Text(find) = &self.find else {
            return None;
        };
        let number: u32 = find.parse().ok()?;
        (number.to_string() == *find).then_some(number)
    }

    fn apply(&self, host: &Host, specifier: &str) -> Aliased {
        let replacement = self.replacement.as_deref();
        match &self.find {
            Find::Unknown | Find::Keys => Aliased::No,
            Find::Text(find) => {
                // Vite takes a `/` that is at the end of both from both
                let is_cut = find.ends_with('/') && replacement.is_none_or(|replacement| replacement.ends_with('/'));
                let cut = |text| if is_cut { without_slash(text) } else { text };
                let rest = specifier.strip_prefix(cut(find));
                let Some(rest) = rest.filter(|rest| rest.is_empty() || rest.starts_with('/')) else {
                    return Aliased::No;
                };
                replacement.map_or(Aliased::Somewhere, |replacement| {
                    Aliased::To(format!("{}{rest}", cut(replacement)))
                })
            }
            Find::Pattern(find) => match host.replace(find, specifier, replacement.unwrap_or_default()) {
                None => Aliased::No,
                Some(_) if replacement.is_none() => Aliased::Somewhere,
                Some(replaced) => Aliased::To(replaced),
            },
        }
    }
}

fn without_slash(text: &str) -> &str {
    text.strip_suffix('/').unwrap_or(text)
}
