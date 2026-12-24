//! Offsets into a source, in the two units they come in.
//!
//! A JavaScript string is indexed by UTF-16 code units, and a Rust one by bytes. The Rust side works in bytes throughout:
//! what comes from the TypeScript side is converted when it enters ([`ByteIndex`]), and what goes to it when it leaves
//! ([`Utf16Index`]).

/// How many columns a character takes: a column is a UTF-16 code unit, as in the TS engine and the editors.
#[must_use]
pub fn units(ch: char) -> u32 {
    if ch.len_utf16() == 2 { 2 } else { 1 }
}

/// Maps a byte offset of a source to the UTF-16 code unit offset of the same position.
pub enum Utf16Index {
    /// Every byte is one code unit, so offsets are unchanged up to the end, which is given.
    Ascii(usize),
    /// `table[byte]` is the code unit offset, for every byte of the source and its end.
    Table(Vec<usize>),
}

impl Utf16Index {
    #[must_use]
    pub fn new(source: &str) -> Self {
        if source.is_ascii() {
            return Self::Ascii(source.len());
        }
        let mut table = Vec::with_capacity(source.len() + 1);
        let mut units = 0;
        for ch in source.chars() {
            // A byte inside a character has no position of its own; it takes the
            // start of the character so a stray offset never lands past it.
            for _ in 0..ch.len_utf8() {
                table.push(units);
            }
            units += ch.len_utf16();
        }
        table.push(units);
        Self::Table(table)
    }

    /// An offset past the end of the source stays at the end.
    #[must_use]
    pub fn get(&self, byte: usize) -> usize {
        match self {
            Self::Ascii(end) => byte.min(*end),
            Self::Table(table) => table.get(byte).copied().unwrap_or_else(|| table[table.len() - 1]),
        }
    }
}

/// Maps a UTF-16 code unit offset of a source to the byte offset of the same position.
pub enum ByteIndex {
    /// Every code unit is one byte, so offsets are unchanged up to the end, which is given.
    Ascii(usize),
    /// `table[unit]` is the byte offset, for every code unit of the source and its end.
    Table(Vec<usize>),
}

impl ByteIndex {
    #[must_use]
    pub fn new(source: &str) -> Self {
        if source.is_ascii() {
            return Self::Ascii(source.len());
        }
        let mut table = Vec::with_capacity(source.len() + 1);
        for (byte, ch) in source.char_indices() {
            // The second half of a surrogate pair has no position of its own; it takes the start of the character, so
            // that a slice at the offset is never inside one
            for _ in 0..ch.len_utf16() {
                table.push(byte);
            }
        }
        table.push(source.len());
        Self::Table(table)
    }

    /// An offset past the end of the source stays at the end.
    #[must_use]
    pub fn get(&self, unit: usize) -> usize {
        match self {
            Self::Ascii(end) => unit.min(*end),
            Self::Table(table) => table.get(unit).copied().unwrap_or_else(|| table[table.len() - 1]),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_two_indexes_are_the_inverse_of_each_other_at_every_character() {
        let source = "a\u{e9}\u{65e5}\u{1f600}b";
        let (bytes, units) = (ByteIndex::new(source), Utf16Index::new(source));
        let mut unit = 0;
        for (byte, ch) in source.char_indices() {
            assert_eq!((bytes.get(unit), units.get(byte)), (byte, unit), "{ch}");
            unit += ch.len_utf16();
        }
        assert_eq!((bytes.get(unit), units.get(source.len())), (source.len(), unit));
    }

    #[test]
    fn an_offset_inside_a_surrogate_pair_is_the_start_of_the_character() {
        assert_eq!(ByteIndex::new("\u{1f600}").get(1), 0);
    }

    #[test]
    fn an_offset_inside_the_bytes_of_a_character_is_its_start() {
        let units = Utf16Index::new("\u{1f600}\u{65e5}");
        assert_eq!([0, 1, 3, 4, 5, 6, 7].map(|byte| units.get(byte)), [0, 0, 0, 2, 2, 2, 3]);
    }

    #[test]
    fn a_character_outside_the_bmp_is_two_units() {
        assert_eq!(['a', '\u{65e5}', '\u{1f600}'].map(units), [1, 1, 2]);
    }

    #[test]
    fn an_offset_past_the_end_stays_at_the_end() {
        assert_eq!(ByteIndex::new("\u{e9}").get(9), 2);
        assert_eq!(ByteIndex::new("ab").get(9), 2);
        assert_eq!(Utf16Index::new("\u{e9}").get(9), 1);
        assert_eq!(Utf16Index::new("ab").get(9), 2);
    }
}
