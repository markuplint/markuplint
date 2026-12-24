/**
 * The implementation of this checkout, for the specs.
 *
 * It is imported by name and not loaded by a path as the implementation of another checkout is
 * (`loadImplementation`), so that the import graph has it: `scripts/affected-tests` finds through the graph that a change
 * to a package behind the parser, such as `@markuplint/parser-utils`, has to run the specs that hold the records.
 *
 * @module
 */
import type { Implementation } from './implementation.ts';

import { parser } from '@markuplint/jsx-parser';
import * as pretenders from '@markuplint/pretenders';
import rules from '@markuplint/rules';
import { MLEngine } from 'markuplint';

import { ROOT } from './implementation.ts';

/** The packages of this checkout. */
export const WORKSPACE: Implementation = {
	root: ROOT,
	parser,
	parse: source => parser.parse(source),
	pretenders,
	markuplint: { MLEngine },
	ruleNames: Object.keys(rules).toSorted(),
};
