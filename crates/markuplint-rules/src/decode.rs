//! Ports of `decodeEntities` and `decodeHref` from `@markuplint/shared`
//! (`packages/@markuplint/shared/src/functions.ts`).
//!
//! The value of an attribute is decoded by `markuplint_core::attr_value`.

use std::borrow::Cow;

use markuplint_core::char_ref::lookup_named;
use markuplint_core::mlast::NamespaceURI;
use markuplint_dom::arena::{DomArena, NodeId};
use markuplint_dom::node::DomNode;

/// The elements of the HTML namespace whose content the tokenizer reads without a character
/// reference: the RAWTEXT state (`style`, `xmp`, `iframe`, `noembed`, `noframes`), the script data
/// state (`script`) and the PLAINTEXT state (`plaintext`). `noscript` is RAWTEXT only where scripting
/// is enabled, which markuplint does not assume, so its content is markup. The content of `title` and
/// `textarea` is RCDATA, which decodes them. Port of `NO_CHARACTER_REFERENCE_ELEMENTS` of TS `MLText`.
///
/// @see <https://html.spec.whatwg.org/multipage/parsing.html#generic-raw-text-element-parsing-algorithm>
/// @see <https://html.spec.whatwg.org/multipage/parsing.html#rawtext-state>
/// @see <https://html.spec.whatwg.org/multipage/parsing.html#script-data-state>
/// @see <https://html.spec.whatwg.org/multipage/parsing.html#plaintext-state>
/// @see <https://html.spec.whatwg.org/multipage/parsing.html#rcdata-state>
const NO_CHARACTER_REFERENCE_ELEMENTS: &[&str] =
    &["script", "style", "xmp", "iframe", "noembed", "noframes", "plaintext"];

const CDATA_OPEN: &str = "<![CDATA[";
const CDATA_CLOSE: &str = "]]>";

/// The characters of a text node, as the DOM has them (TS `MLText#data`): the character references
/// of the source (`&#32;`, `&nbsp;`, `&lt;`) are decoded, as the tokenizer decodes them in the data
/// and RCDATA states, except in the content of an element whose content the tokenizer reads without
/// one (`script`, `style`, …). A language that reads its text otherwise (JSX, Markdown, Vue, Svelte)
/// hands the characters over itself (`MLASTText#data`), and they are the data. `raw` stays the
/// source text, which a rule that points at a position reads.
///
/// @see <https://dom.spec.whatwg.org/#dom-characterdata-data>
/// @see <https://html.spec.whatwg.org/multipage/parsing.html#data-state>
/// @see <https://html.spec.whatwg.org/multipage/parsing.html#character-reference-state>
#[must_use]
pub fn text_data(arena: &DomArena, id: NodeId) -> Cow<'_, str> {
    if let Some(data) = arena.language_text_data(id) {
        return Cow::Borrowed(data);
    }
    let Some(node) = arena.get(id) else {
        return Cow::Borrowed("");
    };
    let raw = node.base().map_or("", |base| base.raw.as_str());
    let parent = node
        .parent_id()
        .and_then(|parent| arena.get(parent))
        .and_then(DomNode::as_element);
    if let Some(parent) = parent {
        if matches!(parent.namespace, NamespaceURI::XHTML) {
            if NO_CHARACTER_REFERENCE_ELEMENTS.contains(&parent.base.node_name.as_str()) {
                return Cow::Borrowed(raw);
            }
        } else if raw.contains(CDATA_OPEN) {
            return Cow::Owned(read_foreign_text(raw));
        }
    }
    decode_text(raw)
}

/// [`text_data`] with only ASCII white space in it (or nothing): inter-element whitespace when it is
/// not empty. U+00A0 and the other non-ASCII white space are characters (TS `hasText`).
///
/// @see <https://infra.spec.whatwg.org/#ascii-whitespace>
#[must_use]
pub fn text_has_no_text(arena: &DomArena, id: NodeId) -> bool {
    text_data(arena, id).trim_ascii().is_empty()
}

/// TS `MLElement#textContent`: the characters of the text among the [`DomArena::child_nodes`] at any depth. What is in a
/// conditional block is not among them, as which branch renders is not known
/// ([`crate::conditional_block::expand_conditional_blocks`] reads them all).
///
/// @see <https://dom.spec.whatwg.org/#dom-node-textcontent>
#[must_use]
pub fn text_content(arena: &DomArena, id: NodeId) -> String {
    let mut text = String::new();
    for child in arena.child_nodes(id) {
        match arena.get(child) {
            Some(DomNode::Text(_)) => text.push_str(&text_data(arena, child)),
            Some(DomNode::Element(_)) => text.push_str(&text_content(arena, child)),
            _ => {}
        }
    }
    text
}

fn decode_text(raw: &str) -> Cow<'_, str> {
    if raw.contains('&') {
        Cow::Owned(decode_entities(raw))
    } else {
        Cow::Borrowed(raw)
    }
}

/// The characters of a text of foreign content that has CDATA sections: a section is its characters
/// as written, without its delimiters, up to the end of the source when it is not closed; the text
/// around the sections is decoded.
///
/// @see <https://html.spec.whatwg.org/multipage/parsing.html#cdata-section-state>
fn read_foreign_text(raw: &str) -> String {
    let mut data = String::new();
    let mut rest = raw;
    loop {
        let Some(open) = rest.find(CDATA_OPEN) else {
            data.push_str(&decode_text(rest));
            break;
        };
        data.push_str(&decode_text(&rest[..open]));
        let section = &rest[open + CDATA_OPEN.len()..];
        let Some(close) = section.find(CDATA_CLOSE) else {
            data.push_str(section);
            break;
        };
        data.push_str(&section[..close]);
        rest = &section[close + CDATA_CLOSE.len()..];
    }
    data
}

/// Named references with a semicolon that the `html5` body pattern of `html-entities`
/// tries before anything else, in its order: each starts with the name of a legacy
/// reference (one that may omit the semicolon), so it has to win over that prefix.
const PREFIXED_NAMES: &[&str] = &[
    "centerdot",
    "copysr",
    "divideontimes",
    "gtcc",
    "gtcir",
    "gtdot",
    "gtlPar",
    "gtquest",
    "gtrapprox",
    "gtrarr",
    "gtrdot",
    "gtreqless",
    "gtreqqless",
    "gtrless",
    "gtrsim",
    "ltcc",
    "ltcir",
    "ltdot",
    "lthree",
    "ltimes",
    "ltlarr",
    "ltquest",
    "ltrPar",
    "ltri",
    "ltrie",
    "ltrif",
    "notin",
    "notinE",
    "notindot",
    "notinva",
    "notinvb",
    "notinvc",
    "notni",
    "notniva",
    "notnivb",
    "notnivc",
    "parallel",
    "timesb",
    "timesbar",
    "timesd",
];

/// The legacy references (those that may omit the semicolon), in the order the
/// `html5` body pattern of `html-entities` tries them.
const LEGACY_NAMES: &[&str] = &[
    "AElig", "AMP", "Aacute", "Acirc", "Agrave", "Aring", "Atilde", "Auml", "COPY", "Ccedil", "ETH", "Eacute", "Ecirc",
    "Egrave", "Euml", "GT", "Iacute", "Icirc", "Igrave", "Iuml", "LT", "Ntilde", "Oacute", "Ocirc", "Ograve", "Oslash",
    "Otilde", "Ouml", "QUOT", "REG", "THORN", "Uacute", "Ucirc", "Ugrave", "Uuml", "Yacute", "aacute", "acirc",
    "acute", "aelig", "agrave", "amp", "aring", "atilde", "auml", "brvbar", "ccedil", "cedil", "cent", "copy",
    "curren", "deg", "divide", "eacute", "ecirc", "egrave", "eth", "euml", "frac12", "frac14", "frac34", "gt",
    "iacute", "icirc", "iexcl", "igrave", "iquest", "iuml", "laquo", "lt", "macr", "micro", "middot", "nbsp", "not",
    "ntilde", "oacute", "ocirc", "ograve", "ordf", "ordm", "oslash", "otilde", "ouml", "para", "plusmn", "pound",
    "quot", "raquo", "reg", "sect", "shy", "sup1", "sup2", "sup3", "szlig", "thorn", "times", "uacute", "ucirc",
    "ugrave", "uml", "uuml", "yacute", "yen", "yuml",
];

/// TS `decodeEntities`: `decode(text, { level: 'html5' })` of `html-entities` (2.x), whose
/// default scope `body` replaces, left to right, every match of
///
/// ```text
/// &<PREFIXED_NAMES>; | &(?:<LEGACY_NAMES>|#\d+|#[xX][\da-fA-F]+|[0-9a-zA-Z]+);?
/// ```
///
/// (alternatives in that order, the first that matches wins) with the referenced
/// characters, and leaves a match that names no reference as it is.
///
/// What a reference stands for is what the tokenizer makes of it, by the WHATWG table that the HTML
/// parser uses. `html-entities` differs from it in three: it maps `&lang;` and `&rang;` to U+2329 and
/// U+232A (the table: U+27E8, U+27E9), and `&#x10FFFF;` to U+FFFD.
///
/// @see <https://html.spec.whatwg.org/multipage/parsing.html#numeric-character-reference-end-state>
#[must_use]
pub fn decode_entities(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    let mut rest = text;
    while let Some(amp) = rest.find('&') {
        out.push_str(&rest[..amp]);
        let at = &rest[amp..];
        let len = match_reference(at);
        if len == 0 {
            out.push('&');
            rest = &at[1..];
            continue;
        }
        decode_reference(&at[..len], &mut out);
        rest = &at[len..];
    }
    out.push_str(rest);
    out
}

/// The length of the reference the body pattern matches at the start of `text` (which
/// starts with `&`), or 0 when it matches none.
fn match_reference(text: &str) -> usize {
    let body = &text[1..];
    for name in PREFIXED_NAMES {
        if body.strip_prefix(name).is_some_and(|after| after.starts_with(';')) {
            return 1 + name.len() + 1;
        }
    }
    let name_len = LEGACY_NAMES
        .iter()
        .find(|name| body.starts_with(**name))
        .map(|name| name.len())
        .or_else(|| {
            let digits = |s: &str, hex: bool| {
                s.bytes()
                    .take_while(|b| if hex { b.is_ascii_hexdigit() } else { b.is_ascii_digit() })
                    .count()
            };
            if let Some(num) = body.strip_prefix('#') {
                let dec = digits(num, false);
                if dec > 0 {
                    return Some(1 + dec);
                }
                if let Some(hex) = num.strip_prefix(['x', 'X']) {
                    let hex = digits(hex, true);
                    if hex > 0 {
                        return Some(2 + hex);
                    }
                }
                return None;
            }
            let alnum = body.bytes().take_while(u8::is_ascii_alphanumeric).count();
            (alnum > 0).then_some(alnum)
        });
    match name_len {
        Some(len) => 1 + len + usize::from(body[len..].starts_with(';')),
        None => 0,
    }
}

/// TS `getDecodedEntity` of `html-entities` for a matched `entity` (`&...`).
fn decode_reference(entity: &str, out: &mut String) {
    if let Some(chars) = lookup_named(entity) {
        out.extend(chars);
        return;
    }
    let Some(number) = entity.strip_prefix("&#") else {
        out.push_str(entity);
        return;
    };
    // `parseInt` of the digits (a trailing `;` ends them)
    let code = match number.strip_prefix(['x', 'X']) {
        Some(hex) => parse_prefix(hex, 16),
        None => parse_prefix(number, 10),
    };
    let code = numeric_unicode_map(code).unwrap_or(code);
    // A surrogate, and what is greater than U+10FFFF, has no `char`
    out.push(char::from_u32(code).unwrap_or('\u{FFFD}'));
}

/// The leading digits of `s` in `radix`, saturating at `u32::MAX`.
fn parse_prefix(s: &str, radix: u32) -> u32 {
    s.chars()
        .map_while(|c| c.to_digit(radix))
        .fold(0u32, |acc, d| acc.saturating_mul(radix).saturating_add(d))
}

/// `numericUnicodeMap` of `html-entities`: NUL and the C1 range as Windows-1252 maps them.
fn numeric_unicode_map(code: u32) -> Option<u32> {
    Some(match code {
        0 => 65533,
        128 => 8364,
        130 => 8218,
        131 => 402,
        132 => 8222,
        133 => 8230,
        134 => 8224,
        135 => 8225,
        136 => 710,
        137 => 8240,
        138 => 352,
        139 => 8249,
        140 => 338,
        142 => 381,
        145 => 8216,
        146 => 8217,
        147 => 8220,
        148 => 8221,
        149 => 8226,
        150 => 8211,
        151 => 8212,
        152 => 732,
        153 => 8482,
        154 => 353,
        155 => 8250,
        156 => 339,
        158 => 382,
        159 => 376,
        _ => return None,
    })
}

/// TS `decodeHref`: `decodeURIComponent(href)`, or `href` itself when that throws a
/// `URIError` — a `%` not followed by two hex digits, or escaped bytes that are not
/// UTF-8 (a literal character can never complete an escaped sequence, so decoding the
/// bytes as a whole is equivalent to the per-character algorithm).
#[must_use]
pub fn decode_href(href: &str) -> String {
    let bytes = href.as_bytes();
    let mut decoded = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' {
            let hex = bytes.get(i + 1..i + 3).and_then(|pair| {
                let pair = std::str::from_utf8(pair).ok()?;
                u8::from_str_radix(pair, 16)
                    .ok()
                    .filter(|_| pair.bytes().all(|b| b.is_ascii_hexdigit()))
            });
            let Some(byte) = hex else {
                return href.to_owned();
            };
            decoded.push(byte);
            i += 3;
        } else {
            decoded.push(bytes[i]);
            i += 1;
        }
    }
    String::from_utf8(decoded).unwrap_or_else(|_| href.to_owned())
}

#[cfg(test)]
mod tests {
    use markuplint_core::attr_value::{AttrValueDecoding, DecodedAttrValue};

    use super::*;

    fn decode_attr_value(raw: &str) -> DecodedAttrValue {
        markuplint_core::attr_value::decode_attr_value(raw, AttrValueDecoding::Html)
    }

    /// Expected values from `decodeEntities` of `@markuplint/shared`, but for `&lang;`, `&rang;` and `&#1114111;`, which
    /// are what the tokenizer makes of them.
    #[test]
    fn v6_decode_entities_001() {
        let cases: &[(&str, &str)] = &[
            ("", ""),
            ("a&amp;b", "a&b"),
            ("&amp", "&"),
            ("&ampfoo;", "&foo;"),
            ("&notit;", "\u{AC}it;"),
            ("&notin;", "\u{2209}"),
            ("&lang;", "\u{27E8}"),
            ("&rang;", "\u{27E9}"),
            ("&#38;", "&"),
            ("&#x26;", "&"),
            ("&#X26", "&"),
            ("&#0;", "\u{FFFD}"),
            ("&#128;", "\u{20AC}"),
            ("&#129;", "\u{81}"),
            ("&#xD83D;&#xDE00;", "\u{FFFD}\u{FFFD}"),
            ("&#xD800;", "\u{FFFD}"),
            ("&#1114111;", "\u{10FFFF}"),
            ("&#1114110;", "\u{10FFFE}"),
            ("&#99999999999999999999;", "\u{FFFD}"),
            ("&#x1F600;", "\u{1F600}"),
            ("&foo;", "&foo;"),
            ("&Abreve;", "\u{102}"),
            ("&Abreve", "&Abreve"),
            ("&;", "&;"),
            ("&#;", "&#;"),
            ("&#x;", "&#x;"),
            ("& amp;", "& amp;"),
            ("&centerdot;", "\u{B7}"),
            ("&cent", "\u{A2}"),
            ("&ltrie;", "\u{22B4}"),
            ("&ltri;", "\u{25C3}"),
            ("&lt;rie", "<rie"),
            ("&AMP;x", "&x"),
            ("&#65abc", "Aabc"),
            ("&#x41g", "Ag"),
            ("&&amp;&", "&&&"),
            ("x&nbsp;y&nbspz", "x\u{A0}y\u{A0}z"),
            ("&NotEqualTilde;", "\u{2242}\u{338}"),
            ("&acE;", "\u{223E}\u{333}"),
            ("&#xFFFF;", "\u{FFFF}"),
            ("&#65536;", "\u{10000}"),
        ];
        for (input, expected) in cases {
            assert_eq!(decode_entities(input), *expected, "{input}");
        }
    }

    /// Expected values from `decodeAttrValue(raw, 'html')` of `@markuplint/shared`.
    #[test]
    fn v6_decode_attr_value_001() {
        let cases: &[(&str, &str)] = &[
            ("&#116;rue", "true"),
            ("&#x74;rue", "true"),
            ("&amp;", "&"),
            ("&amp", "&"),
            ("&ampx", "&ampx"),
            ("&amp=", "&amp="),
            ("&#;", "&#;"),
            ("&#0;", "\u{FFFD}"),
            ("&#128;", "\u{20AC}"),
            ("a&nbsp;b", "a\u{A0}b"),
            ("&notit;", "&notit;"),
            ("&not x", "\u{AC} x"),
        ];
        for (input, expected) in cases {
            assert_eq!(decode_attr_value(input).value, *expected, "{input}");
        }
        assert_eq!(decode_attr_value("a&#98;c").offsets, vec![0, 1, 6, 7]);
    }

    /// Expected values from `decodeHref` of `@markuplint/shared`.
    #[test]
    fn v6_decode_href_001() {
        let cases: &[(&str, &str)] = &[
            ("foo", "foo"),
            ("a%20b", "a b"),
            ("%E3%81%82", "\u{3042}"),
            ("%", "%"),
            ("%2", "%2"),
            ("%zz", "%zz"),
            ("%+F", "%+F"),
            ("%C3", "%C3"),
            ("%C3%28", "%C3%28"),
            ("%ED%A0%80", "%ED%A0%80"),
            ("%F4%90%80%80", "%F4%90%80%80"),
            ("apple%3Aorange", "apple:orange"),
            ("%25", "%"),
            ("a%2Fb", "a/b"),
            ("%c3%a9", "\u{E9}"),
            ("%C0%AF", "%C0%AF"),
            ("%E3%81", "%E3%81"),
            ("\u{3042}%E3%81%82", "\u{3042}\u{3042}"),
            ("%E3\u{3042}", "%E3\u{3042}"),
        ];
        for (input, expected) in cases {
            assert_eq!(decode_href(input), *expected, "{input}");
        }
    }

    #[derive(serde::Deserialize)]
    struct Case {
        function: String,
        raw: String,
        value: String,
    }

    /// The values of `decodeEntities` and `decodeHref` of `@markuplint/shared`, as
    /// `packages/@markuplint/shared/src/decode-port.spec.ts` writes them (it says how to update the file), but for the
    /// references that `html-entities` reads otherwise than the tokenizer.
    #[test]
    fn v6_decode_values_of_ts_001() {
        let of_the_tokenizer = [
            ("&lang;", "\u{27E8}"),
            ("&rang;", "\u{27E9}"),
            ("&#1114111;", "\u{10FFFF}"),
        ];
        let cases: Vec<Case> = include_str!("decode/expected.ndjson")
            .lines()
            .map(|line| serde_json::from_str(line).unwrap())
            .collect();
        assert!(!cases.is_empty());
        for Case { function, raw, value } in cases {
            if function == "decodeHref" {
                assert_eq!(decode_href(&raw), value, "{raw}");
                continue;
            }
            let expected = of_the_tokenizer.iter().find(|(name, _)| *name == raw);
            assert_eq!(
                decode_entities(&raw),
                expected.map_or(value.as_str(), |(_, value)| value),
                "{raw}"
            );
        }
    }
}
