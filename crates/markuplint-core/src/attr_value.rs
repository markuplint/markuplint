//! The value of an attribute that is written in the markup: what the language makes of its character references, the
//! counterpart of `decodeAttrValue` of `@markuplint/shared` (`packages/@markuplint/shared/src/functions.ts`).

use std::ops::RangeInclusive;

use serde::Deserialize;

use crate::char_ref::{find_longest_match, lookup_named};

/// TS `AttrValueDecoding`: how a language decodes the character references of an attribute value written in the markup
/// (not code).
///
/// @see <https://html.spec.whatwg.org/multipage/parsing.html#named-character-reference-state>
/// @see <https://github.com/typescript-eslint/typescript-eslint/blob/main/packages/typescript-estree/src/node-utils.ts#unescapeStringLiteralText>
/// @see <https://github.com/syntax-tree/mdast-util-mdx-jsx/blob/main/lib/index.js#exitMdxJsxTagAttributeValueLiteral>
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum AttrValueDecoding {
    /// As the tokenizer of HTML decodes an attribute value: a named reference without a semicolon before `=` or an
    /// ASCII alphanumeric is kept as written.
    #[default]
    Html,
    /// As JSX decodes a string attribute: the XHTML set of names, with a semicolon.
    Jsx,
    /// As MDX decodes a string attribute: the HTML set of names, with a semicolon.
    Mdx,
    /// Not at all: Astro passes a string attribute of a component to it as it is written.
    None,
}

/// An attribute value with its character references decoded, and where each character of it is written (TS
/// `DecodedAttrValue`).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DecodedAttrValue {
    pub value: String,
    /// The byte offset in the written value of each character of [`Self::value`] (that of the `&` for a
    /// character of a reference), and the length of the written value after them.
    pub offsets: Vec<usize>,
}

impl DecodedAttrValue {
    /// The value as written, each character where it is.
    #[must_use]
    pub fn as_written(raw: &str) -> Self {
        let mut offsets: Vec<usize> = raw.char_indices().map(|(index, _)| index).collect();
        offsets.push(raw.len());
        Self {
            value: raw.to_owned(),
            offsets,
        }
    }
}

/// TS `decodeAttrValue`: the value as the language decodes it.
///
/// > If the character reference was consumed as part of an attribute (return state is either attribute
/// > value (double-quoted) state, attribute value (single-quoted) state or attribute value (unquoted)
/// > state), and the last character matched is not a U+003B SEMICOLON character (;), and the next input
/// > character is either a U+003D EQUALS SIGN character (=) or an ASCII alphanumeric, then, for historical
/// > reasons, flush code points consumed as a character reference and switch to the return state.
///
/// @see <https://html.spec.whatwg.org/multipage/parsing.html#named-character-reference-state>
/// @see <https://html.spec.whatwg.org/multipage/parsing.html#numeric-character-reference-end-state>
#[must_use]
pub fn decode_attr_value(raw: &str, decoding: AttrValueDecoding) -> DecodedAttrValue {
    if decoding == AttrValueDecoding::None || !raw.contains('&') {
        return DecodedAttrValue::as_written(raw);
    }
    let mut value = String::with_capacity(raw.len());
    let mut offsets = Vec::with_capacity(raw.len() + 1);
    let mut index = 0;
    while index < raw.len() {
        let rest = &raw[index..];
        if rest.starts_with('&')
            && let Some((chars, len)) = read_reference(rest, decoding)
        {
            for ch in chars {
                value.push(ch);
                offsets.push(index);
            }
            index += len;
            continue;
        }
        let ch = rest.chars().next().unwrap_or('\0');
        value.push(ch);
        offsets.push(index);
        index += ch.len_utf8();
    }
    offsets.push(raw.len());
    DecodedAttrValue { value, offsets }
}

/// The characters of the reference at the start of `rest` (which starts with `&`) and its length, or `None` when it is
/// kept as written.
fn read_reference(rest: &str, decoding: AttrValueDecoding) -> Option<(Vec<char>, usize)> {
    if decoding == AttrValueDecoding::Jsx
        && let Some((ch, len)) = read_surrogate_pair(rest)
    {
        return Some((vec![ch], len));
    }
    if let Some(numeric) = rest.strip_prefix("&#") {
        return read_numeric_reference(numeric, decoding).map(|(code, len)| {
            // A lone surrogate, which a string of JavaScript holds as it is, has no `char`
            (vec![char::from_u32(code).unwrap_or('\u{FFFD}')], 2 + len)
        });
    }
    if decoding != AttrValueDecoding::Html {
        let len = 1 + rest[1..].bytes().take_while(u8::is_ascii_alphanumeric).count();
        let reference = rest.get(..=len).filter(|reference| reference.ends_with(';'))?;
        if decoding == AttrValueDecoding::Jsx {
            let name = &reference[1..len];
            XHTML_NAMES.binary_search(&name).ok()?;
            // XHTML has the angle brackets of the block of technical characters, where HTML has the mathematical ones
            match name {
                "lang" => return Some((vec!['\u{2329}'], reference.len())),
                "rang" => return Some((vec!['\u{232A}'], reference.len())),
                _ => {}
            }
        }
        return lookup_named(reference).map(|chars| (chars.to_vec(), reference.len()));
    }
    let (chars, len) = find_longest_match(rest)?;
    if !rest[..len].ends_with(';') {
        let next = rest[len..].chars().next();
        if next.is_some_and(|ch| ch == '=' || ch.is_ascii_alphanumeric()) {
            return None;
        }
    }
    Some((chars.to_vec(), len))
}

/// The character that two numeric references of JSX at the start of `rest` make, one of each half of a surrogate pair,
/// and their length: JSX adds the code point of each to a string of JavaScript, where the two are one character.
fn read_surrogate_pair(rest: &str) -> Option<(char, usize)> {
    let surrogate = |text: &str, half: RangeInclusive<u32>| {
        read_numeric_reference(text.strip_prefix("&#")?, AttrValueDecoding::Jsx)
            .filter(|(code, _)| half.contains(code))
            .map(|(code, len)| (code, 2 + len))
    };
    let (high, high_len) = surrogate(rest, 0xD800..=0xDBFF)?;
    let (low, low_len) = surrogate(&rest[high_len..], 0xDC00..=0xDFFF)?;
    let code = 0x1_0000 + ((high - 0xD800) << 10) + (low - 0xDC00);
    Some((char::from_u32(code)?, high_len + low_len))
}

/// The code point of a numeric reference and its length after `&#`.
fn read_numeric_reference(numeric: &str, decoding: AttrValueDecoding) -> Option<(u32, usize)> {
    let (digits_start, radix) = match numeric.as_bytes().first() {
        Some(b'x') => (1, 16),
        // JSX reads a lower-case `x` alone
        Some(b'X') if decoding != AttrValueDecoding::Jsx => (1, 16),
        _ => (0, 10),
    };
    let digits = &numeric[digits_start..];
    let digit_len = digits.bytes().take_while(|b| (*b as char).is_digit(radix)).count();
    if digit_len == 0 {
        return None;
    }
    let code = digits[..digit_len]
        .chars()
        .try_fold(0u32, |acc, ch| {
            acc.checked_mul(radix)
                .map(|n| n.saturating_add(ch.to_digit(radix).unwrap_or(0)))
        })
        .unwrap_or(u32::MAX);
    let mut len = digits_start + digit_len;
    if numeric[len..].starts_with(';') {
        len += 1;
    } else if decoding != AttrValueDecoding::Html {
        return None;
    }
    if decoding == AttrValueDecoding::Jsx {
        // The code point as it is
        return (code <= 0x10_FFFF).then_some((code, len));
    }
    Some((u32::from(numeric_reference_char(code)), len))
}

/// The character of a numeric character reference (the numeric character reference end state, which `parse-entities` of
/// MDX has as `characterReferenceInvalid`).
fn numeric_reference_char(code: u32) -> char {
    match code {
        0x00 => '\u{FFFD}',
        c if c > 0x10_FFFF || (0xD800..=0xDFFF).contains(&c) => '\u{FFFD}',
        0x80 => '\u{20AC}',
        0x82 => '\u{201A}',
        0x83 => '\u{0192}',
        0x84 => '\u{201E}',
        0x85 => '\u{2026}',
        0x86 => '\u{2020}',
        0x87 => '\u{2021}',
        0x88 => '\u{02C6}',
        0x89 => '\u{2030}',
        0x8A => '\u{0160}',
        0x8B => '\u{2039}',
        0x8C => '\u{0152}',
        0x8E => '\u{017D}',
        0x91 => '\u{2018}',
        0x92 => '\u{2019}',
        0x93 => '\u{201C}',
        0x94 => '\u{201D}',
        0x95 => '\u{2022}',
        0x96 => '\u{2013}',
        0x97 => '\u{2014}',
        0x98 => '\u{02DC}',
        0x99 => '\u{2122}',
        0x9A => '\u{0161}',
        0x9B => '\u{203A}',
        0x9C => '\u{0153}',
        0x9E => '\u{017E}',
        0x9F => '\u{0178}',
        c => char::from_u32(c).unwrap_or('\u{FFFD}'),
    }
}

/// The names of the character references of XHTML 1.0 (those of HTML 4 and `apos`), which are the ones that JSX has.
///
/// @see <https://www.w3.org/TR/xhtml1/#h-A2>
/// @see <https://facebook.github.io/jsx/#prod-JSXStringCharacter>
const XHTML_NAMES: &[&str] = &[
    "AElig", "Aacute", "Acirc", "Agrave", "Alpha", "Aring", "Atilde", "Auml", "Beta", "Ccedil", "Chi", "Dagger",
    "Delta", "ETH", "Eacute", "Ecirc", "Egrave", "Epsilon", "Eta", "Euml", "Gamma", "Iacute", "Icirc", "Igrave",
    "Iota", "Iuml", "Kappa", "Lambda", "Mu", "Ntilde", "Nu", "OElig", "Oacute", "Ocirc", "Ograve", "Omega", "Omicron",
    "Oslash", "Otilde", "Ouml", "Phi", "Pi", "Prime", "Psi", "Rho", "Scaron", "Sigma", "THORN", "Tau", "Theta",
    "Uacute", "Ucirc", "Ugrave", "Upsilon", "Uuml", "Xi", "Yacute", "Yuml", "Zeta", "aacute", "acirc", "acute",
    "aelig", "agrave", "alefsym", "alpha", "amp", "and", "ang", "apos", "aring", "asymp", "atilde", "auml", "bdquo",
    "beta", "brvbar", "bull", "cap", "ccedil", "cedil", "cent", "chi", "circ", "clubs", "cong", "copy", "crarr", "cup",
    "curren", "dArr", "dagger", "darr", "deg", "delta", "diams", "divide", "eacute", "ecirc", "egrave", "empty",
    "emsp", "ensp", "epsilon", "equiv", "eta", "eth", "euml", "euro", "exist", "fnof", "forall", "frac12", "frac14",
    "frac34", "frasl", "gamma", "ge", "gt", "hArr", "harr", "hearts", "hellip", "iacute", "icirc", "iexcl", "igrave",
    "image", "infin", "int", "iota", "iquest", "isin", "iuml", "kappa", "lArr", "lambda", "lang", "laquo", "larr",
    "lceil", "ldquo", "le", "lfloor", "lowast", "loz", "lrm", "lsaquo", "lsquo", "lt", "macr", "mdash", "micro",
    "middot", "minus", "mu", "nabla", "nbsp", "ndash", "ne", "ni", "not", "notin", "nsub", "ntilde", "nu", "oacute",
    "ocirc", "oelig", "ograve", "oline", "omega", "omicron", "oplus", "or", "ordf", "ordm", "oslash", "otilde",
    "otimes", "ouml", "para", "part", "permil", "perp", "phi", "pi", "piv", "plusmn", "pound", "prime", "prod", "prop",
    "psi", "quot", "rArr", "radic", "rang", "raquo", "rarr", "rceil", "rdquo", "real", "reg", "rfloor", "rho", "rlm",
    "rsaquo", "rsquo", "sbquo", "scaron", "sdot", "sect", "shy", "sigma", "sigmaf", "sim", "spades", "sub", "sube",
    "sum", "sup", "sup1", "sup2", "sup3", "supe", "szlig", "tau", "there4", "theta", "thetasym", "thinsp", "thorn",
    "tilde", "times", "trade", "uArr", "uacute", "uarr", "ucirc", "ugrave", "uml", "upsih", "upsilon", "uuml",
    "weierp", "xi", "yacute", "yen", "yuml", "zeta", "zwj", "zwnj",
];

#[cfg(test)]
mod tests;
