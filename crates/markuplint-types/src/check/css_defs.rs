//! Port of `packages/@markuplint/types/src/css-defs.ts`: the CSS-syntax keyword types markuplint
//! defines itself (SVG attribute grammars and the like).

use super::types::CheckResult;
use crate::w3c::smil_timing;

/// One entry of TS `cssDefs`.
pub struct CssDef {
    pub ref_: &'static str,
    /// `syntax.apply` and `syntax.def`; `None` for an entry that has an `is` instead.
    pub syntax: Option<(&'static str, &'static [(&'static str, &'static str)])>,
    /// TS `is`: the checker of an entry that is not a syntax; `None` (with no `syntax`) for one
    /// whose `is` always matches.
    pub is: Option<fn(&str) -> CheckResult>,
}

const fn always(ref_: &'static str) -> CssDef {
    CssDef {
        ref_,
        syntax: None,
        is: None,
    }
}

const fn checker(ref_: &'static str, is: fn(&str) -> CheckResult) -> CssDef {
    CssDef {
        ref_,
        syntax: None,
        is: Some(is),
    }
}

const fn syntax(ref_: &'static str, apply: &'static str, def: &'static [(&'static str, &'static str)]) -> CssDef {
    CssDef {
        ref_,
        syntax: Some((apply, def)),
        is: None,
    }
}

/// What `<svg-length>` of css-tree is (`<length> | <percentage> | <number>`), limited to 0 or more.
/// The `def` of the types below share it, so that a fix of the range is one edit.
const NON_NEGATIVE_SVG_LENGTH: &str = "<percentage [0,∞]> | <length [0,∞]> | <number [0,∞]>";

/// The section of `repeatCount`, the attribute that `<positive-number>` is for; its `ref` and its
/// match share it.
const REPEAT_COUNT_REF: &str = "https://w3c.github.io/svgwg/specs/animations/#RepeatCountAttribute";

/// TS `<positive-number>`: a `<number>` greater than 0, read as CSS reads a number: the value of
/// `repeatCount` beside its keyword. The grammar of css-tree has no open range, so 0 is rejected
/// after the match.
///
/// > This is a (base 10) "floating point" numeric value that specifies the number of iterations.
/// > […] Values must be greater than 0.
///
/// @see <https://w3c.github.io/svgwg/specs/animations/#RepeatCountAttribute>
fn positive_number(value: &str) -> CheckResult {
    let syntax = super::css_syntax::CustomCssSyntax {
        ref_: REPEAT_COUNT_REF,
        apply: "<positive-number>",
        def: &[("positive-number", "<number [0,∞]>")],
    };
    let result = super::css_syntax::css_syntax_match(value, &super::css_syntax::CssSyntax::Custom(&syntax))
        .unwrap_or_else(super::types::matched);
    if !result.is_matched() {
        return result;
    }
    // css-tree has matched one CSS number of 0 or more, maybe with comments. A math function is
    // not worked out: CSS clamps its result to the range rather than calling it invalid
    let mut number = String::new();
    let mut rest = value;
    while let Some(start) = rest.find("/*") {
        number.push_str(&rest[..start]);
        rest = rest[start + 2..]
            .find("*/")
            .map_or("", |end| &rest[start + 2 + end + 2..]);
    }
    number.push_str(rest);
    let number = number.trim();
    if number.contains('(') {
        return super::types::matched();
    }
    // It is 0 when its digits before the exponent are all 0
    let significand = number.split(['e', 'E']).next().unwrap_or_default();
    if significand.bytes().any(|b| (b'1'..=b'9').contains(&b)) {
        super::types::matched()
    } else {
        super::types::unmatched_with(
            value,
            super::types::Reason::OutOfRange,
            super::types::UnmatchedOpts {
                expects: Some(vec![super::types::Expect {
                    type_: super::types::ExpectType::Common,
                    value: "a number greater than 0".to_owned(),
                }]),
                ..super::types::UnmatchedOpts::default()
            },
        )
    }
}

/// TS `cssDefs`.
pub const CSS_DEFS: &[(&str, CssDef)] = &[
    (
        "<css-declaration-list>",
        syntax(
            "https://drafts.csswg.org/css-style-attr/#syntax",
            "<css-declaration-list>",
            &[("css-declaration-list", "<declaration-list>")],
        ),
    ),
    (
        "<class-list>",
        syntax(
            "https://www.w3.org/TR/SVG/styling.html#ClassAttribute",
            "<class-list>",
            &[("class-list", "<ident-token>*")],
        ),
    ),
    (
        "<svg-font-size>",
        always("https://drafts.csswg.org/css-fonts-5/#descdef-font-face-font-size"),
    ),
    (
        "<svg-font-size-adjust>",
        always("https://drafts.csswg.org/css-fonts-5/#propdef-font-size-adjust"),
    ),
    (
        "<'color-profile'>",
        always("https://www.w3.org/TR/SVG11/color.html#ColorProfileProperty"),
    ),
    (
        "<'color-rendering'>",
        always("https://www.w3.org/TR/SVG11/painting.html#ColorRenderingProperty"),
    ),
    (
        "<'enable-background'>",
        always("https://www.w3.org/TR/SVG11/filters.html#EnableBackgroundProperty"),
    ),
    (
        "<list-of-svg-feature-string>",
        always("https://www.w3.org/TR/SVG11/feature.html"),
    ),
    (
        "<animatable-value>",
        // Validation not yet implemented; always passes
        always("https://w3c.github.io/svgwg/specs/animations/#FromAttribute"),
    ),
    (
        "<begin-value-list>",
        checker(
            "https://w3c.github.io/svgwg/specs/animations/#BeginValueListSyntax",
            smil_timing::check_timing_value_list,
        ),
    ),
    (
        "<end-value-list>",
        checker(
            "https://w3c.github.io/svgwg/specs/animations/#EndValueListSyntax",
            smil_timing::check_timing_value_list,
        ),
    ),
    (
        "<list-of-value>",
        checker(
            "https://w3c.github.io/svgwg/specs/animations/#ValuesAttribute",
            smil_timing::check_list_of_value,
        ),
    ),
    (
        "<clock-value>",
        checker("https://w3c.github.io/svgwg/specs/animations/#ClockValueSyntax", |v| {
            smil_timing::check_clock_value(v, false)
        }),
    ),
    // A Clock-value greater than 0: the value of `dur` and `max` beside their keywords.
    //
    // > Value must be greater than 0.
    //
    // The `ref` is the section of `dur`, the first that states the range. SMIL Animation states it
    // for `max`; an error message of `max` links to the section of `dur` too.
    //
    // @see https://w3c.github.io/svgwg/specs/animations/#DurAttribute
    // @see https://www.w3.org/TR/smil-animation/#MinMax
    (
        "<positive-clock-value>",
        checker("https://w3c.github.io/svgwg/specs/animations/#DurAttribute", |v| {
            smil_timing::check_clock_value(v, true)
        }),
    ),
    (
        "<color-matrix>",
        syntax(
            "https://drafts.csswg.org/filter-effects-1/#element-attrdef-fecolormatrix-values",
            "<color-matrix>",
            &[("color-matrix", "[ <number-zero-one> [,]? ]{19} <number-zero-one>")],
        ),
    ),
    // What `<svg-length>` is, limited to 0 or more: the value of a presentation attribute that the
    // specification gives the range `[0,∞]`. A negative value is out of range; a negative result of
    // a math function is not: it is clamped to the range, as css-tree reads the range.
    //
    // > A negative length or percentage for r is invalid
    //
    // @see https://w3c.github.io/svgwg/svg2-draft/geometry.html#R
    (
        "<non-negative-svg-length>",
        syntax(
            "https://w3c.github.io/svgwg/svg2-draft/geometry.html#R",
            "<non-negative-svg-length>",
            &[("non-negative-svg-length", NON_NEGATIVE_SVG_LENGTH)],
        ),
    ),
    // A `<number>` of 0 or more, read as CSS reads a number (`+5` and `1e2` are numbers).
    //
    // > A negative value is out of range, so the attribute is treated as its initial value
    //
    // @see https://w3c.github.io/svgwg/svg2-draft/paths.html#PathLengthAttribute
    (
        "<non-negative-number>",
        syntax(
            "https://w3c.github.io/svgwg/svg2-draft/paths.html#PathLengthAttribute",
            "<non-negative-number>",
            &[("non-negative-number", "<number [0,∞]>")],
        ),
    ),
    ("<positive-number>", checker(REPEAT_COUNT_REF, positive_number)),
    // The `stroke-width` property as css-tree defines it (`<svg-length>`), limited to 0 or more.
    //
    // > A negative value is invalid.
    //
    // @see https://w3c.github.io/svgwg/svg2-draft/painting.html#StrokeWidth
    (
        "<svg-stroke-width>",
        syntax(
            "https://w3c.github.io/svgwg/svg2-draft/painting.html#StrokeWidth",
            "<svg-stroke-width>",
            &[
                ("non-negative-svg-length", NON_NEGATIVE_SVG_LENGTH),
                ("svg-stroke-width", "<non-negative-svg-length>"),
            ],
        ),
    ),
    // The `stroke-dasharray` property as css-tree defines it (`none | [ <svg-length>+ ]#`), with no
    // negative value in the list.
    //
    // > If any value in the list is negative, the <dasharray> value is invalid.
    //
    // @see https://w3c.github.io/svgwg/svg2-draft/painting.html#StrokeDashing
    (
        "<svg-stroke-dasharray>",
        syntax(
            "https://w3c.github.io/svgwg/svg2-draft/painting.html#StrokeDashing",
            "<svg-stroke-dasharray>",
            &[
                ("non-negative-svg-length", NON_NEGATIVE_SVG_LENGTH),
                ("svg-stroke-dasharray", "none | [ <non-negative-svg-length>+ ]#"),
            ],
        ),
    ),
    (
        "<dasharray>",
        syntax(
            "https://w3c.github.io/svgwg/svg2-draft/painting.html#StrokeDasharrayProperty",
            "<dasharray>",
            &[("dasharray", "[ [ <svg-length> | <percentage> | <number> ]+ ]#")],
        ),
    ),
    (
        "<key-points>",
        syntax(
            "https://w3c.github.io/svgwg/specs/animations/#KeyPointsAttribute",
            "<key-points>",
            &[("key-points", "<number> [; <number>]* [;]?")],
        ),
    ),
    (
        "<key-splines>",
        syntax(
            "https://w3c.github.io/svgwg/specs/animations/#KeySplinesAttribute",
            "<key-splines>",
            &[
                ("key-splines", "<control-point> [; <control-point>]* [;]?"),
                ("control-point", "<number> [,]? <number> [,]? <number> [,]? <number>"),
            ],
        ),
    ),
    (
        "<key-times>",
        syntax(
            "https://w3c.github.io/svgwg/specs/animations/#KeyTimesAttribute",
            "<key-times>",
            &[("key-times", "<number> [; <number>]* [;]?")],
        ),
    ),
    (
        "<system-language>",
        syntax(
            "https://w3c.github.io/svgwg/svg2-draft/struct.html#SystemLanguageAttribute",
            "<system-language>",
            &[("system-language", "<bcp-47>#")],
        ),
    ),
    (
        "<origin>",
        syntax(
            "https://www.w3.org/TR/2001/REC-smil-animation-20010904/#MotionOriginAttribute",
            "<origin>",
            &[("origin", "default")],
        ),
    ),
    (
        "<svg-path>",
        syntax(
            "https://w3c.github.io/svgwg/svg2-draft/paths.html#PathDataBNF",
            "<svg-path>",
            &[("svg-path", "<any-value>")],
        ),
    ),
    (
        "<points>",
        syntax(
            "https://w3c.github.io/svgwg/svg2-draft/shapes.html#DataTypePoints",
            "<points>",
            &[("points", "[ <number>+ ]#")],
        ),
    ),
    (
        "<preserve-aspect-ratio>",
        syntax(
            "https://w3c.github.io/svgwg/svg2-draft/coords.html#PreserveAspectRatioAttribute",
            "<preserve-aspect-ratio>",
            &[
                ("preserve-aspect-ratio", "<align> <meet-or-slice>?"),
                (
                    "align",
                    "none | xMinYMin | xMidYMin | xMaxYMin | xMinYMid | xMidYMid | xMaxYMid| xMinYMax | xMidYMax | xMaxYMax",
                ),
                ("meet-or-slice", "meet | slice"),
            ],
        ),
    ),
    (
        "<view-box>",
        syntax(
            "https://w3c.github.io/svgwg/svg2-draft/coords.html#ViewBoxAttribute",
            "<view-box>",
            &[
                ("view-box", "<min-x> [,]? <min-y> [,]? <width> [,]? <height>"),
                ("min-x", "<number>"),
                ("min-y", "<number>"),
                ("width", "<number>"),
                ("height", "<number>"),
            ],
        ),
    ),
    (
        "<rotate>",
        syntax(
            "https://w3c.github.io/svgwg/specs/animations/#RotateAttribute",
            "<rotate>",
            &[("rotate", "<number> | auto | auto-reverse")],
        ),
    ),
    (
        "<text-coordinate>",
        syntax(
            "https://w3c.github.io/svgwg/svg2-draft/text.html#TSpanAttributes",
            "<text-coordinate>",
            &[("text-coordinate", "[ [ <svg-length> | <percentage> | <number> ]+ ]#")],
        ),
    ),
    (
        "<list-of-lengths>",
        syntax(
            "https://developer.mozilla.org/en-US/docs/Web/SVG/Content_type#list-of-ts",
            "<list-of-lengths>",
            &[("list-of-lengths", "[ <svg-length> [,]? ]* <svg-length>")],
        ),
    ),
    (
        "<list-of-numbers>",
        syntax(
            "https://developer.mozilla.org/en-US/docs/Web/SVG/Content_type#list-of-ts",
            "<list-of-numbers>",
            &[("list-of-numbers", "[ <number> [,]? ]* <number>")],
        ),
    ),
    (
        "<list-of-percentages>",
        syntax(
            "https://developer.mozilla.org/en-US/docs/Web/SVG/Content_type#percentage",
            "<list-of-percentages>",
            &[("list-of-percentages", "[ <percentage> [,]? ]* <percentage>")],
        ),
    ),
    (
        "<number-optional-number>",
        syntax(
            "https://developer.mozilla.org/en-US/docs/Web/SVG/Content_type#number-optional-number",
            "<number-optional-number>",
            &[("number-optional-number", "<number> | <number> , <number>")],
        ),
    ),
];

/// The `cssDefs` entry named `keyword`.
#[must_use]
pub fn css_def(keyword: &str) -> Option<&'static CssDef> {
    CSS_DEFS.iter().find(|(name, _)| *name == keyword).map(|(_, def)| def)
}
