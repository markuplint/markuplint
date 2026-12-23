import type { CustomSyntaxChecker } from '../../types.js';

import { log } from '../../debug.js';
import { Token, TokenCollection } from '../../token/index.js';

import { datetimeTokenCheck } from './datetime-tokens.js';

/**
 * @see https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#yearless-dates
 */
export const checkYearlessDateString: CustomSyntaxChecker = () =>
	function checkYearlessDateString(value) {
		if (log.enabled) {
			log('CHECK: yearless-date-string');
		}

		// > Optionally, two U+002D HYPHEN-MINUS characters (-)
		const date = value.startsWith('--') ? new Token(value.slice(2), 2, value) : value;

		const tokens = TokenCollection.fromPatterns(date, [
			// MM
			/[^-]*/,
			// -
			/\D?/,
			// DD
			/.\d*/,
		]);

		if (log.enabled) {
			log('Yearless Date: "%s" => %O', tokens.value, tokens);
		}

		const res = tokens.eachCheck(
			datetimeTokenCheck.month,
			datetimeTokenCheck.hyphen,
			datetimeTokenCheck.date,
			datetimeTokenCheck.extra,
		);

		if (!res.matched && log.enabled) {
			log('Failed: %O', res);
		}

		return res;
	};
