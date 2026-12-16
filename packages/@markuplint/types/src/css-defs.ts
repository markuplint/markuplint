import { cssSyntaxMatch } from './css-syntax.js';
import { matched, unmatched } from './match-result.js';
import type { Defs } from './types.js';

import { checkClockValue, checkListOfValue, checkTimingValueList } from './w3c/check-smil-timing.js';

/**
 * What `<svg-length>` of css-tree is (`<length> | <percentage> | <number>`), limited to 0 or more. The `def` of the
 * types below share it, so that a fix of the range is one edit.
 */
const NON_NEGATIVE_SVG_LENGTH = '<percentage [0,∞]> | <length [0,∞]> | <number [0,∞]>';

/** The section of `repeatCount`, the attribute that `<positive-number>` is for; its `ref` and its match share it. */
const REPEAT_COUNT_REF = 'https://w3c.github.io/svgwg/specs/animations/#RepeatCountAttribute';

export const cssDefs: Defs = {
	'<css-declaration-list>': {
		ref: 'https://drafts.csswg.org/css-style-attr/#syntax',
		syntax: {
			apply: '<css-declaration-list>',
			def: {
				'css-declaration-list': '<declaration-list>',
			},
		},
	},

	// DO NOT USE: Issue #564
	'<class-list>': {
		ref: 'https://www.w3.org/TR/SVG/styling.html#ClassAttribute',
		syntax: {
			apply: '<class-list>',
			def: {
				'class-list': '<ident-token>*',
			},
		},
	},

	'<svg-font-size>': {
		ref: 'https://drafts.csswg.org/css-fonts-5/#descdef-font-face-font-size',
		// Validation not yet implemented; always passes.
		is: () => matched(),
	},

	'<svg-font-size-adjust>': {
		ref: 'https://drafts.csswg.org/css-fonts-5/#propdef-font-size-adjust',
		// Validation not yet implemented; always passes.
		is: () => matched(),
	},

	"<'color-profile'>": {
		ref: 'https://www.w3.org/TR/SVG11/color.html#ColorProfileProperty',
		// Validation not yet implemented; always passes.
		is: () => matched(),
	},

	"<'color-rendering'>": {
		ref: 'https://www.w3.org/TR/SVG11/painting.html#ColorRenderingProperty',
		// Validation not yet implemented; always passes.
		is: () => matched(),
	},

	"<'enable-background'>": {
		ref: 'https://www.w3.org/TR/SVG11/filters.html#EnableBackgroundProperty',
		// Validation not yet implemented; always passes.
		is: () => matched(),
	},

	'<list-of-svg-feature-string>': {
		ref: 'https://www.w3.org/TR/SVG11/feature.html',
		// Validation not yet implemented; always passes.
		is: () => matched(),
	},

	'<animatable-value>': {
		ref: 'https://w3c.github.io/svgwg/specs/animations/#FromAttribute',
		// Validation not yet implemented; always passes.
		is: () => matched(),
	},

	'<begin-value-list>': {
		ref: 'https://w3c.github.io/svgwg/specs/animations/#BeginValueListSyntax',
		is: checkTimingValueList(),
	},

	'<end-value-list>': {
		ref: 'https://w3c.github.io/svgwg/specs/animations/#EndValueListSyntax',
		is: checkTimingValueList(),
	},

	'<list-of-value>': {
		ref: 'https://w3c.github.io/svgwg/specs/animations/#ValuesAttribute',
		is: checkListOfValue(),
	},

	'<clock-value>': {
		ref: 'https://w3c.github.io/svgwg/specs/animations/#ClockValueSyntax',
		is: checkClockValue(),
	},

	/**
	 * A Clock-value greater than 0: the value of `dur` and `max` beside their keywords.
	 *
	 * > Value must be greater than 0.
	 *
	 * The `ref` is the section of `dur`, the first that states the range. SMIL Animation states it for `max`; an error
	 * message of `max` links to the section of `dur` too.
	 *
	 * @see https://w3c.github.io/svgwg/specs/animations/#DurAttribute
	 * @see https://www.w3.org/TR/smil-animation/#MinMax
	 */
	'<positive-clock-value>': {
		ref: 'https://w3c.github.io/svgwg/specs/animations/#DurAttribute',
		is: checkClockValue({ positive: true }),
	},

	'<color-matrix>': {
		ref: 'https://drafts.csswg.org/filter-effects-1/#element-attrdef-fecolormatrix-values',
		syntax: {
			apply: '<color-matrix>',
			def: {
				'color-matrix': '[ <number-zero-one> [,]? ]{19} <number-zero-one>',
			},
		},
	},

	/**
	 * What `<svg-length>` is, limited to 0 or more: the value of a presentation attribute that the specification
	 * gives the range `[0,∞]` (`r`, `rx`, `ry`, `width` and `height` of the geometry properties, `markerWidth`,
	 * `pattern`'s sizes, `textLength`, the radii of a gradient).
	 *
	 * A negative value is out of range, which the specification calls invalid or an error. A negative result of a math
	 * function is not: it is clamped to the range, so `calc(-5px)` is valid, as css-tree reads the range.
	 *
	 * > A negative length or percentage for r is invalid
	 *
	 * The `ref` is the section of `r`, the first that states the range. The others state the same in their own
	 * sections, which the `html-spec` data of each attribute cites; an error message of one of them links to this one.
	 *
	 * @see https://w3c.github.io/svgwg/svg2-draft/geometry.html#R
	 */
	'<non-negative-svg-length>': {
		ref: 'https://w3c.github.io/svgwg/svg2-draft/geometry.html#R',
		syntax: {
			apply: '<non-negative-svg-length>',
			def: {
				'non-negative-svg-length': NON_NEGATIVE_SVG_LENGTH,
			},
		},
	},

	/**
	 * A `<number>` of 0 or more, read as CSS reads a number (`+5` and `1e2` are numbers), which the `float` of the
	 * `number` type is not: it is the microsyntax of HTML.
	 *
	 * > A negative value is out of range, so the attribute is treated as its initial value
	 *
	 * @see https://w3c.github.io/svgwg/svg2-draft/paths.html#PathLengthAttribute
	 */
	'<non-negative-number>': {
		ref: 'https://w3c.github.io/svgwg/svg2-draft/paths.html#PathLengthAttribute',
		syntax: {
			apply: '<non-negative-number>',
			def: {
				'non-negative-number': '<number [0,∞]>',
			},
		},
	},

	/**
	 * A `<number>` greater than 0, read as CSS reads a number: the value of `repeatCount` beside its keyword. The
	 * grammar of css-tree has no open range, so 0 is rejected after the match.
	 *
	 * > This is a (base 10) "floating point" numeric value that specifies the number of iterations. […] Values must be greater than 0.
	 *
	 * @see https://w3c.github.io/svgwg/specs/animations/#RepeatCountAttribute
	 */
	'<positive-number>': {
		ref: REPEAT_COUNT_REF,
		is: value => {
			const result = cssSyntaxMatch(value, {
				ref: REPEAT_COUNT_REF,
				syntax: {
					apply: '<positive-number>',
					def: {
						'positive-number': '<number [0,∞]>',
					},
				},
			});
			if (!result.matched) {
				return result;
			}
			// css-tree has matched one CSS number of 0 or more, maybe with comments. A math function is not worked out:
			// CSS clamps its result to the range rather than calling it invalid, as `<non-negative-svg-length>` says.
			const number = value.replaceAll(/\/\*[\s\S]*?\*\//g, '').trim();
			if (number.includes('(')) {
				return matched();
			}
			// It is 0 when its digits before the exponent are all 0; `Number` would also round a tiny one (`1e-400`) to 0.
			const significand = number.split(/e/i)[0]!;
			return /[1-9]/.test(significand)
				? matched()
				: unmatched(value, 'out-of-range', { expects: [{ type: 'common', value: 'a number greater than 0' }] });
		},
	},

	/**
	 * The `stroke-width` property as css-tree defines it (`<svg-length>`), limited to 0 or more.
	 *
	 * > A negative value is invalid.
	 *
	 * @see https://w3c.github.io/svgwg/svg2-draft/painting.html#StrokeWidth
	 */
	'<svg-stroke-width>': {
		ref: 'https://w3c.github.io/svgwg/svg2-draft/painting.html#StrokeWidth',
		syntax: {
			apply: '<svg-stroke-width>',
			def: {
				'non-negative-svg-length': NON_NEGATIVE_SVG_LENGTH,
				'svg-stroke-width': '<non-negative-svg-length>',
			},
		},
	},

	/**
	 * The `stroke-dasharray` property as css-tree defines it (`none | [ <svg-length>+ ]#`), with no negative value in
	 * the list.
	 *
	 * > If any value in the list is negative, the <dasharray> value is invalid.
	 *
	 * @see https://w3c.github.io/svgwg/svg2-draft/painting.html#StrokeDashing
	 */
	'<svg-stroke-dasharray>': {
		ref: 'https://w3c.github.io/svgwg/svg2-draft/painting.html#StrokeDashing',
		syntax: {
			apply: '<svg-stroke-dasharray>',
			def: {
				'non-negative-svg-length': NON_NEGATIVE_SVG_LENGTH,
				'svg-stroke-dasharray': 'none | [ <non-negative-svg-length>+ ]#',
			},
		},
	},

	/**
	 * The `<dasharray>` that SVG 2 defines, which takes a negative value as the grammar does. It is a type of this
	 * package that a configuration may name (`<svg-stroke-dasharray>` is the one that `stroke-dasharray` uses, with
	 * the range of the property), so it stays.
	 */
	'<dasharray>': {
		ref: 'https://w3c.github.io/svgwg/svg2-draft/painting.html#StrokeDasharrayProperty',
		syntax: {
			apply: '<dasharray>',
			def: {
				dasharray: '[ [ <svg-length> | <percentage> | <number> ]+ ]#',
			},
		},
	},

	'<key-points>': {
		ref: 'https://w3c.github.io/svgwg/specs/animations/#KeyPointsAttribute',
		syntax: {
			apply: '<key-points>',
			def: {
				'key-points': '<number> [; <number>]* [;]?',
			},
		},
	},

	'<key-splines>': {
		ref: 'https://w3c.github.io/svgwg/specs/animations/#KeySplinesAttribute',
		syntax: {
			apply: '<key-splines>',
			def: {
				'key-splines': '<control-point> [; <control-point>]* [;]?',
				'control-point': '<number> [,]? <number> [,]? <number> [,]? <number>',
			},
		},
	},

	'<key-times>': {
		ref: 'https://w3c.github.io/svgwg/specs/animations/#KeyTimesAttribute',
		syntax: {
			apply: '<key-times>',
			def: {
				'key-times': '<number> [; <number>]* [;]?',
			},
		},
	},

	'<system-language>': {
		ref: 'https://w3c.github.io/svgwg/svg2-draft/struct.html#SystemLanguageAttribute',
		syntax: {
			apply: '<system-language>',
			def: {
				'system-language': '<bcp-47>#',
			},
		},
	},

	'<origin>': {
		ref: 'https://www.w3.org/TR/2001/REC-smil-animation-20010904/#MotionOriginAttribute',
		syntax: {
			apply: '<origin>',
			def: {
				origin: 'default',
			},
		},
	},

	'<svg-path>': {
		ref: 'https://w3c.github.io/svgwg/svg2-draft/paths.html#PathDataBNF',
		syntax: {
			apply: '<svg-path>',
			// Validation not yet implemented; accepts any value.
			def: {
				'svg-path': '<any-value>',
			},
		},
	},

	'<points>': {
		ref: 'https://w3c.github.io/svgwg/svg2-draft/shapes.html#DataTypePoints',
		syntax: {
			apply: '<points>',
			def: {
				points: '[ <number>+ ]#',
			},
		},
	},

	'<preserve-aspect-ratio>': {
		ref: 'https://w3c.github.io/svgwg/svg2-draft/coords.html#PreserveAspectRatioAttribute',
		syntax: {
			apply: '<preserve-aspect-ratio>',
			def: {
				'preserve-aspect-ratio': '<align> <meet-or-slice>?',
				align: 'none | xMinYMin | xMidYMin | xMaxYMin | xMinYMid | xMidYMid | xMaxYMid| xMinYMax | xMidYMax | xMaxYMax',
				'meet-or-slice': 'meet | slice',
			},
			// A new spec
			// @see https://drafts.csswg.org/filter-effects-1/#element-attrdef-feimage-preserveaspectratio
			// > preserveAspectRatio = "[defer] <align> [<meetOrSlice>]"
		},
	},

	'<view-box>': {
		ref: 'https://w3c.github.io/svgwg/svg2-draft/coords.html#ViewBoxAttribute',
		syntax: {
			apply: '<view-box>',
			def: {
				'view-box': '<min-x> [,]? <min-y> [,]? <width> [,]? <height>', // As '[<min-x>,? <min-y>,? <width>,? <height>]',
				'min-x': '<number>',
				'min-y': '<number>',
				width: '<number>',
				height: '<number>',
			},
		},
	},

	'<rotate>': {
		ref: 'https://w3c.github.io/svgwg/specs/animations/#RotateAttribute',
		syntax: {
			apply: '<rotate>',
			def: {
				rotate: '<number> | auto | auto-reverse',
			},
		},
	},

	'<text-coordinate>': {
		ref: 'https://w3c.github.io/svgwg/svg2-draft/text.html#TSpanAttributes',
		syntax: {
			apply: '<text-coordinate>',
			def: {
				'text-coordinate': '[ [ <svg-length> | <percentage> | <number> ]+ ]#',
			},
		},
	},

	'<list-of-lengths>': {
		ref: 'https://developer.mozilla.org/en-US/docs/Web/SVG/Content_type#list-of-ts',
		syntax: {
			apply: '<list-of-lengths>',
			def: {
				'list-of-lengths': '[ <svg-length> [,]? ]* <svg-length>',
			},
		},
	},

	'<list-of-numbers>': {
		ref: 'https://developer.mozilla.org/en-US/docs/Web/SVG/Content_type#list-of-ts',
		syntax: {
			apply: '<list-of-numbers>',
			def: {
				'list-of-numbers': '[ <number> [,]? ]* <number>',
			},
		},
	},

	'<list-of-percentages>': {
		ref: 'https://developer.mozilla.org/en-US/docs/Web/SVG/Content_type#percentage',
		syntax: {
			apply: '<list-of-percentages>',
			def: {
				'list-of-percentages': '[ <percentage> [,]? ]* <percentage>',
			},
		},
	},

	'<number-optional-number>': {
		ref: 'https://developer.mozilla.org/en-US/docs/Web/SVG/Content_type#number-optional-number',
		syntax: {
			apply: '<number-optional-number>',
			def: {
				'number-optional-number': '<number> | <number> , <number>',
			},
		},
	},
};
