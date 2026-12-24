import type { CustomSyntaxChecker } from '../../types.js';

import { log } from '../../debug.js';
import { unmatched } from '../../match-result.js';
import { TokenCollection } from '../../token/index.js';

import { datetimeTokenCheck } from './datetime-tokens.js';
import { parseTimeZone } from './time-zone-offset-string.js';

/**
 * @see https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#global-dates-and-times
 */
export const checkGlobalDateAndTimeString: CustomSyntaxChecker = () =>
	function checkGlobalDateAndTimeString(value) {
		if (log.enabled) {
			log('CHECK: global-date-and-time-string');
		}

		const tokens = TokenCollection.fromPatterns(value, [
			// YYYY
			/[^-]*/,
			// -
			/\D?/,
			// MM
			/[^-]*/,
			// -
			/\D?/,
			// DD
			/[^\sT]*/,
			// T \s
			/\D?/,
			// hh
			/[^:]*/,
			// :
			/\D?/,
			// mm
			/[^+:Z-]*/,
			// :ss.sss — restricted to digits and the decimal point so that an
			// invalid fraction separator (e.g. `,`) is left in the timezone
			// segment, where `parseTimeZone` rejects it.
			/(:[\d.]*)?/,
			// time-zone
			/.*/,
		]);

		if (log.enabled) {
			log('Global Date and Time "%s" => %O', tokens.value, tokens);
		}

		const res = tokens.eachCheck(
			datetimeTokenCheck.year,
			datetimeTokenCheck.hyphen,
			datetimeTokenCheck.month,
			datetimeTokenCheck.hyphen,
			datetimeTokenCheck.date,
			datetimeTokenCheck.localDateTimeSeparator,
			datetimeTokenCheck.hour,
			datetimeTokenCheck.colon,
			datetimeTokenCheck.minute,
			second => {
				if (!second || !second.value) {
					return;
				}

				const secondTokens = TokenCollection.fromPatterns(second, [/:?/, /\d*/, /\.?/, /\d*/]);

				if (log.enabled) {
					log('Second Part: "%s" => %O', secondTokens.value, secondTokens);
				}

				const res = secondTokens.eachCheck(
					datetimeTokenCheck.colon,
					datetimeTokenCheck.second,
					datetimeTokenCheck.decimalPointOrEnd,
					datetimeTokenCheck.secondFractionalPart,
					datetimeTokenCheck.extra,
				);

				if (!res.matched) {
					return res;
				}
			},
			zone => {
				if (!zone || !zone.value) {
					return unmatched(value, 'missing-token', {
						expects: [{ type: 'common', value: 'time-zone' }],
						partName: 'time-zone',
					});
				}

				const res = parseTimeZone(zone);

				if (!res.matched) {
					return res;
				}
			},
			datetimeTokenCheck.extra,
		);

		if (!res.matched && log.enabled) {
			log('Failed: %O', res);
		}

		return res;
	};
