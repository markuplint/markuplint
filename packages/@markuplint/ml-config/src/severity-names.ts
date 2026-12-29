import type { Severity } from './types.js';

/** Every severity: an object, so that the type tells of one that is missing */
export const SEVERITY_NAMES = Object.keys({
	error: true,
	warning: true,
	info: true,
} satisfies Readonly<Record<Severity, true>>) as readonly Severity[];
