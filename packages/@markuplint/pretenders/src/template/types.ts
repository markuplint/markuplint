import type { GlobalComponents, PretenderScanEntry } from '../types.js';
import type { PretenderScanOptions } from '@markuplint/ml-config';

export interface PretenderScanTemplateOptions extends PretenderScanOptions {
	/**
	 * The file being linted, whose names for the components it imports are added as pretenders.
	 * Only `autoScan` has one.
	 */
	readonly entry?: PretenderScanEntry;
	/**
	 * The components that are registered for the whole app, which a Vue file has in its template without an import.
	 * Only `scan` gives them.
	 */
	readonly globalComponents?: GlobalComponents;
	/**
	 * Files that are read only for what a component of the app renders. No pretender is given for what they declare,
	 * as nothing imports it, but for the names that {@link entry} has for it.
	 */
	readonly filesForGlobals?: readonly string[];
}
