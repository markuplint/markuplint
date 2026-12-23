//! What a pattern makes of a text, against JavaScript.
//!
//! `expected.ndjson` is written by `packages/@markuplint/types/src/js-regex-port.spec.ts`, which has Node.js match the
//! texts with the patterns. A case that is right here and wrong there is a change of Node.js: write the file again.

use std::collections::BTreeMap;

use super::*;
use crate::js_string::{code_units, from_code_units};

#[test]
fn variable_length_lookbehind() {
    let re = JsRegex::new(r"(?<![^\s]+)noreferrer(?![^\s]+)", "").unwrap();
    assert!(re.is_match("noreferrer noopener"));
    assert!(re.is_match("noopener noreferrer"));
    assert!(!re.is_match("noreferrernoopener"));
    assert!(!re.is_match("xnoreferrer"));
}

#[test]
fn cached_compiles_once_and_remembers_a_failure() {
    let first = JsRegex::cached(r"^cached-\d+$", "").unwrap();
    let second = JsRegex::cached(r"^cached-\d+$", "").unwrap();
    assert!(Rc::ptr_eq(&first, &second));
    assert!(first.is_match("cached-1"));
    assert!(JsRegex::cached("(", "").is_none());
    // The failure is kept in the cache, so it is not compiled again.
    assert!(CACHE.with(|cache| cache.borrow()[""]["("].is_none()));
    assert!(JsRegex::cached("(", "").is_none());
}

#[test]
fn split_literal_is_the_regular_expression() {
    use crate::equivalence::for_each_string;

    for flags in ["gim", "gi"] {
        let re = regex::Regex::new(&format!(r"^/([^\n\r\u{{2028}}\u{{2029}}]*)/([{flags}]*)$")).unwrap();
        let alphabet = [
            "/", "a", "g", "i", "m", "x", "G", "\n", "\r", "\u{2028}", "\u{2029}", "\u{85}",
        ];
        for_each_string(&alphabet, 5, &mut |s| {
            let expected = re
                .captures(s)
                .map(|c| (c.get(1).unwrap().as_str(), c.get(2).unwrap().as_str()));
            assert_eq!(split_literal(s, flags), expected, "split_literal({s:?}, {flags:?})");
        });
    }
}

#[test]
fn captures_are_numbered_and_named() {
    let re = JsRegex::new(r"^(?<value>a(b))(c)?$", "").unwrap();
    let caps = re.captures("ab").unwrap();
    assert_eq!(
        caps.numbered,
        [Some("ab".to_owned()), Some("ab".to_owned()), Some("b".to_owned()), None]
    );
    assert_eq!(caps.named, [("value".to_owned(), "ab".to_owned())]);
    assert_eq!(caps.ranges, [Some(0..2), Some(0..2), Some(1..2), None]);
    assert!(re.captures("x").is_none());
    let behind = JsRegex::new(r"(?<![^\s]+)(no)(?![^\s]+)", "").unwrap();
    let caps = behind.captures("x no y").unwrap();
    assert_eq!(caps.numbered[1], Some("no".to_owned()));
    assert_eq!(caps.ranges[1], Some(2..4));
}

/// A line of `expected.ndjson`.
#[derive(serde::Deserialize)]
struct Case {
    pattern: String,
    flags: String,
    /// What is found in each text, `None` for no match; `None` for all of them when it is no regular expression
    results: Option<Vec<(String, Option<Found>)>>,
}

/// Where the groups of a match are, in code units.
#[derive(serde::Deserialize)]
struct Found {
    groups: Vec<Option<(usize, usize)>>,
    #[serde(default)]
    named: BTreeMap<String, (usize, usize)>,
}

#[test]
fn a_text_is_matched_as_javascript_matches_it() {
    let cases: Vec<Case> = include_str!("expected.ndjson")
        .lines()
        .map(|line| serde_json::from_str(line).unwrap())
        .collect();
    assert!(cases.len() > 300);
    for Case {
        pattern,
        flags,
        results,
    } in cases
    {
        let regex = JsRegex::new(&pattern, &flags);
        assert_eq!(regex.is_some(), results.is_some(), "/{pattern}/{flags}");
        for (text, expected) in results.into_iter().flatten() {
            let regex = regex.as_ref().unwrap();
            let place = format!("/{pattern}/{flags} on {text:?}");
            assert_eq!(regex.is_match(&text), expected.is_some(), "{place}");
            let captures = regex.captures(&text);
            let units = code_units(&text);
            let captures_of_units = JsRegex::for_code_units(&pattern, &flags).unwrap().captures(&units);
            let Some(expected) = expected else {
                assert_eq!((captures, captures_of_units), (None, None), "{place}");
                continue;
            };
            let captures = captures.expect(&place);
            let captures_of_units = captures_of_units.expect(&place);
            let text_at = |(start, end): (usize, usize)| {
                let part: String = units.chars().skip(start).take(end - start).collect();
                from_code_units(&part).into_owned()
            };
            let unit_at = |offset: usize| units[..offset].chars().count();

            let groups: Vec<_> = expected.groups.iter().map(|group| group.map(text_at)).collect();
            assert_eq!(captures.numbered, groups, "{place}");
            let named: BTreeMap<_, _> = expected
                .named
                .into_iter()
                .map(|(name, at)| (name, text_at(at)))
                .collect();
            assert_eq!(captures.named.into_iter().collect::<BTreeMap<_, _>>(), named, "{place}");
            let places: Vec<_> = captures_of_units
                .ranges
                .into_iter()
                .map(|range| range.map(|range| (unit_at(range.start), unit_at(range.end))))
                .collect();
            assert_eq!(places, expected.groups, "{place}");
        }
    }
}

#[test]
fn a_text_of_code_units_is_matched_as_the_text() {
    let text = "\u{131}\u{1D7D9}a\u{1F389}x";
    let units = code_units(text);
    for (pattern, flags, group, place) in [
        // The first half
        (r"\u{131}\D", "i", "\u{131}\u{FFFD}", 0..2),
        (r"\u{131}..a", "i", "\u{131}\u{1D7D9}a", 0..4),
        (r"a..x", "", "a\u{1F389}x", 3..7),
        // The whole character, which is a number
        (r"\p{N}a", "u", "\u{1D7D9}a", 1..4),
        (r"a.x", "iu", "a\u{1F389}x", 3..7),
    ] {
        let pattern = pattern.replace(r"\u{131}", "\u{131}");
        let captures = JsRegex::for_code_units(&pattern, flags)
            .unwrap()
            .captures(&units)
            .unwrap();
        let range = captures.ranges[0].clone().unwrap();
        assert_eq!(
            captures.numbered[0].as_deref(),
            units.get(range.clone()),
            "/{pattern}/{flags}"
        );
        assert_eq!(from_code_units(&units[range.clone()]), group, "/{pattern}/{flags}");
        let unit_at = |offset: usize| units[..offset].chars().count();
        assert_eq!(unit_at(range.start)..unit_at(range.end), place, "/{pattern}/{flags}");
    }
}

#[test]
fn a_literal_that_javascript_rejects_is_none() {
    assert!(read_literal("/a)(b/y", false).flatten().is_none());
}

#[test]
fn a_literal_that_is_too_large_is_told_from_one_that_is_wrong() {
    let nested = |depth: usize| format!("{}a{}", "(".repeat(depth), ")".repeat(depth));
    assert!(JsRegex::new(&nested(255), "").is_some());
    for (pattern, flags) in [
        (nested(256), ""),
        (format!("{}a{}", "[".repeat(300), "]".repeat(300)), "v"),
        ("(a)".repeat(70_000), ""),
    ] {
        assert!(JsRegex::new(&pattern, flags).is_none());
        assert_ne!(reason_of_unread(&format!("/{pattern}/{flags}")), "");
    }
    assert_ne!(reason_of_unread(&nested(256)), "");
    for wrong in ["/(/", r"/\(\(a)/", "/[((]a)/", "a)"] {
        assert_eq!(reason_of_unread(wrong), "", "{wrong}");
    }
}

#[test]
fn the_s_flag_lets_the_dot_match_a_line_terminator() {
    assert!(!JsRegex::new("^.$", "").unwrap().is_match("\n"));
    assert!(JsRegex::new("^.$", "s").unwrap().is_match("\n"));
}

#[test]
fn a_sticky_literal_matches_at_the_start_of_the_text_only() {
    const TEXTS: [&str; 6] = ["foo", "xfoo", "foo\nbar", "bar\nfoo", "xbar", "FOO"];
    // What `test()` of JavaScript gives for each of the texts
    for (literal, hits) in [
        ("/foo|bar/y", [true, false, true, true, false, false]),
        ("/foo|bar/iy", [true, false, true, true, false, true]),
        ("/foo$/my", [true, false, true, false, false, false]),
        ("/^foo/my", [true, false, true, false, false, false]),
        ("/^bar$/my", [false, false, false, true, false, false]),
    ] {
        let re = read_literal(literal, false).flatten().unwrap();
        assert_eq!(TEXTS.map(|text| re.is_match(text)), hits, "{literal}");
    }
}

#[test]
fn plain_pattern_with_flags() {
    let re = JsRegex::new(r"^\/|^https:\/\/", "i").unwrap();
    assert!(re.is_match("HTTPS://example.com"));
    assert!(!re.is_match("./path"));
}

/// @see <https://tc39.es/ecma262/multipage/text-processing.html#sec-runtime-semantics-canonicalize-ch>
fn canonicalize(character: char) -> char {
    let mut upper = character.to_uppercase();
    match (upper.next(), upper.next()) {
        (Some(upper), None) if character.is_ascii() || !upper.is_ascii() => upper,
        _ => character,
    }
}

#[test]
fn a_character_matches_the_cases_that_it_has_without_the_u_flag() {
    // The blocks that have the letters whose case is folded in another way. The cases are those that Rust knows: when a new
    // version of Unicode gives one of these letters another case, this fails until `regress` knows it too
    let blocks = ['\u{80}'..='\u{556}', '\u{1E00}'..='\u{218F}', '\u{FB00}'..='\u{FB06}'];
    let is_covered = |character: char| blocks.iter().any(|block| block.contains(&character));
    for character in blocks.iter().cloned().flatten() {
        let mut cases = vec!['i', 'k', 's'];
        for one in [character, canonicalize(character)] {
            cases.extend(
                one.to_lowercase()
                    .chain(one.to_uppercase())
                    .flat_map(char::to_lowercase),
            );
            cases.extend(
                one.to_lowercase()
                    .chain(one.to_uppercase())
                    .flat_map(char::to_uppercase),
            );
        }
        let one = JsRegex::new(&format!("^{character}$"), "i").unwrap();
        let class = JsRegex::new(&format!("^[{character}]$"), "i").unwrap();
        // A letter elsewhere may be newer than what `regress` knows of Unicode
        for case in cases.into_iter().filter(|case| case.is_ascii() || is_covered(*case)) {
            let is_case = canonicalize(case) == canonicalize(character);
            assert_eq!(one.is_match(&case.to_string()), is_case, "/{character}/i on {case}");
            assert_eq!(class.is_match(&case.to_string()), is_case, "/[{character}]/i on {case}");
        }
    }
}

#[test]
fn a_loop_in_a_loop_is_told_only_where_it_is_counted_wrong() {
    let nests_loops = |pattern: &str, flags: &str| JsRegex::new(pattern, flags).unwrap().nests_loops;
    for pattern in [
        "(?:(a|b)+c)*",
        "(?:(a|b)+c){2}",
        "(?:(?:a|b){2}c)+",
        "(?:(?:a|b){1,2}c)+",
        "(?:(?:a|b){2,}c)+",
        "(?:(?:a|)*c)+",
        "(?:(?:a?b?)*c)+",
        "(?:(?:a|)?c)+",
        "(?:(?:(a|b)+c)?d)+",
        "(?:(?:(?:a|bc?){3})d|e)+",
        "(?:(a+b){2}c)+",
        r"(?:(?:a|(b)\1)+c)+",
    ] {
        assert!(nests_loops(pattern, ""), "{pattern}");
    }
    for pattern in [
        "(?:a|b)+",
        "(a|b)+c",
        "(?:a+b)*",
        "(?:(?:ab)+c)*",
        "(?:(?:ab){2}c)*",
        "(?:(a|b)*c)*",
        "(?:(a|b)?c)*",
        "(?:(a|b)??c)*",
        "(?:(?:a|b)+c)*",
        "(?:(?:a|b)+?c)*",
        "(?:(a|b)+c)?",
        "(?:(a|b)+c){1}",
        "(?:(a|b)+c){0,1}",
        "(?:(?=(a|b)+)c)*",
        r"(?:(?:ab?\b)*c)*",
        r"(?:[^\s,]+\s*)+",
        "^(?:[a-z]+-)*[a-z]+$",
    ] {
        assert!(!nests_loops(pattern, ""), "{pattern}");
    }
    assert!(nests_loops(r"(?:[\q{ab|c}]{2}d)+", "v"));
    assert!(!nests_loops(r"(?:[a[b&&\w]]{2}d)+", "iv"));
    assert!(!nests_loops(r"(?:\p{L}{2}d)+", "v"));
}

#[test]
fn a_group_is_at_the_offsets_of_the_text_in_bytes() {
    for (pattern, flags, text, ranges) in [
        ("b", "", "\u{E9}\u{1F600}b", [Some(6..7), None]),
        ("b", "u", "\u{E9}\u{1F600}b", [Some(6..7), None]),
        ("$", "", "\u{1F600}", [Some(4..4), None]),
        ("t", "i", "\u{17F}T", [Some(2..3), None]),
        // Between the halves of a character is the start of the character
        (r"(\W)b", "", "\u{E9}\u{1F600}b", [Some(2..7), Some(2..6)]),
        (r"\u{E9}(\W)", "", "\u{E9}\u{1F600}b", [Some(0..2), Some(2..2)]),
        (r"(\W)b", "u", "\u{E9}\u{1F600}b", [Some(2..7), Some(2..6)]),
    ] {
        let found = JsRegex::new(&pattern.replace(r"\u{E9}", "\u{E9}"), flags)
            .unwrap()
            .captures(text)
            .map(|captures| captures.ranges);
        let expected: Vec<_> = ranges
            .into_iter()
            .take(1 + usize::from(pattern.contains('(')))
            .collect();
        assert_eq!(found, Some(expected), "/{pattern}/{flags} on {text:?}");
    }
}

#[test]
fn a_pattern_of_many_parts_does_not_overflow_the_stack() {
    let re = JsRegex::new(&format!("^(?:{}b)$", "a|".repeat(50_000)), "").unwrap();
    assert!(re.is_match("a"));
    assert!(re.is_match("b"));
    assert!(!re.is_match("c"));
    let strings = JsRegex::new(&format!(r"^[\q{{{}ab}}]$", "aa|".repeat(50_000)), "iv").unwrap();
    assert!(strings.is_match("AB"));
    let nested = |depth: usize| JsRegex::new(&format!("{}a{}", "(".repeat(depth), ")".repeat(depth)), "");
    assert!(nested(200).unwrap().is_match("a"));
    assert!(nested(50_000).is_none());
    let classes = |depth: usize| JsRegex::new(&format!("{}a{}", "[".repeat(depth), "]".repeat(depth)), "v");
    assert!(classes(200).unwrap().is_match("a"));
    assert!(classes(50_000).is_none());
}

#[test]
fn what_is_written_for_a_class_has_one_way_to_match_a_character() {
    // Two would be tried for each character before the text is given up
    let text = format!("{}!", "a".repeat(60));
    for pattern in [
        r"^[[a&&\w][a&&\p{L}]]+$",
        r"^(?:[[a&&\w][a&&\p{L}]])+$",
        r"^[\q{aa|AA|aA}]+$",
    ] {
        assert!(!JsRegex::new(pattern, "iv").unwrap().is_match(&text), "{pattern}");
    }
}
