import { describe, expect, test } from 'vitest';

import { parser } from './parser.js';

function targetsOf(template: string) {
	return parser
		.parse(`<template>${template}</template>`)
		.nodeList.flatMap(node =>
			node.type === 'starttag' ? [[node.nodeName, node.slotTarget, node.childrenSlotTarget]] : [],
		);
}

describe('The slot that a component passes its children to by its own v-slot', () => {
	test.each([
		['v-slot', '<List v-slot></List>', 'default'],
		['v-slot with the props of the slot', '<List v-slot="{ a }"></List>', 'default'],
		['#default', '<List #default></List>', 'default'],
		['v-slot:item', '<List v-slot:item></List>', 'item'],
		['#item', '<List #item="{ a }"></List>', 'item'],
		['#[name]', '<List #[name]></List>', null],
		['#headerText, whose case is that of the slot', '<List #headerText></List>', 'headerText'],
		['#item.fullName, as a slot has no modifiers', '<List #item.fullName="{ a }"></List>', 'item.fullName'],
		['#[name].b', '<List #[name].b></List>', null],
		['v-slot:header-text', '<List v-slot:header-text></List>', 'header-text'],
	])('%s', (_, template, target) => {
		expect(targetsOf(template)).toStrictEqual([['List', undefined, target]]);
	});

	test('a component without v-slot has no target', () => {
		expect(targetsOf('<List v-if="a"></List>')).toStrictEqual([['List', undefined, undefined]]);
	});

	test('a template passes its children to the slot of the component that it is in, and has none itself', () => {
		expect(targetsOf('<List><template #item><p></p></template></List>')).toStrictEqual([
			['List', undefined, undefined],
			['template', 'item', undefined],
			['p', undefined, undefined],
		]);
	});

	test('the name of the slot keeps its case on a template', () => {
		expect(targetsOf('<List><template #headerText></template></List>')).toStrictEqual([
			['List', undefined, undefined],
			['template', 'headerText', undefined],
		]);
	});

	test('slot is an ordinary attribute', () => {
		expect(targetsOf('<List><p slot="item"></p></List>')).toStrictEqual([
			['List', undefined, undefined],
			['p', undefined, undefined],
		]);
	});
});
