//! The values of the port against those of `decodeAttrValue` of `@markuplint/shared`.
//!
//! `expected.ndjson` is written by `packages/@markuplint/shared/src/decode-port.spec.ts`, which says how to update it.

use super::*;

#[derive(Deserialize)]
struct Case {
    decoding: AttrValueDecoding,
    raw: String,
    value: String,
    offsets: Vec<usize>,
}

/// What the tokenizer (and `parse-entities` of MDX, which has the same names) makes of the references that TS reads
/// otherwise, with `html-entities`: the brackets of HTML 4, and U+FFFD for the last code point.
const OF_THE_TOKENIZER: [(&str, &str); 3] = [
    ("&lang;", "\u{27E8}"),
    ("&rang;", "\u{27E9}"),
    ("&#1114111;", "\u{10FFFF}"),
];

/// The offsets in UTF-16 code units, as TS has them, of the characters of the value.
fn utf16_offsets(raw: &str, decoded: &DecodedAttrValue) -> Vec<usize> {
    let in_utf16 = |offset: &usize| raw[..*offset].encode_utf16().count();
    decoded.offsets.iter().map(in_utf16).collect()
}

/// The offsets of the first code unit of each character, and the length.
fn offsets_of_characters(value: &str, offsets: &[usize]) -> Vec<usize> {
    let mut at = 0;
    let mut found = vec![offsets[0]];
    for ch in value.chars() {
        at += ch.len_utf16();
        found.push(offsets[at]);
    }
    found
}

#[test]
fn v6_attr_value_001_the_values_are_those_of_decode_attr_value() {
    let cases: Vec<Case> = include_str!("expected.ndjson")
        .lines()
        .map(|line| serde_json::from_str(line).unwrap())
        .collect();
    assert!(!cases.is_empty());
    let different: Vec<_> = cases
        .into_iter()
        .filter_map(|case| {
            let decoded = decode_attr_value(&case.raw, case.decoding);
            let of_html = matches!(case.decoding, AttrValueDecoding::Html | AttrValueDecoding::Mdx);
            let of_the_tokenizer = OF_THE_TOKENIZER.iter().find(|(raw, _)| of_html && *raw == case.raw);
            let expected = match of_the_tokenizer {
                Some((raw, value)) => ((*value).to_owned(), vec![0, raw.len()]),
                None => {
                    let offsets = offsets_of_characters(&case.value, &case.offsets);
                    (case.value, offsets)
                }
            };
            let actual = (decoded.value.clone(), utf16_offsets(&case.raw, &decoded));
            (actual != expected).then_some((case.decoding, case.raw, actual, expected))
        })
        .collect();
    assert!(different.is_empty(), "{different:#?}");
}

#[test]
fn v6_attr_value_002_the_names_of_xhtml_are_sorted_and_known() {
    assert!(XHTML_NAMES.is_sorted());
    assert_eq!(XHTML_NAMES.len(), 253);
    for name in XHTML_NAMES {
        assert!(lookup_named(&format!("&{name};")).is_some(), "{name}");
    }
}

/// The offsets are in bytes.
#[test]
fn v6_attr_value_003_the_offsets_are_in_bytes() {
    let decoded = decode_attr_value("a&amp;\u{3042}b", AttrValueDecoding::Html);
    assert_eq!(decoded.value, "a&\u{3042}b");
    assert_eq!(decoded.offsets, [0, 1, 6, 9, 10]);
}
