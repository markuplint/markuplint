import { createJSDOMElement } from '@markuplint/test-tools';
import { describe, expect, test } from 'vitest';

import { computeAccessibleName } from '../compute.js';
import { findAncestorLabels } from '../helpers.js';

import { createTestResolver, element, textNode } from './test-helpers.js';

describe('label association', () => {
	test('explicit label (for=id)', () => {
		const input = element('input', {
			attrs: { id: 'name', type: 'text' },
		});
		const label = element('label', {
			attrs: { for: 'name' },
			children: [textNode('Name')],
		});
		const resolver = createTestResolver({
			labels: new Map([['name', [label]]]),
		});
		const result = computeAccessibleName(input, resolver);
		expect(result.name).toBe('Name');
		expect(result.source).toBe('label');
	});

	test('implicit label (ancestor)', () => {
		const input = element('input', {
			attrs: { type: 'text' },
		});
		const label = element('label', {
			children: [textNode('Email: '), input],
		});
		// Set parent
		Object.defineProperty(input, 'parentElement', { value: label });

		const resolver = createTestResolver();
		const result = computeAccessibleName(input, resolver);
		expect(result.name).toBe('Email:');
		expect(result.source).toBe('label');
	});

	test('implicit label (ancestor) in the same tree', () => {
		const root = {};
		const input = element('input', {
			attrs: { type: 'text' },
		});
		const label = element('label', {
			children: [textNode('Email: '), input],
		});
		Object.defineProperty(input, 'parentElement', { value: label });
		Object.defineProperty(input, 'getRootNode', { value: () => root });
		Object.defineProperty(label, 'getRootNode', { value: () => root });

		const result = computeAccessibleName(input, createTestResolver());
		expect(result.name).toBe('Email:');
		expect(result.source).toBe('label');
	});

	test('implicit label (ancestor) in another tree is not the label', () => {
		const input = element('input', {
			attrs: { type: 'text' },
		});
		const label = element('label', {
			children: [textNode('Email: '), input],
		});
		Object.defineProperty(input, 'parentElement', { value: label });
		Object.defineProperty(input, 'getRootNode', { value: () => ({ content: true }) });
		Object.defineProperty(label, 'getRootNode', { value: () => ({ document: true }) });

		const result = computeAccessibleName(input, createTestResolver());
		expect(result.name).toBe('');
		expect(result.source).toBeNull();
	});

	test('multiple explicit labels', () => {
		const input = element('input', {
			attrs: { id: 'multi', type: 'text' },
		});
		const label1 = element('label', {
			attrs: { for: 'multi' },
			children: [textNode('First')],
		});
		const label2 = element('label', {
			attrs: { for: 'multi' },
			children: [textNode('Second')],
		});
		const resolver = createTestResolver({
			labels: new Map([['multi', [label1, label2]]]),
		});
		const result = computeAccessibleName(input, resolver);
		expect(result.name).toBe('First Second');
		expect(result.source).toBe('label');
	});

	test('label with nested elements', () => {
		const em = element('em', {
			children: [textNode('important')],
		});
		const input = element('input', {
			attrs: { id: 'nested', type: 'text' },
		});
		const label = element('label', {
			attrs: { for: 'nested' },
			children: [textNode('This is '), em],
		});
		const resolver = createTestResolver({
			labels: new Map([['nested', [label]]]),
			nameFromContent: new Set(['em']),
		});
		const result = computeAccessibleName(input, resolver);
		expect(result.name).toBe('This is important');
		expect(result.source).toBe('label');
	});

	test('no label returns null source', () => {
		const input = element('input', {
			attrs: { type: 'text' },
		});
		const resolver = createTestResolver();
		const result = computeAccessibleName(input, resolver);
		expect(result.name).toBe('');
		expect(result.source).toBeNull();
	});

	test('T4-3: explicit label and implicit label are concatenated', () => {
		const input = element('input', {
			attrs: { id: 'name', type: 'text' },
		});
		const implicitLabel = element('label', {
			children: [textNode('Implicit: '), input],
		});
		Object.defineProperty(input, 'parentElement', { value: implicitLabel });
		const explicitLabel = element('label', {
			attrs: { for: 'name' },
			children: [textNode('Explicit')],
		});
		const resolver = createTestResolver({
			labels: new Map([['name', [explicitLabel]]]),
		});
		const result = computeAccessibleName(input, resolver);
		// Both explicit (for=id) and implicit (ancestor) labels are associated. This resolver does not tell their
		// tree order (`getLabels`), so the explicit ones come first
		expect(result.name).toBe('Explicit Implicit:');
		expect(result.source).toBe('label');
	});

	test('ancestor labels are concatenated from the outermost one', () => {
		const input = createJSDOMElement('<label>outer <label>inner <input></label></label>', 'input');
		const inner = input.parentElement!;
		expect(findAncestorLabels(input as never)).toStrictEqual([inner.parentElement, inner]);
	});

	test('an element of another namespace is not the labeled control', () => {
		const input = createJSDOMElement('<label>a<svg><button></button></svg><input></label>', 'input');
		expect(findAncestorLabels(input as never)).toStrictEqual([input.closest('label')]);
	});
});
