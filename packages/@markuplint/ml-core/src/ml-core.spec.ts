import type { MLCoreParams } from './ml-core.js';
import type { Pretender } from '@markuplint/ml-config';
import type { MLMLSpec } from '@markuplint/ml-spec';

import { parser } from '@markuplint/html-parser';
import spec from '@markuplint/html-spec';
import { describe, test, expect } from 'vitest';

import { convertRuleset } from './convert-ruleset.js';
import { MLCore } from './ml-core.js';

function createCore(sourceCode: string, pretenders: readonly Pretender[], configErrors?: readonly Error[]) {
	const params: MLCoreParams = {
		parser,
		sourceCode,
		ruleset: convertRuleset({}),
		rules: [],
		locale: { locale: 'en' },
		schemas: [spec as unknown as MLMLSpec, {}],
		ruleCommonSettings: {},
		parserOptions: {},
		severity: {},
		pretenders,
		filename: 'test.html',
		configErrors,
	};
	return new MLCore(params);
}

function pretendedLocalName(core: MLCore) {
	const document = core.document;
	if (document instanceof Error) {
		throw document;
	}
	const el = document.nodeList[0];
	if (!el?.is(el.ELEMENT_NODE)) {
		throw new TypeError('Expected the first node to be an element');
	}
	return el.pretenderContext?.type === 'pretender' ? el.pretenderContext.as.localName : null;
}

describe('MLCore#update', () => {
	test('re-creates the document with the updated pretenders, not the construction-time ones', () => {
		const core = createCore('<custom-el></custom-el>', [{ selector: 'custom-el', as: 'div' }]);
		expect(pretendedLocalName(core)).toBe('div');

		core.update({ pretenders: [{ selector: 'custom-el', as: 'span' }] });

		expect(pretendedLocalName(core)).toBe('span');
	});

	test('takes the severity of the updated configuration, and keeps it when update() is called without one', async () => {
		const core = createCore('<p></p>', []);
		core.update({
			severity: { deprecation: 'info' },
			ruleDeprecations: [{ deprecatedName: 'a', replacedBy: ['b'] }],
		});
		expect((await core.verify()).violations.map(({ severity }) => severity)).toStrictEqual(['info']);
		core.update({ ruleDeprecations: [{ deprecatedName: 'a', replacedBy: ['b'] }] });
		expect((await core.verify()).violations.map(({ severity }) => severity)).toStrictEqual(['info']);
	});

	test('keeps the construction-time pretenders when update() is called without any', () => {
		const core = createCore('<custom-el></custom-el>', [{ selector: 'custom-el', as: 'div' }]);

		core.update({});

		expect(pretendedLocalName(core)).toBe('div');
	});
});

describe('MLCore#setCode', () => {
	test('swaps in the given pretenders within the same re-parse', () => {
		const core = createCore('<custom-el></custom-el>', [{ selector: 'custom-el', as: 'div' }]);
		expect(pretendedLocalName(core)).toBe('div');

		core.setCode('<custom-el></custom-el>', { pretenders: [{ selector: 'custom-el', as: 'span' }] });

		expect(pretendedLocalName(core)).toBe('span');
	});

	test('keeps the current pretenders when called without any', () => {
		const core = createCore('<custom-el></custom-el>', [{ selector: 'custom-el', as: 'div' }]);

		core.setCode('<custom-el></custom-el>');

		expect(pretendedLocalName(core)).toBe('div');
	});

	test('does not reset the config-time errors, unlike update()', async () => {
		const configError = new Error('config-time error for setCode');
		const core = createCore('<custom-el></custom-el>', [{ selector: 'custom-el', as: 'div' }], [configError]);

		core.setCode('<custom-el></custom-el>', { pretenders: [{ selector: 'custom-el', as: 'span' }] });

		const { violations } = await core.verify();
		expect(violations.filter(v => v.message === configError.message)).toHaveLength(1);
	});
});

describe('MLCore document: how an attribute name gets into the DOM', () => {
	test('is the route the parser says, and the HTML parser when it says none', async () => {
		const jsx = await import('@markuplint/jsx-parser');
		const create = (usedParser: MLCoreParams['parser']) => {
			const core = new MLCore({
				parser: usedParser,
				sourceCode: '<div></div>',
				ruleset: convertRuleset({}),
				rules: [],
				locale: { locale: 'en' },
				schemas: [spec as unknown as MLMLSpec, {}],
				ruleCommonSettings: {},
				parserOptions: {},
				severity: {},
				pretenders: [],
				filename: 'test',
			});
			if (core.document instanceof Error) {
				throw core.document;
			}
			return core.document;
		};

		expect(create(parser).attrNameRoute).toBe('html-parser');
		expect(create(jsx.parser).attrNameRoute).toBe('dom-api');
	});
});
