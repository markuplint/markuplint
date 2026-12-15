import type { CustomSyntaxChecker } from '../types.js';

import { log } from '../debug.js';
import { matched } from '../match-result.js';
import { parseStructuredFieldList } from '../rfc/structured-field.js';
import { Token } from '../token/index.js';

/**
 * > value’s length is less than or equal to 4096.
 *
 * A length in the Infra sense: UTF-16 code units, as `String#length` counts.
 *
 * @see https://w3c.github.io/connection-allowlists/#embedded-enforcement-checking
 */
const CONNECTION_ALLOWLIST_MAX_LENGTH = 4096;

const EXPECTS_INNER_LIST = [{ type: 'common', value: 'an inner list' }] as const;
const EXPECTS_ALLOWLIST_ENTRY = [{ type: 'common', value: 'a URL pattern string or response-origin' }] as const;
const EXPECTS_TOKEN = [{ type: 'common', value: 'a token' }] as const;

/** The Parameters that a browser reads, each only when its value is a Token. */
const TOKEN_PARAMETERS: ReadonlySet<string> = new Set(['report-to', 'redirects', 'webrtc']);

/**
 * Validates the `connectionallowlist` attribute of `iframe` (Connection
 * Allowlists, a Community Group report of the WICG). The attribute takes the
 * grammar of the header:
 *
 * > Its value uses the same grammar as the `Connection-Allowlist` header: a structured header list of inner lists
 *
 * that is, a Structured Field List whose members are Inner Lists, each item
 * of which is a URL pattern written as a String, or the Token
 * `response-origin`:
 *
 * > These Connection Allowlist headers are structured headers whose values are a list of inner lists.
 *
 * > The inner list can contain either URL Patterns serialized as strings, or the token response-origin which represents a pattern matching the response’s URL’s origin.
 *
 * A browser ignores what does not fit:
 *
 * > Unexpected values will be ignored.
 *
 * That says what a browser does, not that such a value is valid: an unquoted
 * URL pattern is a Token and is dropped, leaving an allowlist the author did
 * not write, so it is reported. A browser reads the first member only, but
 * the others are allowed, and as the grammar above is a list of inner lists,
 * each of them must be an Inner List too:
 *
 * > Servers may deliver a list with an arbitrary number of items, but only the first will be used.
 *
 * Parameters other than the three a browser reads are not checked; those three
 * are read only when their value is a Token, so another value leaves the
 * setting the author wrote unapplied (`redirects="block"` allows redirects)
 * and is reported:
 *
 * > The inner list may have arbitrary parameters:
 *
 * > If key is redirects and value is a token:
 *
 * Any Token is taken; only `block` blocks, so a misspelled one means `allow`
 * and is not distinguishable from a deliberate one:
 *
 * > Else, set allowlist’s redirects to allow.
 *
 * A key written twice takes its last value (RFC 9651), so only that one is
 * checked.
 *
 * Nor is the syntax of a URL pattern.
 *
 * Of the conditions for a valid attribute value, these are checked as well;
 * the last one (at least as strict as the parent's requirement) depends on
 * the embedding document at run time and is not:
 *
 * > value is not the empty string.
 *
 * > value can be parsed as a structured header list whose first item is an inner list.
 *
 * The length is the constant above.
 *
 * @see https://w3c.github.io/connection-allowlists/#connection-allowlist-attribute
 * @see https://w3c.github.io/connection-allowlists/#headers
 * @see https://w3c.github.io/connection-allowlists/#parsing
 * @see https://w3c.github.io/connection-allowlists/#embedded-enforcement-checking
 */
export const checkConnectionAllowlist: CustomSyntaxChecker = () =>
	function checkConnectionAllowlist(value) {
		if (log.enabled) {
			log('CHECK: iframe connectionallowlist');
		}

		if (value === '') {
			return new Token(value, 0, value).unmatched({ reason: 'empty-token' });
		}

		if (value.length > CONNECTION_ALLOWLIST_MAX_LENGTH) {
			return new Token(value, 0, value).unmatched({
				reason: 'out-of-range',
				expects: [{ type: 'common', value: `${CONNECTION_ALLOWLIST_MAX_LENGTH} or fewer characters` }],
			});
		}

		const result = parseStructuredFieldList(value);
		if (!result.ok) {
			return result.unmatched;
		}

		if (result.members.length === 0) {
			return new Token('', 0, value).unmatched({ reason: 'missing-token', expects: [...EXPECTS_INNER_LIST] });
		}

		for (const member of result.members) {
			if (member.kind !== 'inner-list') {
				return member.token.unmatched({ reason: 'unexpected-token', expects: [...EXPECTS_INNER_LIST] });
			}
			for (const item of member.items) {
				if (item.type === 'string' || (item.type === 'token' && item.token.value === 'response-origin')) {
					continue;
				}
				return item.token.unmatched({ reason: 'unexpected-token', expects: [...EXPECTS_ALLOWLIST_ENTRY] });
			}
			// > If parameters already contains a key param_key (comparing character for character), overwrite its value with param_value.
			// @see https://www.rfc-editor.org/rfc/rfc9651#name-parsing-parameters
			const lastValues = new Map(member.parameters.map(parameter => [parameter.key, parameter]));
			for (const parameter of lastValues.values()) {
				if (TOKEN_PARAMETERS.has(parameter.key) && parameter.type !== 'token') {
					return parameter.token.unmatched({ reason: 'unexpected-token', expects: [...EXPECTS_TOKEN] });
				}
			}
		}

		return matched();
	};
