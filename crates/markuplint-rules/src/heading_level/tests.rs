//! Tests for the heading levels.

use super::*;
use crate::test_util::{document_arena, html_arena, spec};

fn levels_of(html: &str, fragment: bool) -> Vec<Vec<u32>> {
    let arena = if fragment {
        html_arena(html)
    } else {
        document_arena(html)
    };
    let spec = spec();
    let trees = Trees::new(&arena, &spec);
    let levels = HeadingLevels::new(&arena, &spec, &trees);
    arena
        .elements()
        .filter(|(_, el)| heading_rank(el).is_some())
        .map(|(id, _)| levels.possible_levels(id, LevelOptions::default()).unwrap())
        .collect()
}

/// The offsets of the ancestors add up to a `headingreset`, and the level is capped at 9.
#[test]
fn v6_heading_level_sums_the_offsets_to_a_reset() {
    assert_eq!(
        levels_of(
            r#"<div headingoffset="2"><section headingoffset="1" headingreset><h2>a</h2></section><h2>b</h2><div headingoffset="9"><h1>c</h1></div></div>"#,
            false
        ),
        [vec![3], vec![4], vec![9]]
    );
}

/// A value that fails the rules for parsing non-negative integers adds 0.
#[test]
fn v6_heading_level_reads_a_non_negative_integer() {
    assert_eq!(
        levels_of(
            r#"<div headingoffset=" +1x"><h1>a</h1></div><div headingoffset="-1"><h1>b</h1></div><div headingoffset="-0"><h1>c</h1></div>"#,
            false
        ),
        [vec![2], vec![1], vec![1]]
    );
}

/// The usage site above a part of a page and the content of a `template` element may add any offset.
#[test]
fn v6_heading_level_of_a_part_of_a_page_is_not_known() {
    assert_eq!(levels_of("<h3>a</h3>", true), [vec![3, 4, 5, 6, 7, 8, 9]]);
    assert_eq!(
        levels_of("<html><body><template><h3>a</h3></template></body></html>", false),
        [vec![3, 4, 5, 6, 7, 8, 9]]
    );
    // A declarative shadow root is attached to its host, which is above it
    assert_eq!(
        levels_of(
            r#"<html><body><div headingoffset="1"><template shadowrootmode="open"><h1>a</h1></template></div></body></html>"#,
            false
        ),
        [vec![2]]
    );
}
