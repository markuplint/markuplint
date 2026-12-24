import type { CustomSyntaxChecker } from '../../types.js';

import { log } from '../../debug.js';
import { matched, unmatched } from '../../match-result.js';
import { TokenCollection } from '../../token/index.js';

import { datetimeTokenCheck } from './datetime-tokens.js';

/**
 * `\s` also matches Unicode white space such as U+3000, which does not separate the parts of a component.
 *
 * @see https://infra.spec.whatwg.org/#ascii-whitespace
 */
const ASCII_WHITESPACES = /[\t\n\f\r ]*/;

/**
 * @see https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#durations
 */
export const checkDurationISO8601LikeString: CustomSyntaxChecker = () =>
	function checkDurationISO8601LikeString(value) {
		if (log.enabled) {
			log('CHECK: duration-string (ISO8601 like)');
		}

		// PnDTnHnMnS
		const tokens = TokenCollection.fromPatterns(value, [
			// Start sign P
			/[^\dT]?/,
			// date part
			/[^T]*/,
			// Time sign T
			/\D?/,
			// Time part
			/.*/,
		]);

		if (log.enabled) {
			log('Duration ISO8601: "%s" => %O', tokens.value, tokens);
		}

		let hasDate = false;

		const res = tokens.eachCheck(
			p => {
				if (!p || !p.value) {
					return unmatched('', 'missing-token', {
						expects: [{ type: 'const', value: 'P' }],
						partName: 'duration',
					});
				}

				if (!p.matches('P', false)) {
					return p.unmatched({
						reason: 'unexpected-token',
						expects: [{ type: 'const', value: 'P' }],
						partName: 'duration',
					});
				}
			},
			d => {
				if (!d || !d.value) {
					return;
				}

				hasDate = true;

				const [num, sign, extra] = TokenCollection.fromPatterns(d, [/\d+/, /./]);

				if (!num) {
					return;
				}

				if (log.enabled) {
					log('Date part: "%s" => %O', d.value, { num, sign });
				}

				if (!num.matches(/^\d+$/)) {
					return num.unmatched({
						reason: 'unexpected-token',
						expects: [],
						partName: 'date',
					});
				}

				if (!sign || !sign.value) {
					return unmatched('', 'missing-token', {
						expects: [{ type: 'const', value: 'D' }],
						partName: 'date',
					});
				}

				if (!sign.matches('D', false)) {
					return sign.unmatched({
						reason: 'unexpected-token',
						expects: [{ type: 'const', value: 'D' }],
						partName: 'date',
					});
				}

				if (extra && extra.value) {
					return extra.unmatched({
						reason: 'unexpected-token',
						expects: [{ type: 'const', value: 'T' }],
					});
				}
			},
			(t, time) => {
				// The part that starts with T is one of the "one or more" subcomponents, so days alone are a duration
				if (hasDate && !t?.value && !time.value) {
					return matched();
				}

				if (!t || !t.value) {
					return unmatched('', 'missing-token', {
						expects: [{ type: 'const', value: 'T' }],
					});
				}

				if (!t.matches('T', false)) {
					return t.unmatched({
						reason: 'unexpected-token',
						expects: [{ type: 'const', value: 'T' }],
					});
				}
			},
			time => {
				if (!time) {
					return unmatched('', 'missing-token', {
						expects: [
							{ type: 'common', value: 'hour' },
							{ type: 'common', value: 'minute' },
							{ type: 'common', value: 'second' },
						],
						partName: 'time',
					});
				}

				const timeTokens = TokenCollection.fromPatterns(time, [
					// Hour part
					/\d+(\.\d*)?\D?/,
					// Minute part
					/\d+(\.\d*)?\D?/,
					// Second part
					/\d+(\.\d*)?\D?/,
				]);

				if (log.enabled) {
					log('Time part: "%s" => %O', timeTokens.value, timeTokens);
				}

				const [h, m, s] = timeTokens;

				if ((h?.value ?? '') + (m?.value ?? '') + (s?.value ?? '') === '') {
					return unmatched('', 'missing-token', {
						expects: [
							{ type: 'common', value: 'hour' },
							{ type: 'common', value: 'minute' },
							{ type: 'common', value: 'second' },
						],
					});
				}

				const specified = new Set<'H' | 'M' | 'S'>();

				for (const t of timeTokens) {
					if (!t.value) {
						continue;
					}

					if (specified.has('S')) {
						return t.unmatched({
							reason: 'extra-token',
						});
					}

					const [num, dpfp, sign] = TokenCollection.fromPatterns(t, [/\d+/, /(\.\d*)?/, /\D+/]);

					if (!num) {
						continue;
					}

					if (log.enabled) {
						log('Time part (h|m|s): "%s" => %O', t.value, { num, dpfp, sign });
					}

					if (!num.matches(/^\d+$/)) {
						return num.unmatched({
							reason: 'unexpected-token',
							expects: [{ type: 'common', value: 'number' }],
							partName: 'time',
						});
					}

					if (dpfp && dpfp.value) {
						const [dp, fp] = TokenCollection.fromPatterns(dpfp, [/\./, /\d+/]);

						if (!dp) {
							continue;
						}

						if (log.enabled) {
							log('Second fractional part (h|m|s): "%s" => %O', dpfp.value, { dp, fp });
						}

						if (!dp.matches('.')) {
							return dp.unmatched({
								reason: 'unexpected-token',
								expects: [],
								partName: 'decimal point',
							});
						}

						if (!fp || !fp.value) {
							return unmatched('', 'missing-token', {
								expects: [{ type: 'common', value: 'fractional part' }],
								partName: 'second',
							});
						}

						if (!fp.matches(/^\d+$/)) {
							return fp.unmatched({
								reason: 'unexpected-token',
								expects: [],
								partName: 'fractional part',
							});
						}

						if (!(fp.length > 0 && fp.length <= 3)) {
							return fp.unmatched({
								reason: { type: 'out-of-range-length-digit', gte: 1, lte: 3 },
								expects: [],
								partName: 'fractional part',
							});
						}
					}

					const expects = [
						{ type: 'const', value: 'H' },
						{ type: 'const', value: 'M' },
						{ type: 'const', value: 'S' },
					] as const;

					if (!sign || !sign.value) {
						return unmatched('', 'missing-token', {
							expects: expects.filter(e => !specified.has(e.value)),
							partName: 'time',
						});
					}

					if (dpfp?.value && sign.matches(['H', 'M'], false)) {
						return sign.unmatched({
							reason: 'unexpected-token',
							expects: [{ type: 'const', value: 'S' }],
							partName: 'time',
						});
					}

					if (specified.has('M') && sign.matches('H', false)) {
						return sign.unmatched({
							reason: 'unexpected-token',
							expects: [{ type: 'const', value: 'S' }],
							partName: 'time',
						});
					}

					if (
						!sign.matches(['H', 'M', 'S'], false) ||
						(sign.matches('H', false) && specified.has('H')) ||
						(sign.matches('M', false) && specified.has('M'))
					) {
						return sign.unmatched({
							reason: 'unexpected-token',
							expects: expects.filter(e => !specified.has(e.value)),
							partName: 'time',
						});
					}

					specified.add(sign.value as 'H' | 'M' | 'S');
				}
			},
			datetimeTokenCheck.extra,
		);

		if (!res.matched && log.enabled) {
			log('Failed: %O', res);
		}

		return res;
	};

/**
 * @see https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#durations
 */
export const checkDurationComponentListString: CustomSyntaxChecker = () =>
	function checkDurationComponentListString(value) {
		if (log.enabled) {
			log('CHECK: duration-string (duration component list)');
		}

		if (!value) {
			return unmatched('', 'empty-token', {
				expects: [{ type: 'common', value: 'time' }],
			});
		}

		const patterns = [
			// 1. Zero or more ASCII whitespace.
			ASCII_WHITESPACES,
			// 2. One or more ASCII digits, representing a number of time units,
			// scaled by the duration time component scale specified (see below)
			// to represent a number of seconds.
			/\d+/,
			// 3. If the duration time component scale specified is 1 (i.e. the units are seconds),
			// then, optionally, a U+002E FULL STOP character (.) followed by
			// one, two, or three ASCII digits, representing a fraction of a second.
			/(\.\d*)?/,
			// 4. Zero or more ASCII whitespace.
			ASCII_WHITESPACES,
			// 5. One of the following characters, representing the duration time component scale
			// of the time unit used in the numeric part of the duration time component:
			/\D/,
			// 6. Zero or more ASCII whitespace.
			ASCII_WHITESPACES,
		];

		const tokens = TokenCollection.fromPatterns(value, patterns, { repeat: true });
		const components = tokens.chunk(patterns.length);

		const specified = new Set<'w' | 'd' | 'h' | 'm' | 's'>();

		for (const component of components) {
			if (log.enabled) {
				log('Duration Component: "%s" => %O', component.value, component);
			}

			const dpfp = component[2];
			const unit = component[4];

			const res = component.eachCheck(
				ws => {},
				num => {
					if (!num || !num.value) {
						const reason = dpfp?.value || unit?.value ? 'unexpected-token' : 'missing-token';
						return unmatched('', reason, {
							expects: [{ type: 'common', value: 'time' }],
						});
					}
				},
				dpfp => {
					if (!dpfp || !dpfp.value) {
						return;
					}

					const unitExpects = (
						[
							{ type: 'const', value: 'w' },
							{ type: 'const', value: 'd' },
							{ type: 'const', value: 'h' },
							{ type: 'const', value: 'm' },
							{ type: 'const', value: 's' },
						] as const
					).filter(e => !specified.has(e.value));

					if (specified.has('s')) {
						return dpfp.unmatched({
							reason: 'unexpected-token',
							expects: unitExpects,
							partName: 'unit',
						});
					}

					const [, fp] = TokenCollection.fromPatterns(dpfp, [/\./, /\d+/]);

					if (!fp || !fp.value) {
						return unmatched('', 'missing-token', {
							expects: [{ type: 'common', value: 'fractional part' }],
							partName: 'fractional part',
						});
					}

					if (!fp.matches(/\d+/)) {
						return fp.unmatched({
							reason: 'unexpected-token',
							expects: [{ type: 'common', value: 'fractional part' }],
							partName: 'fractional part',
						});
					}

					if (!(fp.length > 0 && fp.length <= 3)) {
						return fp.unmatched({
							reason: { type: 'out-of-range-length-digit', gte: 1, lte: 3 },
							expects: [],
							partName: 'fractional part',
						});
					}
				},
				ws => {},
				unit => {
					const expects = (
						[
							{ type: 'const', value: 'w' },
							{ type: 'const', value: 'd' },
							{ type: 'const', value: 'h' },
							{ type: 'const', value: 'm' },
							{ type: 'const', value: 's' },
						] as const
					).filter(e => !specified.has(e.value));

					if (!unit || !unit.value) {
						return unmatched('', 'missing-token', {
							expects,
							partName: 'unit',
						});
					}

					const unitVal = unit.value.toLowerCase() as 'w' | 'd' | 'h' | 'm' | 's';

					if (specified.has(unitVal)) {
						return unit.unmatched({
							reason: 'duplicated',
							expects,
							partName: 'unit',
						});
					}

					if (dpfp && dpfp.value && unit.matches(['w', 'd', 'h', 'm'], true)) {
						return unit.unmatched({
							reason: 'unexpected-token',
							expects: [{ type: 'const', value: 's' }],
							partName: 'unit',
						});
					}

					if (!unit.matches(['w', 'd', 'h', 'm', 's'], true)) {
						return unit.unmatched({
							reason: 'unexpected-token',
							expects,
							partName: 'unit',
						});
					}

					specified.add(unitVal);
				},
				ws => {},
			);

			if (!res.matched) {
				if (log.enabled) {
					log('Failed: %O', res);
				}

				return res;
			}
		}

		return matched();
	};
