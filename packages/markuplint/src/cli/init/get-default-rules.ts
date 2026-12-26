import type { DefaultRules } from './types.js';
import type { AnyRuleSeed } from '@markuplint/ml-core';
import type { Writable } from 'type-fest';

import builtinRules from '@markuplint/rules';

export function getDefaultRules(registry: Readonly<Record<string, AnyRuleSeed<any, any>>> = builtinRules) {
	const rules: Writable<DefaultRules> = {};

	for (const [ruleName, rule] of Object.entries(registry)) {
		// A rule that does not set its severity is an error (`MLRule` of `@markuplint/ml-core`)
		const defaultSeverity = rule.defaultSeverity ?? 'error';
		const defaultValue = defaultSeverity === 'error' ? (rule.defaultValue ?? true) : false;
		const category = rule.meta?.category;
		if (category) {
			rules[ruleName] = {
				defaultValue,
				category,
			};
		}
	}

	return rules;
}
