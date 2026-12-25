/**
 * What one run of the benchmark measures, and what is asked of the figures.
 *
 * @module
 */
import type { PretendersKind, Shape } from './fixtures.ts';
import type { Route, Scenario, scenarios } from './scenarios.ts';
import type { Budget } from './summary.ts';

/** A scenario with its options. */
export type Job = {
	[S in Scenario]: {
		readonly scenario: S;
		readonly options: Parameters<(typeof scenarios)[S]>[0];
		/** How many processes run it, one when it is not told */
		readonly samples?: number;
	};
}[Scenario];

const ROUTES: readonly Route[] = ['dom', 'plugin', 'prh'];
const PRETENDERS: readonly PretendersKind[] = ['none', 'data'];
const SHAPES: readonly Shape[] = [
	'deeper',
	'siblings',
	'fragmented',
	'notes',
	'quotations',
	'marks',
	'lists',
	'comments',
	'diagnostics',
];

// The names of the figures that the budgets are about have these numbers
const FILES = 1000;
const COMPONENTS = 200;
const SIZES = [1, 2, 4];
// In the first hundreds, the heap grows by what the engine keeps of the code that it has compiled
const EDITS = 1500;

const filesOf = (count: number, samples: number, routes = ROUTES, kinds = PRETENDERS): readonly Job[] =>
	kinds.flatMap(pretenders =>
		routes.map(route => ({ scenario: 'files' as const, options: { count, route, pretenders }, samples })),
	);

/** The jobs of one run. */
export const JOBS: readonly Job[] = [
	{ scenario: 'stages', options: {} },
	...filesOf(1, 5),
	...filesOf(100, 2),
	// Budgets compare the jobs with three samples, so that a slow moment of the machine does not decide them
	...filesOf(FILES, 3, ['dom', 'plugin'], ['none']),
	...filesOf(FILES, 1, ['prh'], ['none']),
	...filesOf(FILES, 1, ROUTES, ['data']),
	{ scenario: 'settings', options: { pretenders: 'none', components: COMPONENTS }, samples: 3 },
	{ scenario: 'settings', options: { pretenders: 'data', components: COMPONENTS } },
	{ scenario: 'settings', options: { pretenders: 'scan', components: COMPONENTS / 2 } },
	{ scenario: 'settings', options: { pretenders: 'scan', components: COMPONENTS }, samples: 3 },
	...SHAPES.map(shape => ({ scenario: 'scaling' as const, options: { shape, sizes: SIZES } })),
	{ scenario: 'editing', options: { edits: EDITS } },
];

/**
 * Each limit is above what was measured, by the room that another machine and another run take.
 *
 * The first two are about the time that markuplint alone takes for a page of JSX. A faster parser raises them, though
 * the plugin takes the same time: look at the figures before the limits are set again.
 *
 * The one about the memory is about the peak, which moves with the moments that the engine collects the garbage at. The
 * retained heap of the two routes, which the report has as well, tells whether something is kept.
 */
export const BUDGETS: readonly Budget[] = [
	{
		name: 'what the plugin adds to the reading of a page',
		figure: 'stages: conversion',
		base: 'stages: reading',
		by: 'ratio',
		limit: 1,
	},
	{
		name: 'a warm file through textlint, to a document of markuplint alone',
		figure: `files: ${FILES}, pretenders none, plugin, warm file`,
		base: `files: ${FILES}, pretenders none, dom, warm file`,
		by: 'ratio',
		limit: 2,
	},
	{
		name: `the settings of a file, with ${COMPONENTS} components that another file has read, to none`,
		figure: `settings: pretenders scan, ${COMPONENTS} components, file`,
		base: `settings: pretenders none, ${COMPONENTS} components, file`,
		by: 'ratio',
		limit: 3,
	},
	...SHAPES.map((shape): Budget => ({
		name: `four times the size (${shape})`,
		figure: `scaling: ${shape} x${SIZES.at(-1)}, conversion`,
		base: `scaling: ${shape} x${SIZES.at(0)}, conversion`,
		by: 'ratio',
		limit: 6,
	})),
	{
		name: 'the memory at the peak, to a document of markuplint alone',
		figure: `files: ${FILES}, pretenders none, plugin, peak RSS`,
		base: `files: ${FILES}, pretenders none, dom, peak RSS`,
		by: 'ratio',
		limit: 1.5,
	},
	{
		name: 'the heap that two thirds of the edits of a file leave',
		figure: `editing: retained heap after ${EDITS} edits`,
		base: `editing: retained heap after ${EDITS / 3} edits`,
		by: 'difference',
		limit: 2 * 1024 * 1024,
	},
];
