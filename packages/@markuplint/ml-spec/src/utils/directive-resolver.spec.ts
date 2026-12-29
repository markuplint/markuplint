import { describe, test, expect } from 'vitest';

import { compileDirectivePatterns, resolveDirective } from './directive-resolver.js';

describe('compileDirectivePatterns', () => {
	test('compiles patterns into RegExp objects', () => {
		const patterns = [{ pattern: '^x-data$', isDirective: true as const }];
		const compiled = compileDirectivePatterns(patterns);
		expect(compiled).toHaveLength(1);
		expect(compiled[0]!.regex).toBeInstanceOf(RegExp);
		expect(compiled[0]!.regex.source).toBe('^x-data$');
		expect(compiled[0]!.regex.flags).toBe('i');
	});

	test('respects custom flags', () => {
		const patterns = [{ pattern: '^x-data$', flags: '' }];
		const compiled = compileDirectivePatterns(patterns);
		expect(compiled[0]!.regex.flags).toBe('');
	});

	test('caches compiled patterns by reference', () => {
		const patterns = [{ pattern: '^x-data$' }];
		const first = compileDirectivePatterns(patterns);
		const second = compileDirectivePatterns(patterns);
		expect(first).toBe(second);
	});
});

describe('resolveDirective', () => {
	test('returns null when no patterns match', () => {
		const patterns = [{ pattern: '^x-data$', isDirective: true as const }];
		const compiled = compileDirectivePatterns(patterns);
		expect(resolveDirective('class', compiled)).toBeNull();
	});

	test('matches static directive pattern', () => {
		const patterns = [{ pattern: '^x-(?:data|init|show)$', isDirective: true as const }];
		const compiled = compileDirectivePatterns(patterns);

		const result = resolveDirective('x-data', compiled);
		expect(result).toStrictEqual({
			potentialName: undefined,
			isDirective: true,
			isDynamicValue: undefined,
			valueType: undefined,
			isDuplicatable: undefined,
		});
	});

	test('carries the expression language of a pattern that declares it', () => {
		const patterns = [
			{
				pattern: '^:([^.]+)$',
				potentialName: '$1',
				isDynamicValue: true as const,
				expressionLanguage: 'javascript' as const,
			},
		];
		const result = resolveDirective(':href', compileDirectivePatterns(patterns));
		expect(result?.expressionLanguage).toBe('javascript');
	});

	test('has no expression language for a pattern that does not declare it', () => {
		const patterns = [{ pattern: '^:([^.]+)$', potentialName: '$1', isDynamicValue: true as const }];
		const result = resolveDirective(':href', compileDirectivePatterns(patterns));
		expect(result).not.toHaveProperty('expressionLanguage');
	});

	test('resolves potentialName with capture group', () => {
		const patterns = [
			{
				pattern: '^(?:x-bind:|:)([^.]+)(?:\\.[^.]+)?$',
				potentialName: '$1',
				isDynamicValue: true as const,
				valueType: 'code' as const,
			},
		];
		const compiled = compileDirectivePatterns(patterns);

		const result = resolveDirective(':href', compiled);
		expect(result?.potentialName).toBe('href');
		expect(result?.isDynamicValue).toBe(true);
		expect(result?.valueType).toBe('code');
	});

	test('resolves x-bind:class with modifier', () => {
		const patterns = [
			{
				pattern: '^(?:x-bind:|:)([^.]+)(?:\\.[^.]+)?$',
				potentialName: '$1',
				isDynamicValue: true as const,
				isDuplicatable: ['class', 'style'] as readonly string[],
			},
		];
		const compiled = compileDirectivePatterns(patterns);

		const classResult = resolveDirective('x-bind:class', compiled);
		expect(classResult?.potentialName).toBe('class');
		expect(classResult?.isDuplicatable).toBe(true);

		const hrefResult = resolveDirective(':href', compiled);
		expect(hrefResult?.potentialName).toBe('href');
		expect(hrefResult?.isDuplicatable).toBe(false);
	});

	test('resolves @click to onclick', () => {
		const patterns = [
			{
				pattern: '^(?:x-on:|@)([^.]+)(?:\\..+)?$',
				potentialName: 'on$1',
				isDirective: true as const,
				isDynamicValue: true as const,
			},
		];
		const compiled = compileDirectivePatterns(patterns);

		const result = resolveDirective('@click', compiled);
		expect(result?.potentialName).toBe('onclick');
		expect(result?.isDirective).toBe(true);
	});

	test('resolves x-on:submit.prevent to onsubmit', () => {
		const patterns = [
			{
				pattern: '^(?:x-on:|@)([^.]+)(?:\\..+)?$',
				potentialName: 'on$1',
				isDirective: true as const,
				isDynamicValue: true as const,
			},
		];
		const compiled = compileDirectivePatterns(patterns);

		const result = resolveDirective('x-on:submit.prevent', compiled);
		expect(result?.potentialName).toBe('onsubmit');
	});

	test('converts potentialName capture groups to lowercase', () => {
		const patterns = [
			{
				pattern: '^(?:x-on:|@)([^.]+)(?:\\..+)?$',
				potentialName: 'on$1',
				isDirective: true as const,
				isDynamicValue: true as const,
			},
		];
		const compiled = compileDirectivePatterns(patterns);

		const result = resolveDirective('@Click', compiled);
		expect(result?.potentialName).toBe('onClick');
	});

	test('keeps the spelling of a captured name', () => {
		const patterns = [
			{
				pattern: '^(?:v-bind:|:)([^.]+)$',
				potentialName: '$1',
				isDirective: false as const,
				isDynamicValue: true as const,
				isDuplicatable: ['class', 'style'],
			},
		];
		// @ts-expect-error `isDirective: false` is outside the declared type on purpose
		const compiled = compileDirectivePatterns(patterns);

		// Whether `viewBox` is `viewbox` is up to the element the attribute is on
		expect(resolveDirective(':viewBox', compiled)?.potentialName).toBe('viewBox');
		expect(resolveDirective('v-bind:Foo', compiled)?.potentialName).toBe('Foo');
		expect(resolveDirective(':class', compiled)?.isDuplicatable).toBe(true);
	});

	test('first matching pattern wins', () => {
		const patterns = [
			{ pattern: '^x-data$', isDirective: true as const, valueType: 'code' as const },
			{ pattern: '^x-', isDirective: true as const },
		];
		const compiled = compileDirectivePatterns(patterns);

		const result = resolveDirective('x-data', compiled);
		expect(result?.valueType).toBe('code');
	});

	test('isDuplicatable: true makes all matches duplicatable', () => {
		const patterns = [
			{
				pattern: '^(?:x-bind:|:)([^.]+)$',
				potentialName: '$1',
				isDuplicatable: true as const,
			},
		];
		const compiled = compileDirectivePatterns(patterns);

		const result = resolveDirective(':anything', compiled);
		expect(result?.isDuplicatable).toBe(true);
	});

	describe('htmx patterns', () => {
		const htmxPatterns = [
			{
				pattern: '^hx-on([:-])htmx\\1(.+)$',
				potentialName: 'hx-on:htmx:$2',
				isDirective: true as const,
				isDynamicValue: true as const,
			},
			{
				pattern: '^hx-on[:-]{2}(.+)$',
				potentialName: 'hx-on:htmx:$1',
				isDirective: true as const,
				isDynamicValue: true as const,
			},
			{
				pattern: '^hx-on[:-]([a-z]+)$',
				potentialName: 'on$1',
				isDirective: true as const,
				isDynamicValue: true as const,
			},
		];
		const compiled = compileDirectivePatterns(htmxPatterns);

		test('resolves hx-on:click to onclick', () => {
			const result = resolveDirective('hx-on:click', compiled);
			expect(result?.potentialName).toBe('onclick');
		});

		test('resolves hx-on-click to onclick', () => {
			const result = resolveDirective('hx-on-click', compiled);
			expect(result?.potentialName).toBe('onclick');
		});

		test('resolves hx-on:htmx:load to hx-on:htmx:load', () => {
			const result = resolveDirective('hx-on:htmx:load', compiled);
			expect(result?.potentialName).toBe('hx-on:htmx:load');
		});

		test('resolves hx-on-htmx-load to hx-on:htmx:load', () => {
			const result = resolveDirective('hx-on-htmx-load', compiled);
			expect(result?.potentialName).toBe('hx-on:htmx:load');
		});

		test('resolves hx-on::load shorthand to hx-on:htmx:load', () => {
			const result = resolveDirective('hx-on::load', compiled);
			expect(result?.potentialName).toBe('hx-on:htmx:load');
		});
	});

	describe('the patterns of htmx with the data- prefix', () => {
		const compiled = compileDirectivePatterns([
			{
				pattern: '^(?:data-)?hx-on([:-])htmx\\1(.+)$',
				potentialName: 'hx-on:htmx:$2',
				isDirective: true as const,
			},
			{ pattern: '^(?:data-)?hx-on[:-]{2}(.+)$', potentialName: 'hx-on:htmx:$1', isDirective: true as const },
			{ pattern: '^(?:data-)?hx-on[:-](.+)$', potentialName: 'on$1', isDirective: true as const },
		]);

		test.each([
			['data-hx-on:click', 'onclick'],
			['data-hx-on-click', 'onclick'],
			['data-hx-on:my-event', 'onmy-event'],
			['hx-on:my-event', 'onmy-event'],
			['data-hx-on:htmx:load', 'hx-on:htmx:load'],
			['data-hx-on-htmx-load', 'hx-on:htmx:load'],
			['data-hx-on::load', 'hx-on:htmx:load'],
			['data-hx-on--load', 'hx-on:htmx:load'],
			['hx-on:click', 'onclick'],
			['hx-on-htmx-load', 'hx-on:htmx:load'],
		])('resolves %s to %s', (name, expected) => {
			expect(resolveDirective(name, compiled)?.potentialName).toBe(expected);
		});
	});

	describe('x-transition patterns', () => {
		const patterns = [{ pattern: '^x-transition(?:$|:|\\.)', isDirective: true as const }];
		const compiled = compileDirectivePatterns(patterns);

		test('matches x-transition', () => {
			expect(resolveDirective('x-transition', compiled)).not.toBeNull();
		});

		test('matches x-transition:enter', () => {
			expect(resolveDirective('x-transition:enter', compiled)).not.toBeNull();
		});

		test('matches x-transition.duration.500ms', () => {
			expect(resolveDirective('x-transition.duration.500ms', compiled)).not.toBeNull();
		});

		test('does not match x-transitionfoo', () => {
			expect(resolveDirective('x-transitionfoo', compiled)).toBeNull();
		});
	});
});

describe('duplicateKey', () => {
	test('a pattern without it has no key of its own', () => {
		const compiled = compileDirectivePatterns([{ pattern: '^@(.+)$', potentialName: 'on$1', isDirective: true }]);
		expect(resolveDirective('@click', compiled)).not.toHaveProperty('duplicateKey');
	});

	test('a pattern that is duplicatable and has no key never counts a repeat', () => {
		const compiled = compileDirectivePatterns([{ pattern: '^on:.+$', isDirective: true, isDuplicatable: true }]);
		expect(resolveDirective('on:click', compiled)?.duplicateKey).toBeNull();
	});

	test('a pattern whose isDuplicatable lists names does not drop the key', () => {
		const compiled = compileDirectivePatterns([
			{ pattern: '^:([^.]+)$', potentialName: '$1', isDuplicatable: ['class', 'style'] },
		]);
		expect(resolveDirective(':class', compiled)).not.toHaveProperty('duplicateKey');
	});

	test('the template takes the captures and keeps their spelling', () => {
		const compiled = compileDirectivePatterns([
			{ pattern: '^class:([^|]+)', potentialName: 'class', isDuplicatable: true, duplicateKey: 'class:$1' },
		]);
		expect(resolveDirective('class:foo', compiled)?.duplicateKey).toBe('class:foo');
		expect(resolveDirective('class:Foo', compiled)?.duplicateKey).toBe('class:Foo');
	});

	test('a key is declared even when the pattern is duplicatable', () => {
		const compiled = compileDirectivePatterns([
			{ pattern: '^style:([^|]+)', potentialName: 'style', isDuplicatable: true, duplicateKey: 'style:$1' },
		]);
		const result = resolveDirective('style:color|important', compiled);
		expect(result?.isDuplicatable).toBe(true);
		expect(result?.duplicateKey).toBe('style:color');
	});

	describe('modifiers', () => {
		const compiled = compileDirectivePatterns([
			{
				pattern: '^(?:v-bind:|:)([^.]+)((?:\\.[^.]+)+)$',
				isDirective: true,
				duplicateKey: '$1',
				duplicateKeyModifiers: {
					group: 2,
					camelize: ['camel'],
					prefixes: [
						{ modifier: 'attr', prefix: '^' },
						{ modifier: 'prop', prefix: '.' },
					],
				},
			},
		]);

		test.each([
			[':id.prop', '.id'],
			['v-bind:id.prop', '.id'],
			[':id.attr', '^id'],
			[':id.prop.attr', '^.id'],
			[':id.attr.prop', '^.id'],
			[':view-box.camel', 'viewBox'],
			[':view-box.camel.prop', '.viewBox'],
			[':view-box.prop.camel.attr', '^.viewBox'],
			[':id.foo', 'id'],
			[':id.foo.prop', '.id'],
			[':id.PROP', 'id'],
		])('%s is %s', (name, key) => {
			expect(resolveDirective(name, compiled)?.duplicateKey).toBe(key);
		});
	});

	test('camelize turns the captures into camelCase, not the text of the template', () => {
		const compiled = compileDirectivePatterns([
			{
				pattern: '^:([^.]+)((?:\\.[^.]*)+)$',
				isDirective: true,
				duplicateKey: 'a-b-$1',
				duplicateKeyModifiers: { group: 2, camelize: ['camel'] },
			},
		]);
		expect(resolveDirective(':foo-bar.camel', compiled)?.duplicateKey).toBe('a-b-fooBar');
		expect(resolveDirective(':foo-bar.x', compiled)?.duplicateKey).toBe('a-b-foo-bar');
	});

	describe('a key that is the name of an attribute', () => {
		const compiled = compileDirectivePatterns([
			{
				pattern: '^:([^.]+)((?:\\.[^.]+)+)$',
				isDirective: true,
				duplicateKey: '$1',
				duplicateKeyModifiers: {
					group: 2,
					camelize: ['camel'],
					prefixes: [{ modifier: 'prop', prefix: '.' }],
					foldedWithoutPrefix: true,
				},
			},
		]);

		test.each([':id.foo', ':view-box.camel'])('%s is folded as an attribute name', name => {
			expect(resolveDirective(name, compiled)?.duplicateKeyFolds).toBe(true);
		});

		test.each([':id.prop', ':id.foo.prop'])('%s is not: a prefix is in front of it', name => {
			expect(resolveDirective(name, compiled)).not.toHaveProperty('duplicateKeyFolds');
		});

		test('a pattern that does not declare it never folds', () => {
			const plain = compileDirectivePatterns([
				{ pattern: '^:([^.]+)\\.foo$', isDirective: true, duplicateKey: '$1' },
			]);
			expect(resolveDirective(':id.foo', plain)).not.toHaveProperty('duplicateKeyFolds');
		});
	});

	test('a template with a base prefix takes the modifiers of the shorthand', () => {
		const compiled = compileDirectivePatterns([
			{
				pattern: '^\\.([^.]+)((?:\\.[^.]+)*)$',
				isDirective: true,
				duplicateKey: '.$1',
				duplicateKeyModifiers: { group: 2, camelize: ['camel'], prefixes: [{ modifier: 'attr', prefix: '^' }] },
			},
		]);
		expect(resolveDirective('.id', compiled)?.duplicateKey).toBe('.id');
		expect(resolveDirective('.view-box.camel', compiled)?.duplicateKey).toBe('.viewBox');
		expect(resolveDirective('.id.attr', compiled)?.duplicateKey).toBe('^.id');
	});

	test('a pattern tells that the attribute renders the content of a `template` only when it declares it', () => {
		const compiled = compileDirectivePatterns([
			{ pattern: '^x-if$', isDirective: true, rendersTemplateContent: true },
			{ pattern: '^x-ref$', isDirective: true },
		]);
		expect(resolveDirective('x-if', compiled)?.rendersTemplateContent).toBe(true);
		expect(resolveDirective('x-ref', compiled)).not.toHaveProperty('rendersTemplateContent');
	});

	test('a pattern tells that the attribute renders the content of a `template` in another place only when it declares it', () => {
		const compiled = compileDirectivePatterns([
			{ pattern: '^x-teleport$', isDirective: true, rendersTemplateContentElsewhere: true },
			{ pattern: '^x-if$', isDirective: true, rendersTemplateContent: true },
		]);
		expect(resolveDirective('x-teleport', compiled)?.rendersTemplateContentElsewhere).toBe(true);
		expect(resolveDirective('x-teleport', compiled)).not.toHaveProperty('rendersTemplateContent');
		expect(resolveDirective('x-if', compiled)).not.toHaveProperty('rendersTemplateContentElsewhere');
	});
});
