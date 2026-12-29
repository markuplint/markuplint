//! The patterns of `include` and `exclude`.
//!
//! The compiler makes a regular expression of each, whose meaning is kept here to the letter. It is not run as one: the places
//! that a part of the pattern can end at are worked out for all places where it can begin, so that the time does not grow with
//! the number of ways to match.

use crate::paths;

/// What `**` does not lead into, nor a name with a wildcard.
const PACKAGE_FOLDERS: [&str; 3] = ["node_modules", "bower_components", "jspm_packages"];
const MINIFIED: &str = "min.js";

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Usage {
    Files,
    /// The directories on the way to the files
    Directories,
    Exclude,
}

/// A path in the units that a regular expression of JavaScript has, in one case when the case does not matter.
pub struct Text {
    units: Vec<u16>,
    package_folders: [Vec<u16>; 3],
    minified: Vec<u16>,
}

impl Text {
    pub fn new(path: &str, is_case_sensitive: bool) -> Self {
        Self {
            units: units(path, is_case_sensitive),
            package_folders: PACKAGE_FOLDERS.map(|name| units(name, is_case_sensitive)),
            minified: units(MINIFIED, is_case_sensitive),
        }
    }

    fn is_at_package_folder(&self, at: usize) -> bool {
        let rest = &self.units[at..];
        self.package_folders
            .iter()
            .any(|name| rest.starts_with(name) && matches!(rest.get(name.len()), None | Some(&SLASH)))
    }
}

/// The flag `i` compares the upper cases, but of a letter whose upper case is one unit, and is not ASCII when it is not.
fn units(text: &str, is_case_sensitive: bool) -> Vec<u16> {
    let upper = |unit: u16| {
        let Some(char) = char::from_u32(u32::from(unit)) else {
            return unit;
        };
        let mut upper = char.to_uppercase();
        match (
            upper.next().and_then(|upper| u16::try_from(u32::from(upper)).ok()),
            upper.next(),
        ) {
            (Some(upper), None) if unit < 128 || upper >= 128 => upper,
            _ => unit,
        }
    };
    let units = text.encode_utf16();
    if is_case_sensitive {
        units.collect()
    } else {
        units.map(upper).collect()
    }
}

const SLASH: u16 = b'/' as u16;
const DOT: u16 = b'.' as u16;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Part {
    Unit(u16),
    /// `?`
    One,
    /// `?` at the start of a name in `include`, which does not stand for a dot there
    OneButDot,
    /// `*`
    Many,
    /// `*` in the name of a file, which does not go over the dot of `.min.js`
    ManyButMinified,
    /// `*` at the start of a name in `include`
    ManyFromStart(Usage),
    /// `**`
    Directories,
    DirectoriesOfAnyName,
    NoPackageFolder,
    /// The pattern can end here
    End,
}

pub struct Patterns {
    /// Each with its place among the texts that it was made of
    compiled: Vec<(usize, Vec<Part>)>,
    usage: Usage,
    is_case_sensitive: bool,
}

impl Patterns {
    pub fn new(specs: &[String], directory: &str, usage: Usage, is_case_sensitive: bool) -> Self {
        let patterns = specs.iter().enumerate().filter(|(_, spec)| !spec.is_empty());
        Self {
            compiled: patterns
                .filter_map(|(place, spec)| Some((place, compile(spec, directory, usage, is_case_sensitive)?)))
                .collect(),
            usage,
            is_case_sensitive,
        }
    }

    pub fn is_case_sensitive(&self) -> bool {
        self.is_case_sensitive
    }

    /// The first pattern that a path is found by.
    pub fn find(&self, text: &Text) -> Option<usize> {
        let found = self.compiled.iter().find(|(_, parts)| self.is_match(parts, text));
        found.map(|(place, _)| *place)
    }

    fn is_match(&self, parts: &[Part], text: &Text) -> bool {
        let end = text.units.len();
        // The places that the parts so far can end at
        let mut places = vec![false; end + 1];
        places[0] = true;
        for part in parts {
            if *part == Part::End {
                if places[end] {
                    return true;
                }
                continue;
            }
            places = after(*part, &places, text);
            if !places.contains(&true) {
                return false;
            }
        }
        places[end]
            || (self.usage == Usage::Exclude && (0..end).any(|place| places[place] && text.units[place] == SLASH))
    }
}

fn compile(spec: &str, directory: &str, usage: Usage, is_case_sensitive: bool) -> Option<Vec<Part>> {
    let mut names = paths::reduced_components(&paths::combine(directory, spec));
    let last = names.last().cloned().unwrap_or_default();
    if usage != Usage::Exclude && last == "**" {
        return None;
    }
    let root = paths::without_trailing_separator(&names[0]).len();
    names[0].truncate(root);
    if !names.last().is_some_and(|last| last.contains(['.', '*', '?'])) {
        names.extend(["**".to_owned(), "*".to_owned()]);
    }
    let many = match usage {
        Usage::Files => Part::ManyButMinified,
        _ => Part::Many,
    };
    let mut parts = Vec::new();
    for (index, name) in names.iter().enumerate() {
        if name == "**" {
            parts.push(match usage {
                Usage::Exclude => Part::DirectoriesOfAnyName,
                _ => Part::Directories,
            });
            continue;
        }
        if usage == Usage::Directories {
            parts.push(Part::End);
        }
        if index > 0 {
            parts.push(Part::Unit(SLASH));
        }
        let mut rest = name.as_str();
        if usage != Usage::Exclude {
            if name.contains(['*', '?']) {
                parts.push(Part::NoPackageFolder);
            }
            if let Some(after) = rest.strip_prefix('*') {
                parts.push(Part::ManyFromStart(usage));
                rest = after;
            } else if let Some(after) = rest.strip_prefix('?') {
                parts.push(Part::OneButDot);
                rest = after;
            }
        }
        for char in rest.chars() {
            match char {
                '*' => parts.push(many),
                '?' => parts.push(Part::One),
                char => {
                    let mut buffer = [0; 4];
                    parts.extend(
                        units(char.encode_utf8(&mut buffer), is_case_sensitive)
                            .into_iter()
                            .map(Part::Unit),
                    );
                }
            }
        }
    }
    Some(parts)
}

fn after(part: Part, places: &[bool], text: &Text) -> Vec<bool> {
    let units = &text.units;
    let mut next = vec![false; places.len()];
    let step = |next: &mut Vec<bool>, is_part: &dyn Fn(u16) -> bool| {
        for (place, unit) in units.iter().enumerate() {
            next[place + 1] = places[place] && is_part(*unit);
        }
    };
    let run = |next: &mut Vec<bool>, is_minified_told: bool| {
        for (place, unit) in units.iter().enumerate() {
            let is_dot_of_minified = is_minified_told && *unit == DOT && units[place + 1..] == text.minified;
            next[place + 1] |= next[place] && *unit != SLASH && !is_dot_of_minified;
        }
    };
    match part {
        Part::End => return places.to_vec(),
        Part::Unit(expected) => step(&mut next, &|unit| unit == expected),
        Part::One => step(&mut next, &|unit| unit != SLASH),
        Part::OneButDot => step(&mut next, &|unit| unit != SLASH && unit != DOT),
        Part::Many | Part::ManyButMinified => {
            next.copy_from_slice(places);
            run(&mut next, part == Part::ManyButMinified);
        }
        Part::ManyFromStart(usage) => {
            step(&mut next, &|unit| unit != SLASH && unit != DOT);
            run(&mut next, usage == Usage::Files);
            for (next, was) in next.iter_mut().zip(places) {
                *next |= was;
            }
        }
        Part::NoPackageFolder => {
            for (place, next) in next.iter_mut().enumerate() {
                *next = places[place] && !text.is_at_package_folder(place);
            }
        }
        Part::Directories => {
            next.copy_from_slice(places);
            for start in 0..units.len() {
                let name = start + 1;
                if !next[start] || units[start] != SLASH || matches!(units.get(name), None | Some(&(SLASH | DOT))) {
                    continue;
                }
                if !text.is_at_package_folder(name) {
                    let length = units[name..].iter().take_while(|unit| **unit != SLASH).count();
                    next[name + 1..=name + length].fill(true);
                }
            }
        }
        Part::DirectoriesOfAnyName => {
            next.copy_from_slice(places);
            let is_line_break = |unit: u16| matches!(unit, 0x0a | 0x0d | 0x2028 | 0x2029);
            let mut is_open = false;
            for (place, unit) in units.iter().enumerate() {
                if is_line_break(*unit) {
                    is_open = false;
                    continue;
                }
                next[place + 1] |= is_open;
                is_open |= places[place] && *unit == SLASH;
            }
        }
    }
    next
}
