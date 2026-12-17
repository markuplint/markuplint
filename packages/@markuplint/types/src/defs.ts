import type { CustomSyntaxCheck, Defs } from './types.js';

import { asciiLowerCase, splitOnAsciiWhitespace } from '@markuplint/shared';

import { checkMultiTypes } from './check-multi-types.js';
import { cssSyntaxMatch } from './css-syntax.js';
import { getCandidate } from './get-candidate.js';
import { matched, matches, unmatched } from './match-result.js';
import { splitUnit, isFloat, isUint, isInt } from './primitive/index.js';
import { isBCP47 } from './rfc/is-bcp-47.js';
import { Token, TokenCollection } from './token/index.js';
import { checkConnectionAllowlist } from './w3c/check-connection-allowlist.js';
import { checkContentSecurityPolicy, checkRequiredCSP } from './w3c/check-content-security-policy.js';
import { checkSerializedPermissionsPolicy } from './w3c/check-serialized-permissions-policy.js';
import { checkAutoComplete } from './whatwg/check-autocomplete.js';
import { checkDateTime } from './whatwg/check-datetime/index.js';
import { checkDateString } from './whatwg/check-datetime/date-string.js';
import { checkDateStringWithOptionalTime } from './whatwg/check-datetime/date-string-with-optional-time.js';
import { checkLocalDateAndTimeString } from './whatwg/check-datetime/local-date-and-time-string.js';
import { checkMonthString } from './whatwg/check-datetime/month-string.js';
import { checkTimeString } from './whatwg/check-datetime/time-string.js';
import { checkWeekString } from './whatwg/check-datetime/week-string.js';
import { checkHTTPEquivContentType } from './whatwg/check-http-equiv-content-type.js';
import { checkHTTPEquivRefresh } from './whatwg/check-http-equiv-refresh.js';
import { checkMediaQueryList, findGeneralEnclosed } from './whatwg/check-media-query-list.js';
import { checkMIMEType } from './whatwg/check-mime-type.js';
import { checkURL } from './whatwg/check-url.js';
import { isAbsURL } from './whatwg/is-abs-url.js';
import { isBrowserContextName } from './whatwg/is-browser-context-name.js';
import { isCustomElementName } from './whatwg/is-custom-element-name.js';
import { isItempropName } from './whatwg/is-itemprop-name.js';
import { hasTabOrNewlineAndLessThan, isNavigableTargetName } from './whatwg/is-navigable-target-name.js';
import { checkLinkType } from './whatwg/check-link-type.js';
import { isEmail } from './whatwg/check-email.js';
import { isSimpleColor } from './whatwg/check-simple-color.js';
import { findSourceSizeAuto, unescapeSourceSizeAuto } from './whatwg/source-size-list.js';

// Hoist the URL Living Standard checker once so type entries that wrap it
// (e.g. `BaseURL`, which adds the `<base>`-specific data:/javascript: filter
// on top) do not pay closure-construction cost per attribute value.
//
// URL-family selection guide — when wiring an attribute in spec data, map
// the HTML Living Standard's exact production wording to the type name:
//
// - "valid URL potentially surrounded by spaces" → `URL`
//   (empty is valid; it resolves to the document's own URL)
// - "valid non-empty URL potentially surrounded by spaces" → `NonEmptyURL`
//   (the `src`-attribute production)
// - `<base href>` ("set the frozen base URL") → `BaseURL`
// - "valid absolute URL" as a per-token constraint in a list (e.g.
//   `itemtype`) → `AbsoluteURL`
// - "if specified and not empty, must be a valid absolute URL potentially
//   surrounded by ASCII whitespace" (HTML LS §4.10.5.1.7,
//   `<input type=url value>`) → `AbsoluteURLOrEmpty`
//
// All of these layer their per-attribute constraint on top of the shared
// `checkURLOnce` so URL LS validation-error coverage stays uniform.
const checkURLOnce = checkURL();

/**
 * The checker of a `<source-size-list>` (HTML LS § sizes attributes), shared
 * by `SourceSizeList` and `SourceSizeListWithoutAuto`.
 *
 * @param value - The attribute value
 * @returns The result of the check
 * @see https://html.spec.whatwg.org/multipage/images.html#sizes-attributes
 */
const checkSourceSizeList: CustomSyntaxCheck = value => {
	// css-tree does not decode the escapes of an ident: an escaped `auto` is
	// written literally for the grammar match, at the same offsets.
	const syntaxValue = unescapeSourceSizeAuto(value);
	const result = cssSyntaxMatch(syntaxValue, {
		ref: 'https://html.spec.whatwg.org/multipage/images.html#sizes-attributes',
		syntax: {
			apply: '<source-size-list>',
			def: {
				'source-size-list': 'auto | [ auto , ]? [ <source-size># , ]? <source-size-value>',
				'source-size': '<media-condition> <source-size-value>',
				/**
				 * > Percentages are not allowed in a `<source-size-value>`,
				 * > to avoid confusion about what it would be relative to.
				 * > The 'vw' unit can be used for sizes relative to the viewport width.
				 *
				 * `<length>` doesn't allow percentages.
				 * @see https://html.spec.whatwg.org/multipage/images.html#sizes-attributes
				 * @see https://csstree.github.io/docs/syntax/#Type:length
				 */
				'source-size-value': '<length>',
			},
		},
	});
	if (!result.matched) {
		return syntaxValue === value
			? result
			: { ...result, raw: value.slice(result.offset, result.offset + result.length) };
	}
	// HTML LS imposes a non-negative additional constraint on
	// <source-size-value> ("A <source-size-value> must not be
	// negative") beyond what css-tree's <length> grammar checks. A
	// <source-size-value> always appears either at the start of the
	// list, immediately after the `,` separator, or immediately after
	// the `)` that closes a <media-condition>; a `-` followed by a
	// digit at any of those boundaries is a negative length token.
	//
	// Regex breakdown: boundary (start-of-string | `,` | `)`)
	// → optional whitespace → literal `-` → optional whitespace
	// → digit. Note this only catches negative numbers that *start*
	// a <source-size-value>; positive scientific notation like
	// `1e-5px` is unaffected because the `-` is preceded by `e`.
	const negativeAtSourceSizeBoundary = /(?:^|[,)])\s*-\s*\d/u;
	if (negativeAtSourceSizeBoundary.test(value)) {
		return unmatched(value, 'out-of-range', {
			expects: [{ type: 'format', value: 'non-negative <length>' }],
		});
	}
	// Each top-level `(<any-value>?)` group inside the sizes list is a
	// `<media-condition>` per HTML LS. Media Queries Level 5 §3 forbids
	// `<general-enclosed>` in author stylesheets, but css-tree accepts
	// it grammatically (that's the point of the fallback — future syntax
	// must parse in older UAs). Extract each balanced-parens group and
	// route it through the media-query walker so malformed feature forms
	// like `(min-width:)` (empty value) and `(123)` (non-ident content)
	// surface as syntax errors rather than silently accepted GE matches.
	let depth = 0;
	let groupStart = -1;
	for (let i = 0; i < value.length; i++) {
		const c = value[i];
		if (c === '(') {
			if (depth === 0) {
				// A `(` preceded by an identifier / digit character is a CSS
				// function call (`clamp(...)`, `min(...)`, `calc(...)`, `env(...)`)
				// inside a `<source-size-value>`, not a `<media-condition>`.
				// Skip: its contents are function arguments, not a media query.
				const prev = i > 0 ? (value[i - 1] ?? '') : '';
				const isFunctionCall = /[\w-]/u.test(prev);
				groupStart = isFunctionCall ? -1 : i;
			}
			depth++;
		} else if (c === ')') {
			depth--;
			if (depth === 0 && groupStart >= 0) {
				const groupText = value.slice(groupStart, i + 1);
				const hit = findGeneralEnclosed(groupText);
				if (hit) {
					return new Token(hit.raw, groupStart + hit.offset, value).unmatched({
						reason: 'syntax-error',
						expects: [{ type: 'format', value: 'media condition' }],
						partName: `unknown or malformed media condition ${JSON.stringify(hit.raw)} (Media Queries Level 5 §3 forbids <general-enclosed> in author stylesheets)`,
					});
				}
				groupStart = -1;
			}
		}
	}
	return matched();
};

export const defs: Defs = {
	Any: {
		ref: '',
		is: () => matched(),
	},

	NoEmptyAny: {
		ref: '',
		is: value => (value.length > 0 ? matched() : unmatched(value, 'empty-token')),
	},

	OneLineAny: {
		ref: '',
		is: value => {
			const tokens = new TokenCollection(value);
			/**
			 * @see https://infra.spec.whatwg.org/#ascii-tab-or-newline
			 */
			const newline = ['\u000A', '\u000D'];
			const newlineToken = tokens.search(newline);
			if (newlineToken) {
				return newlineToken.unmatched({
					reason: 'unexpected-newline',
				});
			}
			return matched();
		},
	},

	Zero: {
		ref: '',
		expects: [
			{
				type: 'common',
				value: 'zero',
			},
		],
		is: value => (value === '0' ? matched() : unmatched(value, 'syntax-error')),
	},

	Number: {
		ref: '',
		expects: [
			{
				type: 'common',
				value: 'number',
			},
		],
		is: value => (isFloat(value) ? matched() : unmatched(value, 'unexpected-token')),
	},

	Int: {
		ref: '',
		expects: [
			{
				type: 'common',
				value: 'integer',
			},
		],
		is: value => (isInt(value) ? matched() : unmatched(value, 'unexpected-token')),
	},

	Uint: {
		ref: '',
		expects: [
			{
				type: 'common',
				value: 'non-negative integer',
			},
		],
		is: value => (isUint(value) ? matched() : unmatched(value, 'unexpected-token')),
	},

	JSON: {
		ref: '',
		expects: [
			{
				type: 'format',
				value: 'JSON',
			},
		],
		is: value => {
			try {
				JSON.parse(value);
			} catch {
				return unmatched(value, 'syntax-error');
			}
			return matched();
		},
	},

	XMLName: {
		ref: 'https://www.w3.org/TR/xml/#NT-Name',
		expects: [
			{
				type: 'format',
				value: 'XML name',
			},
		],
		is: value => {
			/**
			 * NameStartChar ::= ":" | [A-Z] | "_" | [a-z] | [#xC0-#xD6] | [#xD8-#xF6] | [#xF8-#x2FF] | [#x370-#x37D] | [#x37F-#x1FFF] | [#x200C-#x200D] | [#x2070-#x218F] | [#x2C00-#x2FEF] | [#x3001-#xD7FF] | [#xF900-#xFDCF] | [#xFDF0-#xFFFD] | [#x10000-#xEFFFF]
			 * NameChar ::= NameStartChar | "-" | "." | [0-9] | #xB7 | [#x0300-#x036F] | [#x203F-#x2040]
			 * Name ::= NameStartChar (NameChar)*
			 */
			const name =
				// eslint-disable-next-line no-misleading-character-class
				/[:A-Z_a-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u02FF\u0370-\u037D\u037F-\u1FFF\u200C\u200D\u2070-\u218F\u2C00-\u2FEF\u3001-\uD7FF\uF900-\uFDCF\uFDF0-\uFFFD\u{10000}-\u{EFFFF}][\d.\u00B7\u0300-\u036F\u203F\u2040-]*/u;
			return name.test(value) ? matched() : unmatched(value, 'unexpected-token');
		},
	},

	DOMID: {
		ref: 'https://html.spec.whatwg.org/multipage/dom.html#global-attributes:concept-id',
		expects: [
			{
				type: 'format',
				value: 'ID',
			},
		],
		is: value => {
			const tokens = new TokenCollection(value);
			const ws = tokens.search(Token.WhiteSpace);
			if (ws) {
				return ws.unmatched({
					reason: 'unexpected-space',
				});
			}
			if (tokens.length === 0) {
				return unmatched(value, 'empty-token');
			}
			return matched();
		},
	},

	FunctionBody: {
		ref: '',
		expects: [
			{
				type: 'syntax',
				value: 'JavaScript',
			},
		],
		// **NO IMPLEMENT PLAN NOW**
		is: () => matched(),
	},

	/**
	 * Accepts exactly when the HTML Standard has a compiled pattern regular
	 * expression for the value; a browser that has none ignores the attribute.
	 *
	 * The Standard asserts (`!`) that the wrapped compile cannot fail once the
	 * value compiles alone, so only the first `new RegExp` can throw here.
	 * The second stays as the Standard's own step.
	 *
	 * The `catch` is deliberately without an `isFatalError` guard, which
	 * would treat the `SyntaxError` as fatal: it wraps the `new RegExp` calls
	 * on the author's value alone, so that `SyntaxError` is the author's input
	 * being invalid, not a broken invariant of markuplint. Any other error is
	 * re-thrown (see the exceptions in the module JSDoc of
	 * `@markuplint/shared`'s `errors/index.ts`).
	 *
	 * @see https://html.spec.whatwg.org/multipage/input.html#compiled-pattern-regular-expression
	 *
	 * > Let regexpCompletion be RegExpCreate(pattern, "v").
	 *
	 * > If regexpCompletion is an abrupt completion, then return nothing. The element has no compiled pattern regular expression.
	 *
	 * > Let anchoredPattern be the string "^(?:", followed by pattern, followed by ")$".
	 *
	 * > Return ! RegExpCreate(anchoredPattern, "v").
	 */
	Pattern: {
		ref: 'https://html.spec.whatwg.org/multipage/input.html#compiled-pattern-regular-expression',
		expects: [
			{
				type: 'common',
				value: 'regular expression',
			},
		],
		is: value => {
			try {
				new RegExp(value, 'v');
				new RegExp(`^(?:${value})$`, 'v');
			} catch (error) {
				if (error instanceof SyntaxError) {
					return unmatched(value);
				}
				throw error;
			}
			return matched();
		},
	},

	DateTime: {
		ref: 'https://html.spec.whatwg.org/multipage/text-level-semantics.html#datetime-value',
		expects: [
			{
				type: 'format',
				value: 'date time',
			},
		],
		is: checkDateTime(),
	},

	SimpleColor: {
		ref: 'https://html.spec.whatwg.org/multipage/input.html#color-state-(type=color)',
		expects: [
			{
				type: 'format',
				value: 'CSS color',
			},
		],
		is: matches(isSimpleColor()),
	},

	Email: {
		ref: 'https://html.spec.whatwg.org/multipage/input.html#valid-e-mail-address',
		expects: [
			{
				type: 'format',
				value: 'email address',
			},
		],
		is: matches(isEmail()),
	},

	DateString: {
		ref: 'https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#dates',
		expects: [
			{
				type: 'format',
				value: 'date string',
			},
		],
		is: checkDateString(),
	},

	DateStringWithOptionalTime: {
		ref: 'https://html.spec.whatwg.org/multipage/edits.html#attr-mod-datetime',
		expects: [
			{
				type: 'format',
				value: 'date string with optional time',
			},
		],
		is: checkDateStringWithOptionalTime(),
	},

	TimeString: {
		ref: 'https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#times',
		expects: [
			{
				type: 'format',
				value: 'time string',
			},
		],
		is: checkTimeString(),
	},

	MonthString: {
		ref: 'https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#months',
		expects: [
			{
				type: 'format',
				value: 'month string',
			},
		],
		is: checkMonthString(),
	},

	WeekString: {
		ref: 'https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#weeks',
		expects: [
			{
				type: 'format',
				value: 'week string',
			},
		],
		is: checkWeekString(),
	},

	LocalDateTimeString: {
		ref: 'https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#local-dates-and-times',
		expects: [
			{
				type: 'format',
				value: 'local date and time string',
			},
		],
		is: checkLocalDateAndTimeString(),
	},

	/**
	 * It doesn't check the meaningless number less than -1
	 * that is the same as -1.
	 * It is another rule.
	 */
	TabIndex: {
		expects: [
			{
				type: 'common',
				value: '-1',
			},
			{
				type: 'common',
				value: '0',
			},
			{
				type: 'common',
				value: 'non-negative integer',
			},
		],
		ref: 'https://html.spec.whatwg.org/multipage/interaction.html#attr-tabindex',
		is: matches(value => isInt(value)),
	},

	BCP47: {
		expects: [
			{
				type: 'format',
				value: 'BCP47',
			},
		],
		ref: 'https://www.rfc-editor.org/info/bcp47',
		// Empty string is valid per HTML LS: it sets the language to unknown
		// https://html.spec.whatwg.org/multipage/dom.html#the-lang-and-xml:lang-attributes
		is: value => (value === '' ? matched() : matches(isBCP47(), { reason: 'unexpected-token' })(value)),
	},

	/**
	 * Previously this was always-matched ("NO IMPLEMENT NEVER") because
	 * relative URLs accept almost any character string. After investigating
	 * nu-html-checker's galimatias parser, we found that resolving relative
	 * URLs against a dummy base and applying strict pre-checks effectively
	 * catches common URL errors (illegal whitespace, malformed encoding,
	 * control characters, structurally broken URLs).
	 *
	 * @see https://github.com/markuplint/markuplint/issues/3595
	 */
	URL: {
		ref: 'https://html.spec.whatwg.org/multipage/urls-and-fetching.html#valid-url-potentially-surrounded-by-spaces',
		is: checkURLOnce,
	},

	/**
	 * Validates a valid non-empty URL potentially surrounded by spaces. HTML
	 * LS uses this stricter production for `src` attributes on
	 * `<audio>`/`<embed>`/`<iframe>`/`<img>`/`<input type=image>`/`<script>`/
	 * `<source>`/`<track>`/`<video>` — the URL token MUST contain at least one
	 * non-whitespace character.
	 *
	 * @see https://html.spec.whatwg.org/multipage/urls-and-fetching.html#valid-non-empty-url
	 * @see https://html.spec.whatwg.org/multipage/urls-and-fetching.html#valid-non-empty-url-potentially-surrounded-by-spaces
	 */
	NonEmptyURL: {
		ref: 'https://html.spec.whatwg.org/multipage/urls-and-fetching.html#valid-non-empty-url-potentially-surrounded-by-spaces',
		is(value) {
			// What is left once the spaces around the URL are stripped is empty: nothing is unexpected, the URL is missing
			if (value.replaceAll(/^[\t\n\f\r ]+|[\t\n\f\r ]+$/g, '') === '') {
				return unmatched(value, 'empty-token');
			}
			return checkURLOnce(value);
		},
	},

	/**
	 * Fail if it inclides "data" or "javascript" scheme.
	 *
	 * > If any of the following are true:
	 * >   urlRecord is failure;
	 * >     urlRecord's scheme is "data" or "javascript"; or
	 * >     running Is base allowed for Document? on urlRecord and document returns "Blocked",
	 * >     then set element's frozen base URL to document's fallback base URL and return.
	 */
	BaseURL: {
		ref: 'https://html.spec.whatwg.org/multipage/semantics.html#set-the-frozen-base-url',
		is(value) {
			// `<base href>` is forbidden from declaring `data:` / `javascript:`
			// schemes (HTML LS — "set the frozen base URL"). Surface that
			// constraint first because it is `<base>`-specific, then delegate
			// to the shared URL Living Standard validator so all URL LS
			// validation errors (invalid-credentials, scheme-missing-solidus,
			// invalid-reverse-solidus, etc.) are reported uniformly with
			// `URL` / `HTTPSchemaURL` / etc.
			// The URL parser strips the leading and trailing C0 controls and spaces, and a scheme is ASCII
			// case-insensitive
			// It also removes every ASCII tab and newline in the input
			const normalised = asciiLowerCase(
				// eslint-disable-next-line no-control-regex
				value.replaceAll(/^[\u0000-\u0020]+|[\u0000-\u0020]+$/g, '').replaceAll(/[\t\n\r]/g, ''),
			);
			if (normalised.startsWith('data:') || normalised.startsWith('javascript:')) {
				return unmatched(value, 'unexpected-token');
			}
			return checkURLOnce(value);
		},
	},

	AbsoluteURL: {
		ref: 'https://url.spec.whatwg.org/#syntax-url-absolute',
		is(value) {
			// `AbsoluteURL` is used by per-token list types (e.g. `itemtype`),
			// where each token must be a valid absolute URL. Reject
			// non-absolute / unparsable values first, then run the full URL
			// Living Standard validator so callers get the same
			// auto-correction error coverage as `URL` (invalid-credentials,
			// invalid-reverse-solidus, multiple `#`, etc.).
			if (!isAbsURL()(value)) {
				return unmatched(value, 'unexpected-token');
			}
			return checkURLOnce(value);
		},
	},

	/**
	 * Validates `<input type="url" value="...">` per HTML LS §4.10.5.1.4:
	 *
	 * > The value attribute, if specified and not empty, must have a value that is a valid URL potentially surrounded by spaces that is also an absolute URL.
	 *
	 * Accepts empty values (no default URL) and absolute URLs that pass URL
	 * Living Standard validation; rejects relative URLs and URL LS validation
	 * errors.
	 *
	 * @see https://html.spec.whatwg.org/multipage/input.html#url-state-(type=url)
	 */
	AbsoluteURLOrEmpty: {
		ref: 'https://html.spec.whatwg.org/multipage/input.html#url-state-(type=url)',
		is(value) {
			if (value.replaceAll(/^[\t\n\f\r ]+|[\t\n\f\r ]+$/g, '') === '') {
				return matched();
			}
			if (!isAbsURL()(value)) {
				return unmatched(value, 'unexpected-token');
			}
			return checkURLOnce(value);
		},
	},

	/**
	 * Note: The SRI spec also allows `?options` suffix (e.g., `sha256-abc?ct=...`)
	 * but this is not widely used and not tested by nu-validator.
	 *
	 * @see https://w3c.github.io/webappsec-subresource-integrity/#integrity-metadata-description
	 */
	SRIHash: {
		ref: 'https://w3c.github.io/webappsec-subresource-integrity/#integrity-metadata-description',
		expects: [
			{
				type: 'format',
				value: 'SRI hash',
			},
		],
		is(value) {
			const tokens = splitOnAsciiWhitespace(value);
			if (tokens.length === 0) {
				return unmatched(value, 'empty-token');
			}
			for (const token of tokens) {
				if (!/^sha(?:256|384|512)-[\w+/]+=*$/.test(token)) {
					return unmatched(value, 'unexpected-token');
				}
			}
			return matched();
		},
	},

	HashName: {
		ref: 'https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#valid-hash-name-reference',
		expects: [
			{
				type: 'format',
				value: 'hash name',
			},
		],
		// HTML LS: "A string is a valid hash-name reference [...] if the string
		// consists of a U+0023 NUMBER SIGN (#) followed by a string which
		// exactly matches the value of the name attribute [...]". The spec
		// requires the name part to be non-empty: `#` alone is not a valid
		// hash-name reference.
		is: value => {
			if (value.length < 2) return unmatched(value, 'unexpected-token');
			if (value[0] !== '#') return unmatched(value, 'unexpected-token');
			return matched();
		},
	},

	OneCodePointChar: {
		ref: 'https://html.spec.whatwg.org/multipage/interaction.html#the-accesskey-attribute',
		expects: [
			{
				type: 'common',
				value: 'one code point character',
			},
		],
		is: value => (value.length === 1 ? matched() : unmatched(value, 'unexpected-token')),
	},

	CustomElementName: {
		ref: 'https://html.spec.whatwg.org/multipage/custom-elements.html#valid-custom-element-name',
		expects: [
			{
				type: 'format',
				value: 'custom element name',
			},
		],
		is: matches(isCustomElementName()),
	},

	NavigableTargetName: {
		ref: 'https://html.spec.whatwg.org/multipage/document-sequences.html#valid-navigable-target-name',
		expects: [
			{
				type: 'common',
				value: 'navigable target name',
			},
		],
		// <iframe name="[HERE]">
		is: matches(isNavigableTargetName()),
	},

	/**
	 * @deprecated Use {@link types.NavigableTargetName} instead.
	 */
	BrowsingContextName: {
		ref: 'https://html.spec.whatwg.org/multipage/document-sequences.html#navigable-target-names',
		expects: [
			{
				type: 'common',
				value: 'browsing context name',
			},
		],
		is: matches(isBrowserContextName()),
	},

	NavigableTargetNameOrKeyword: {
		ref: 'https://html.spec.whatwg.org/multipage/document-sequences.html#valid-navigable-target-name-or-keyword',
		expects: [
			{ type: 'const', value: '_blank' },
			{ type: 'const', value: '_self' },
			{ type: 'const', value: '_parent' },
			{ type: 'const', value: '_top' },
			{
				type: 'common',
				value: 'navigable target name',
			},
		],
		// <a target="[HERE]">
		is(value) {
			// The keywords are ASCII case-insensitive, a name is not: only the keyword is compared in lower case,
			// and the value that the message shows is the one that was written.
			const keywords = ['_blank', '_self', '_parent', '_top'];
			if (keywords.includes(asciiLowerCase(value))) {
				return matched();
			}
			if (value[0] === '_') {
				const candidate = getCandidate(asciiLowerCase(value), keywords);
				return unmatched(value, 'unexpected-token', { candidate });
			}
			const res = matches(isNavigableTargetName())(value);
			if (!res.matched) {
				// @see https://html.spec.whatwg.org/multipage/semantics.html#the-base-element
				// > If target is not null, and contains an ASCII tab or newline and a U+003C (<), then set target to "_blank".
				// An empty name is invalid too, but the `base` element's fallback does not apply to it.
				return unmatched(
					value,
					'unexpected-token',
					hasTabOrNewlineAndLessThan(value) ? { fallbackTo: '_blank' } : {},
				);
			}
			return res;
		},
	},

	/**
	 * @deprecated Use {@link types.NavigableTargetNameOrKeyword} instead.
	 */
	BrowsingContextNameOrKeyword: {
		ref: 'https://html.spec.whatwg.org/multipage/document-sequences.html#valid-browsing-context-name-or-keyword',
		expects: [
			{ type: 'const', value: '_blank' },
			{ type: 'const', value: '_self' },
			{ type: 'const', value: '_parent' },
			{ type: 'const', value: '_top' },
			{
				type: 'common',
				value: 'browsing context name',
			},
		],
		is(value) {
			const keywords = ['_blank', '_self', '_parent', '_top'];
			if (keywords.includes(asciiLowerCase(value))) {
				return matched();
			}
			if (value[0] === '_') {
				const candidate = getCandidate(asciiLowerCase(value), keywords);
				return unmatched(value, 'unexpected-token', { candidate });
			}
			return matches(isBrowserContextName())(value);
		},
	},

	HTTPSchemaURL: {
		ref: 'https://html.spec.whatwg.org/multipage/links.html#ping',
		expects: [
			{
				type: 'format',
				value: 'URL who schema is an HTTP(S) schema',
			},
		],
		is(value) {
			if (isAbsURL()(value)) {
				return unmatched(value, 'unexpected-token');
			}
			if (/^https?/i.test(value)) {
				return matched();
			}
			return unmatched(value, 'unexpected-token', {
				expects: [
					{
						type: 'format',
						value: 'HTTP(S) schema',
					},
				],
			});
		},
	},

	MIMEType: {
		ref: 'https://mimesniff.spec.whatwg.org/#valid-mime-type',
		expects: [
			{
				type: 'format',
				value: 'MIME Type',
			},
		],
		is: checkMIMEType(),
	},

	MediaQueryList: {
		ref: 'https://www.w3.org/TR/mediaqueries-5/',
		expects: [
			{
				type: 'format',
				value: 'media query list',
			},
		],
		is: checkMediaQueryList(),
	},

	// `HTTPEquivRefresh` / `HTTPEquivContentType` / `ContentSecurityPolicy` are
	// selected at runtime by a `ConditionalAttributeType[]` entry on
	// `meta.content` in `@markuplint/html-spec`, keyed by the `http-equiv`
	// value (`refresh` / `content-type` / `content-security-policy`). Other
	// `http-equiv` values fall through to `Any` via the resolver in
	// `@markuplint/rules`.
	HTTPEquivRefresh: {
		ref: 'https://html.spec.whatwg.org/multipage/semantics.html#attr-meta-http-equiv-refresh',
		expects: [
			{
				type: 'format',
				value: 'refresh directive (a non-negative integer, optionally followed by a URL)',
			},
		],
		is: checkHTTPEquivRefresh(),
	},

	HTTPEquivContentType: {
		ref: 'https://html.spec.whatwg.org/multipage/semantics.html#attr-meta-http-equiv-content-type',
		expects: [
			{
				type: 'format',
				value: 'content-type directive (text/html; charset=<encoding>)',
			},
		],
		is: checkHTTPEquivContentType(),
	},

	ContentSecurityPolicy: {
		ref: 'https://www.w3.org/TR/CSP3/#framework-policy',
		expects: [
			{
				type: 'format',
				value: 'Content Security Policy (a semicolon-separated list of directives)',
			},
		],
		is: checkContentSecurityPolicy(),
	},

	// `ref` is the definition of a valid value, which a message links to; the
	// checker cites the section heading (`#csp-attribute`) so that the spec
	// watch reads the whole list of conditions, not only that paragraph.
	RequiredCSP: {
		ref: 'https://w3c.github.io/webappsec-cspee/#iframe-csp-valid-attribute-value',
		expects: [
			{
				type: 'format',
				value: 'serialized Content Security Policy',
			},
		],
		is: checkRequiredCSP(),
	},
	// `ref` is the definition of a valid value, which a message links to; the
	// checker cites the section headings, which the spec watch reads whole.
	ConnectionAllowlist: {
		ref: 'https://w3c.github.io/connection-allowlists/#connection-allowlist-valid-connectionallowlist-attribute-value',
		expects: [
			{
				type: 'format',
				value: 'structured header list of inner lists',
			},
		],
		is: checkConnectionAllowlist(),
	},

	ItemProp: {
		ref: 'https://html.spec.whatwg.org/multipage/microdata.html#names:-the-itemprop-attribute',
		expects: [
			{
				type: 'common',
				value: 'absolute URL',
			},
			{
				type: 'format',
				value: 'property name',
			},
		],
		is(value) {
			const _matched = matched();
			const _unmatched = unmatched(value, 'unexpected-token');
			return checkMultiTypes(value, [
				value => (isAbsURL()(value) ? _matched : _unmatched),
				value => (isItempropName()(value) ? _matched : _unmatched),
			]);
		},
	},

	Srcset: {
		ref: 'https://html.spec.whatwg.org/multipage/images.html#srcset-attributes',
		is(value) {
			const images = value.split(',');
			let hasWidth = false;
			let hasDensity = false;
			// Spec: "Let candidates be an initially empty source set. ... If candidates already has an
			// entry whose descriptor's width is equal to width [or pixel density], then a parse error
			// must be reported." Track normalised numeric values so 1x / 1.0x / omitted-descriptor
			// (implicit 1x) all collide.
			const usedWidths = new Set<number>();
			const usedDensities = new Set<number>();

			for (const image of images) {
				// image candidate string
				const [url, , descriptor, ...tail] = new TokenCollection(image.trim(), {
					disallowToSurroundBySpaces: true,
					separator: 'space',
				});

				if (!url) {
					return unmatched(value, 'unexpected-token', {
						expects: [
							{
								type: 'format',
								value: 'valid non-empty URL',
							},
						],
					});
				}

				// HTML LS srcset: each image candidate's URL must be a valid
				// non-empty URL. css-tree's <url> token allows things like bare
				// `http:` (URL LS `special-scheme-missing-following-solidus`),
				// so we parse it explicitly via WHATWG URL with a dummy base.
				try {
					new URL(url.value, 'https://example.com/');
				} catch (error: unknown) {
					if (error instanceof TypeError) {
						return url.unmatched({
							reason: 'unexpected-token',
							expects: [{ type: 'format', value: 'valid non-empty URL' }],
						});
					}
					throw error;
				}

				if (descriptor) {
					const { num, unit } = splitUnit(descriptor.value);
					switch (unit) {
						case 'w': {
							// Width descriptor must be a positive integer (> 0)
							if (!isUint(num) || Number(num) <= 0) {
								return unmatched(value, 'unexpected-token', {
									expects: [
										{
											type: 'format',
											value: 'width descriptor',
										},
									],
								});
							}
							const w = Number(num);
							if (usedWidths.has(w)) {
								return unmatched(value, 'duplicated', {
									expects: [{ type: 'format', value: 'unique width descriptor' }],
								});
							}
							usedWidths.add(w);
							hasWidth = true;
							break;
						}
						case 'x': {
							// Pixel density descriptor must be a positive number (> 0)
							if (!isFloat(num) || Number(num) <= 0) {
								return unmatched(value, 'unexpected-token', {
									expects: [
										{
											type: 'format',
											value: 'pixel density descriptor',
										},
									],
								});
							}
							const d = Number(num);
							if (usedDensities.has(d)) {
								return unmatched(value, 'duplicated', {
									expects: [{ type: 'format', value: 'unique pixel density descriptor' }],
								});
							}
							usedDensities.add(d);
							hasDensity = true;
							break;
						}
						default: {
							return unmatched(value, 'unexpected-token', {
								expects: [
									{
										type: 'format',
										value: 'width descriptor',
									},
									{
										type: 'format',
										value: 'pixel density descriptor',
									},
								],
							});
						}
					}
				} else {
					// Spec: "If image candidate's descriptor is the empty string, [...] add an
					// image source with a pixel density of 1.0."
					if (usedDensities.has(1)) {
						return unmatched(value, 'duplicated', {
							expects: [{ type: 'format', value: 'unique pixel density descriptor' }],
						});
					}
					usedDensities.add(1);
					hasDensity = true;
				}

				if (tail[0]) {
					return unmatched(value, 'unexpected-token', {
						expects: [
							{
								type: 'syntax',
								value: 'image candidate string',
							},
						],
					});
				}
			}

			if (hasWidth && hasDensity) {
				return unmatched(value, 'unexpected-token', {
					expects: [
						{
							type: 'format',
							value: 'consistent descriptors (all width or all density, not mixed)',
						},
					],
				});
			}

			return matched();
		},
	},

	SourceSizeList: {
		ref: 'https://html.spec.whatwg.org/multipage/images.html#sizes-attributes',
		expects: [
			{
				type: 'syntax',
				value: '<source-size-list>',
			},
		],
		/**
		 * The grammar puts `auto` only at the start of the list, so the
		 * position of `auto` is checked here. Whitespace and comments around
		 * it are allowed by the grammar, which is what a `source` element's
		 * `sizes` takes. The `img` element's own `sizes` has a stricter,
		 * element-specific requirement that a value-only type cannot express:
		 *
		 * > So whenever auto is specified, whether on the img element or on a
		 * > previous sibling source element, the img element's sizes attribute
		 * > value has to be exactly "auto" or start with "auto," (ASCII
		 * > case-insensitive), with no comments or whitespace before or
		 * > directly after auto.
		 *
		 * The `sizes-auto-requires-lazy-loading` rule of `@markuplint/rules`
		 * checks it, together with the other conditions under which `auto`
		 * may be specified.
		 *
		 * @see https://html.spec.whatwg.org/multipage/images.html#sizes-attributes
		 */
		is(value) {
			return checkSourceSizeList(value);
		},
	},

	SourceSizeListWithoutAuto: {
		ref: 'https://html.spec.whatwg.org/multipage/images.html#sizes-attributes',
		expects: [
			{
				type: 'syntax',
				value: '<source-size-list>',
			},
		],
		/**
		 * A sizes attribute of an element other than `source` and `img`
		 * (`link[imagesizes]`), where `auto` is not allowed:
		 *
		 * > The auto keyword may be specified in the sizes attribute of source
		 * > elements and sizes attribute of img elements, if the following
		 * > conditions are met. Otherwise, auto must not be specified.
		 *
		 * `auto` is read as the grammar reads it (`findSourceSizeAuto`); `auto`
		 * after the first entry is a syntax error of the list itself.
		 *
		 * @see https://html.spec.whatwg.org/multipage/images.html#sizes-attributes
		 */
		is(value) {
			const auto = findSourceSizeAuto(value);
			if (auto) {
				return new Token(value.slice(auto.start, auto.end), auto.start, value).unmatched({
					reason: 'unexpected-token',
					expects: [{ type: 'format', value: 'source size list without "auto"' }],
				});
			}
			return checkSourceSizeList(value);
		},
	},

	IconSize: {
		ref: 'https://html.spec.whatwg.org/multipage/semantics.html#attr-link-sizes',
		expects: [
			{
				type: 'const',
				value: 'any',
			},
			{
				type: 'syntax',
				value: '[WIDTH]x[HEIGHT]',
			},
		],
		is(value) {
			value = value.toLowerCase();
			if (value === 'any') {
				return matched();
			}
			const tokens = new TokenCollection(value, { specificSeparator: 'x' });
			const [width, sep, height, ...tail] = tokens;
			if (!width) {
				return unmatched(value, 'unexpected-token');
			}
			if (!sep) {
				return width.unmatched({ reason: 'unexpected-token' });
			}
			if (!height) {
				return sep.unmatched({ reason: 'unexpected-token' });
			}
			if (tail[0]) {
				return tail[0].unmatched({ reason: 'extra-token' });
			}
			if (!isUint(width.value)) {
				return width.unmatched({ reason: 'unexpected-token' });
			}
			if (width.value === '0') {
				return width.unmatched({ reason: 'out-of-range' });
			}
			if (sep.value !== 'x') {
				return sep.unmatched({ reason: 'out-of-range' });
			}
			if (!isUint(height.value)) {
				return height.unmatched({ reason: 'unexpected-token' });
			}
			if (height.value === '0') {
				return height.unmatched({ reason: 'out-of-range' });
			}
			return matched();
		},
	},

	AutoComplete: {
		ref: 'https://html.spec.whatwg.org/multipage/form-control-infrastructure.html#attr-fe-autocomplete',
		is: checkAutoComplete(),
	},

	/**
	 * `autocomplete` variant for elements where the `webauthn` token is not
	 * valid. Applied to `button`, `fieldset`, `object`, `output`, and `select`.
	 *
	 * > webauthn is only valid for input and textarea elements.
	 *
	 * @see https://html.spec.whatwg.org/multipage/form-control-infrastructure.html#attr-fe-autocomplete-webauthn
	 */
	AutoCompleteNoWebauthn: {
		ref: 'https://html.spec.whatwg.org/multipage/form-control-infrastructure.html#attr-fe-autocomplete-webauthn',
		is: checkAutoComplete({ noWebauthn: true }),
	},

	/**
	 * `autocomplete` variant for the autofill anchor mantle: on `<input
	 * type=hidden>`, the `on` / `off` keywords are not allowed and the
	 * value must consist of just autofill detail tokens.
	 *
	 * @see https://html.spec.whatwg.org/multipage/form-control-infrastructure.html#autofill-anchor-mantle
	 */
	AutoCompleteAnchorMantle: {
		ref: 'https://html.spec.whatwg.org/multipage/form-control-infrastructure.html#autofill-anchor-mantle',
		is: checkAutoComplete({ anchorMantle: true }),
	},

	Accept: {
		ref: 'https://html.spec.whatwg.org/multipage/input.html#attr-input-accept',
		expects: [
			{
				type: 'const',
				value: 'audio/*',
			},
			{
				type: 'const',
				value: 'video/*',
			},
			{
				type: 'const',
				value: 'image/*',
			},
			{
				type: 'format',
				value: 'MIME Type',
			},
			{
				type: 'format',
				value: 'Extension',
			},
		],
		// input[type=file] accept: { type: { token: "Accept", "separator": "comma" } }
		is(value) {
			const extMap = ['audio/*', 'video/*', 'image/*'];
			if (extMap.includes(value)) return matched();
			// A valid MIME type string with no parameters
			const mimeMatched = checkMIMEType({ withoutParameters: true })(value);
			if (mimeMatched.matched) return matched();
			// A string whose first character is a U+002E FULL STOP character (.)
			return value[0] === '.' && value[1] ? matched() : mimeMatched;
		},
	},

	SerializedPermissionsPolicy: {
		ref: 'https://w3c.github.io/webappsec-permissions-policy/#serialized-permissions-policy',
		is: checkSerializedPermissionsPolicy(),
	},

	ValidCustomCommand: {
		ref: 'https://html.spec.whatwg.org/multipage/form-elements.html#attr-button-command-custom',
		is(value) {
			const isValid = /^--.+/.test(value);
			return isValid
				? matched()
				: unmatched(value, 'typo', {
						candidate: `--${value}`,
						expects: [
							{
								type: 'format',
								value: 'custom command',
							},
						],
					});
		},
	},

	LinkTypeForLinkElement: {
		ref: 'https://html.spec.whatwg.org/multipage/links.html#linkTypes',
		expects: [
			{
				type: 'common',
				value: 'Link types allowed in the `link` element when used in the `body` element',
			},
		],
		is: checkLinkType({ el: 'link' }),
	},

	LinkTypeForLinkElementInBody: {
		ref: 'https://html.spec.whatwg.org/multipage/links.html#body-ok',
		expects: [
			{
				type: 'common',
				value: 'Link types allowed in the `link` element when used in the `body` element',
			},
		],
		is: checkLinkType({ el: 'body link' }),
	},

	LinkTypeForAnchorAndAreaElement: {
		ref: 'https://html.spec.whatwg.org/multipage/links.html#linkTypes',
		expects: [
			{
				type: 'common',
				value: 'Link types allowed in `a` and `area` elements',
			},
		],
		is: checkLinkType({ el: 'a, area' }),
	},

	LinkTypeForFormElement: {
		ref: 'https://html.spec.whatwg.org/multipage/links.html#linkTypes',
		expects: [
			{
				type: 'common',
				value: 'Link types allowed in the `form` element',
			},
		],
		is: checkLinkType({ el: 'form' }),
	},
};
