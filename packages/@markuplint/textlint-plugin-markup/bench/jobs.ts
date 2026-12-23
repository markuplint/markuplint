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
const SHAPES: readonly Shape[] = ['deeper', 'nested', 'siblings', 'fragmented', 'diagnostics'];

// The names of the figures that the budgets are about have these numbers
const FILES = 1000;
const SIZES = [1, 2, 4];
const EDITS = 300;

const filesOf = (count: number, samples: number, routes = ROUTES, kinds = PRETENDERS): readonly Job[] =>
	kinds.flatMap(pretenders =>
		routes.map(route => ({ scenario: 'files' as const, options: { count, route, pretenders }, samples })),
	);

/** The jobs of one run. */
export const JOBS: readonly Job[] = [
	{ scenario: 'stages', options: {} },
	...filesOf(1, 5),
	...filesOf(100, 2),
	// Two budgets compare these. A slow moment of the machine is not to decide them, so there is more than one sample
	...filesOf(FILES, 3, ['dom', 'plugin'], ['none']),
	...filesOf(FILES, 1, ['prh'], ['none']),
	...filesOf(FILES, 1, ROUTES, ['data']),
	{ scenario: 'settings', options: { pretenders: 'none', components: 100 } },
	{ scenario: 'settings', options: { pretenders: 'data', components: 100 } },
	{ scenario: 'settings', options: { pretenders: 'scan', components: 100 } },
	{ scenario: 'settings', options: { pretenders: 'scan', components: 200 } },
	...SHAPES.map(shape => ({ scenario: 'scaling' as const, options: { shape, sizes: SIZES } })),
	{ scenario: 'editing', options: { edits: EDITS } },
];

/**
 * Each limit is above what was measured, by the room that a finer AST and a finer source map take.
 *
 * None is about the depth of a `div`. What the text in it is depends on what the `div` is in, so the time for it grows
 * with its depth, and a limit on that time would be a limit on how deep a page can be.
 */
export const BUDGETS: readonly Budget[] = [
	{
		name: 'what the plugin adds to the reading of a page',
		figure: 'stages: conversion',
		base: 'stages: reading',
		by: 'ratio',
		limit: 0.35,
	},
	{
		name: 'a warm file through textlint, to a document of markuplint alone',
		figure: `files: ${FILES}, pretenders none, plugin, warm file`,
		base: `files: ${FILES}, pretenders none, dom, warm file`,
		by: 'ratio',
		limit: 1.5,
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
		limit: 1.25,
	},
	{
		name: 'the heap that two thirds of the edits of a file leave',
		figure: `editing: retained heap after ${EDITS} edits`,
		base: `editing: retained heap after ${EDITS / 3} edits`,
		by: 'difference',
		limit: 2 * 1024 * 1024,
	},
];
