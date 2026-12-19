import { describe, expect, test } from 'vitest';

import type { CssTree } from './csstree.ts';
import type { PageResult } from './types.ts';

import {
	CSSTREE_SYNTAX_PAGE,
	extractCsstreeSection,
	isCsstreePage,
	loadPages,
	parseCsstreeSyntax,
	readCsstreeSyntax,
	serializeCsstree,
} from './csstree.ts';

/** A css-tree with one type of each kind: one with a syntax, a generic one with units, a generic one without. */
const FAKE: CssTree = {
	lexer: {
		types: {
			ratio: { syntax: { node: 'ratio' } },
			length: { syntax: null },
			integer: { syntax: null },
		},
		properties: {
			color: { syntax: { node: 'color' } },
			'-webkit-mask': { syntax: { node: 'webkit-mask' } },
		},
		units: { length: ['px', 'em'] },
	},
	definitionSyntax: { generate: node => `<${(node as { node: string }).node}-syntax>` },
};

const fake = parseCsstreeSyntax(serializeCsstree(FAKE, '9.9.9'));

describe('serializeCsstree', () => {
	test('[csstree-001] writes a type that has a syntax as its definition', () => {
		expect(extractCsstreeSection(fake, 'Type:ratio')).toStrictEqual({
			status: 'found',
			unit: 'ratio = <ratio-syntax>',
			scope: 'ratio = <ratio-syntax>',
			secno: null,
		});
	});

	test('[csstree-002] writes a generic type with its units, so that a unit css-tree adds or drops is a change', () => {
		expect(extractCsstreeSection(fake, 'Type:length')).toMatchObject({
			status: 'found',
			unit: 'length = <generic>\nunits: px em',
		});
	});

	test('[csstree-003] writes a generic type that has no units as its name alone', () => {
		expect(extractCsstreeSection(fake, 'Type:integer')).toMatchObject({
			status: 'found',
			unit: 'integer = <generic>',
		});
	});

	test('[csstree-004] reads a property by the name it is written with, not by the name without its vendor prefix', () => {
		expect(extractCsstreeSection(fake, 'Property:color')).toMatchObject({ unit: 'color = <color-syntax>' });
		expect(extractCsstreeSection(fake, 'Property:-webkit-mask')).toMatchObject({
			unit: '-webkit-mask = <webkit-mask-syntax>',
		});
		expect(extractCsstreeSection(fake, 'Property:-webkit-color')).toStrictEqual({ status: 'missing' });
	});

	test('[csstree-005] says a name that css-tree does not define, or a fragment of another form, is missing', () => {
		expect(extractCsstreeSection(fake, 'Type:no-such-type')).toStrictEqual({ status: 'missing' });
		expect(extractCsstreeSection(fake, 'length')).toStrictEqual({ status: 'missing' });
		expect(extractCsstreeSection(fake, 'Atrule:media')).toStrictEqual({ status: 'missing' });
		expect(extractCsstreeSection(fake, 'Type:constructor')).toStrictEqual({ status: 'missing' });
	});

	test('[csstree-006] keeps the version it was read from', () => {
		expect(fake.version).toBe('9.9.9');
	});

	test('[csstree-011] writes a syntax that css-tree cannot parse as that failure, and goes on with the other definitions', () => {
		const broken: CssTree = {
			...FAKE,
			lexer: {
				...FAKE.lexer,
				types: {
					...FAKE.lexer.types,
					get bad() {
						return {
							get syntax(): object {
								throw new Error('Unexpected input');
							},
						};
					},
				},
			},
		};
		const syntax = parseCsstreeSyntax(serializeCsstree(broken, '9.9.9'));
		expect(extractCsstreeSection(syntax, 'Type:bad')).toMatchObject({
			status: 'found',
			unit: 'bad = <css-tree cannot read its syntax: Unexpected input>',
		});
		expect(extractCsstreeSection(syntax, 'Type:ratio')).toMatchObject({ unit: 'ratio = <ratio-syntax>' });
	});
});

describe('readCsstreeSyntax', () => {
	test('[csstree-010] reads the css-tree that @markuplint/types installs, generic types included', () => {
		const installed = parseCsstreeSyntax(readCsstreeSyntax());
		expect(installed.version).toMatch(/^\d+\.\d+\.\d+/);
		expect(extractCsstreeSection(installed, 'Type:length')).toMatchObject({
			status: 'found',
			unit: expect.stringMatching(/^length = <generic>\nunits: /),
		});
		expect(extractCsstreeSection(installed, 'Type:ratio')).toMatchObject({
			status: 'found',
			unit: expect.stringMatching(/^ratio = /),
		});
	});
});

describe('isCsstreePage', () => {
	test('[csstree-007] is the syntax reference of the csstree documentation only', () => {
		expect(isCsstreePage(CSSTREE_SYNTAX_PAGE)).toBe(true);
		expect(isCsstreePage('https://csstree.github.io/docs/')).toBe(false);
		expect(isCsstreePage('https://html.spec.whatwg.org/multipage/')).toBe(false);
	});
});

describe('loadPages', () => {
	test('[csstree-008] answers the csstree page from the installed css-tree and fetches only the others', async () => {
		const fetched: string[][] = [];
		const pages = await loadPages([CSSTREE_SYNTAX_PAGE, 'https://html.spec.whatwg.org/multipage/'], {
			fetchPages: urls => {
				const list = [...urls];
				fetched.push(list);
				return Promise.resolve(
					new Map<string, PageResult>(list.map(url => [url, { status: 'ok', html: '<p>x</p>' }])),
				);
			},
			readCsstree: () => '{"version":"0.0.0","definitions":{}}',
		});
		expect(fetched).toStrictEqual([['https://html.spec.whatwg.org/multipage/']]);
		expect(pages.get(CSSTREE_SYNTAX_PAGE)).toStrictEqual({
			status: 'ok',
			html: '{"version":"0.0.0","definitions":{}}',
		});
		expect(pages.get('https://html.spec.whatwg.org/multipage/')).toStrictEqual({ status: 'ok', html: '<p>x</p>' });
	});

	test('[csstree-009] reads css-tree only when a csstree page is cited', async () => {
		let read = 0;
		await loadPages(['https://html.spec.whatwg.org/multipage/'], {
			fetchPages: urls =>
				Promise.resolve(new Map<string, PageResult>([...urls].map(url => [url, { status: 'ok', html: '' }]))),
			readCsstree: () => {
				read++;
				return '';
			},
		});
		expect(read).toBe(0);
	});
});
