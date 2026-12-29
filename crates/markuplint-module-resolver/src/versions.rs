//! The ranges of versions that a `package.json` names in `typesVersions` and in the condition `types@`.

/// The version of the TypeScript compiler that this crate stands in for. It decides which files a package gives that has other
/// ones for other versions. Raise it when the projects of users have moved to a later one, after a look at what that changed
/// in the resolution of modules: <https://github.com/microsoft/TypeScript/blob/main/src/compiler/moduleNameResolver.ts>.
const COMPILER: Version = Version {
    numbers: [6, 0, 3],
    is_prerelease: false,
};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
struct Version {
    numbers: [u64; 3],
    /// Which prerelease it is does not matter, as the version of the compiler is none: that is always later.
    is_prerelease: bool,
}

impl Version {
    /// Compares [`COMPILER`] with it.
    fn compare_with_compiler(self) -> std::cmp::Ordering {
        COMPILER
            .numbers
            .cmp(&self.numbers)
            .then(self.is_prerelease.cmp(&COMPILER.is_prerelease))
    }

    /// The next one with another number at this place.
    fn next(self, place: usize) -> Self {
        let mut numbers = self.numbers;
        numbers[place] = numbers[place].saturating_add(1);
        numbers[place + 1..].fill(0);
        Self {
            numbers,
            is_prerelease: false,
        }
    }

    fn earliest(self) -> Self {
        Self {
            is_prerelease: true,
            ..self
        }
    }
}

struct Partial {
    version: Version,
    /// How many numbers there are before the first wildcard.
    known: usize,
}

fn partial(text: &str) -> Option<Partial> {
    let (numbers, tail) = text.find(['-', '+']).map_or((text, ""), |at| text.split_at(at));
    let parts: Vec<&str> = numbers.split('.').collect();
    if parts.len() > 3 || (parts.len() < 3 && !tail.is_empty()) {
        return None;
    }
    let (prerelease, build) = match tail.strip_prefix('-') {
        Some(rest) => rest
            .split_once('+')
            .map_or((Some(rest), None), |(a, b)| (Some(a), Some(b))),
        None => (None, tail.strip_prefix('+')),
    };
    let is_name =
        |part: &str| !part.is_empty() && part.bytes().all(|byte| byte.is_ascii_alphanumeric() || byte == b'-');
    let is_number_with_zero =
        |part: &str| part.len() > 1 && part.starts_with('0') && part.bytes().all(|b| b.is_ascii_digit());
    let is_prerelease_part = |part: &str| {
        let is_number = part.bytes().all(|byte| byte.is_ascii_digit());
        let starts_as_number = part.starts_with(|char: char| char.is_ascii_digit());
        is_name(part) && !is_number_with_zero(part) && (is_number || !starts_as_number)
    };
    if prerelease.is_some_and(|text| !text.split('.').all(is_prerelease_part))
        || build.is_some_and(|text| !text.split('.').all(is_name))
    {
        return None;
    }
    let mut version = Version {
        numbers: [0; 3],
        is_prerelease: prerelease.is_some(),
    };
    let mut known = 3;
    for (place, number) in version.numbers.iter_mut().enumerate() {
        match parts.get(place) {
            None | Some(&("*" | "x" | "X")) => known = known.min(place),
            Some(part) => {
                let is_number = !part.is_empty() && part.bytes().all(|byte| byte.is_ascii_digit());
                if !is_number || is_number_with_zero(part) {
                    return None;
                }
                if place < known {
                    *number = part.parse().unwrap_or(u64::MAX);
                }
            }
        }
    }
    Some(Partial { version, known })
}

/// Whether the version of the compiler is in a range. Nothing for a text that is no range.
pub fn has_compiler(range: &str) -> Option<bool> {
    let is_space = |char: char| char.is_whitespace() || char == '\u{feff}';
    let mut has_alternative = false;
    let mut is_in = false;
    for alternative in range.trim_matches(is_space).split("||") {
        if alternative.is_empty() {
            continue;
        }
        has_alternative = true;
        is_in |= is_in_alternative(alternative.trim_matches(is_space), is_space)?;
    }
    Some(is_in || !has_alternative)
}

fn is_in_alternative(text: &str, is_space: impl Fn(char) -> bool) -> Option<bool> {
    let words: Vec<&str> = text.split(is_space).filter(|word| !word.is_empty()).collect();
    if words.is_empty() {
        return None;
    }
    if let [from, "-", to] = words.as_slice() {
        let (from, to) = (partial(from)?, partial(to)?);
        let is_after = from.known == 0 || from.version.compare_with_compiler().is_ge();
        let is_before = match to.known {
            0 => true,
            3 => to.version.compare_with_compiler().is_le(),
            known => to.version.next(known - 1).compare_with_compiler().is_lt(),
        };
        return Some(is_after && is_before);
    }
    let mut is_in = true;
    for word in words {
        is_in &= is_in_comparison(word)?;
    }
    Some(is_in)
}

fn is_in_comparison(word: &str) -> Option<bool> {
    let operator = ["<=", ">=", "~", "^", "<", ">", "="]
        .into_iter()
        .find(|operator| word.starts_with(operator))
        .unwrap_or_default();
    let Partial { version, known } = partial(&word[operator.len()..])?;
    if known == 0 {
        return Some(!matches!(operator, "<" | ">"));
    }
    let is_before = |version: Version| version.compare_with_compiler().is_lt();
    let is_from = |version: Version| version.compare_with_compiler().is_ge();
    Some(match operator {
        "~" => is_from(version) && is_before(version.next(usize::from(known > 1))),
        "^" => {
            let place = if version.numbers[0] > 0 || known < 2 {
                0
            } else if version.numbers[1] > 0 || known < 3 {
                1
            } else {
                2
            };
            is_from(version) && is_before(version.next(place))
        }
        "<" | ">=" => {
            let version = if known < 3 { version.earliest() } else { version };
            (operator == "<") == is_before(version)
        }
        "<=" | ">" => {
            let is_up_to = if known < 3 {
                is_before(version.next(known - 1).earliest())
            } else {
                version.compare_with_compiler().is_le()
            };
            (operator == "<=") == is_up_to
        }
        _ if known < 3 => is_from(version.earliest()) && is_before(version.next(known - 1).earliest()),
        _ => version.compare_with_compiler().is_eq(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_range_has_the_version_or_not() {
        for range in [
            "*",
            "",
            ">=4.2",
            "^6",
            "~6.0",
            "6",
            "6.0",
            "6.0.3",
            ">=6.0.3-beta",
            "<4 || >=5",
            "5 - 7",
            "5.0 - 6",
            "6.x",
            ">5",
            "<=6",
            "<6.1",
            ">=6.0.0 <6.1.0",
            "x",
        ] {
            assert_eq!(has_compiler(range), Some(true), "{range}");
        }
        for range in [
            "<6",
            "<=5",
            "^5",
            "~5.9",
            "6.0.2",
            ">6",
            "<6.0.3",
            "<*",
            "1 - 5",
            ">6.0",
            "6.0.3-beta",
            "^6.1",
        ] {
            assert_eq!(has_compiler(range), Some(false), "{range}");
        }
        for text in [
            "a",
            ">= 4.2",
            "01",
            "4.2.1.0",
            "4..1",
            "4.2-beta",
            "4 || || 5",
            "6.0.0-01",
        ] {
            assert_eq!(has_compiler(text), None, "{text}");
        }
    }
}
