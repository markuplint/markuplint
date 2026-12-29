import type { ScannedIdentity } from './compose-identity.js';
import type { NamedPlace } from './contents.js';
import type { Identity } from './types.js';

import { describe, test, expect } from 'vitest';

import { composeIdentity, isElementUnknown, toPretended } from './compose-identity.js';
import { dependencyMapper } from './dependency-mapper.js';

describe('composeIdentity', () => {
	describe('the outer component says nothing about its children', () => {
		test('a bare element name gives the inner one as it is', () => {
			expect(composeIdentity('Pic', { element: 'picture', slots: true })).toStrictEqual({
				element: 'picture',
				slots: true,
			});
		});
	});

	describe('components that render their children in two places, each in the next', () => {
		const twice = (element: string) => ({
			element,
			slots: true as const,
			contents: [{ slot: true as const }, { element: 'b' }, { slot: true as const }],
		});

		test('the children are in all of the places of a short chain', () => {
			const composed = composeIdentity(twice('B'), twice('div'));
			expect(composed).toStrictEqual({
				element: 'div',
				slots: true,
				contents: [
					{ slot: true },
					{ element: 'b' },
					{ slot: true },
					{ element: 'b' },
					{ slot: true },
					{ element: 'b' },
					{ slot: true },
				],
			});
		});

		test('those of a long chain are in some of the places, and the others are not told', () => {
			let composed: Identity = twice('X');
			for (let i = 0; i < 40; i++) {
				composed = composeIdentity(composed, twice('X'));
			}
			const { slots, contents = [] } = composed as Exclude<Identity, string>;
			expect(slots).toBe(true);
			expect(contents[0]).toStrictEqual({ slot: true });
			expect(contents.at(-1)).toStrictEqual({ dynamic: true });
			expect(contents.length).toBeLessThan(5000);
		});

		test('what is passed to named slots grows no more', () => {
			const place = (slotName: string): NamedPlace => ({ dynamic: true, slotName });
			const link = (): ScannedIdentity => ({
				...twice('X'),
				contents: [{ slot: true }, place('a')],
				passed: new Map([['a', [{ slot: true }, place('a')]]]),
			});
			let composed: Identity = link();
			for (let i = 0; i < 40; i++) {
				composed = composeIdentity(composed, link());
			}
			expect((composed as Exclude<Identity, string>).contents!.length).toBeLessThan(50_000);
		});
	});

	describe('the inner component does not render its children', () => {
		test('the inner one is the result, whatever the outer component hands over', () => {
			expect(
				composeIdentity(
					{ element: 'Icon', slots: null, contents: [{ element: 'span' }] },
					{ element: 'svg', slots: null },
				),
			).toStrictEqual({ element: 'svg', slots: null });
		});
	});

	describe('the outer component never renders its children (slots: null)', () => {
		test('what it hands over takes the place of the slot of the inner one', () => {
			const outer = {
				element: 'Pic',
				slots: null,
				contents: [{ element: 'img', attrs: [{ name: 'alt', value: 'Example' }] }],
			} as const;

			expect(composeIdentity(outer, { element: 'picture', slots: true })).toStrictEqual({
				element: 'picture',
				slots: null,
				contents: [{ element: 'img', attrs: [{ name: 'alt', value: 'Example' }] }],
			});
		});

		test('it is placed where the inner one puts its slot among static contents', () => {
			expect(
				composeIdentity(
					{ element: 'Pic', slots: null, contents: [{ element: 'img' }] },
					{ element: 'picture', slots: true, contents: [{ element: 'source' }, { slot: true }] },
				),
			).toStrictEqual({
				element: 'picture',
				slots: null,
				contents: [{ element: 'source' }, { element: 'img' }],
			});
		});

		test('an inner wrapper takes it, and what surrounds the wrapper is unknown', () => {
			expect(
				composeIdentity(
					{ element: 'List', slots: null, contents: [{ element: 'li' }] },
					{ element: 'div', slots: [{ element: 'ul' }] },
				),
			).toStrictEqual({ element: 'div', slots: null, contents: [{ dynamic: true }] });
		});
	});

	describe('the outer component renders its children among what it hands over (slots: true)', () => {
		test('its slot position is the slot position of the inner one', () => {
			expect(
				composeIdentity(
					{ element: 'Pic', slots: true, contents: [{ slot: true }, { element: 'img' }] },
					{ element: 'picture', slots: true },
				),
			).toStrictEqual({
				element: 'picture',
				slots: true,
				contents: [{ slot: true }, { element: 'img' }],
			});
		});

		test('passing the children through leaves the inner one unchanged', () => {
			expect(
				composeIdentity({ element: 'Base', slots: true }, { element: 'details', slots: true }),
			).toStrictEqual({
				element: 'details',
				slots: true,
			});
			expect(
				composeIdentity(
					{ element: 'Base', slots: true },
					{ element: 'details', slots: true, contents: [{ dynamic: true }, { slot: true }] },
				),
			).toStrictEqual({
				element: 'details',
				slots: true,
				contents: [{ dynamic: true }, { slot: true }],
			});
		});

		test('what it hands over goes into the wrapper of the inner one', () => {
			expect(
				composeIdentity(
					{ element: 'Tabs', slots: true, contents: [{ element: 'li' }, { slot: true }] },
					{ element: 'div', slots: [{ element: 'ul', attrs: [{ name: 'role', value: 'tablist' }] }] },
				),
			).toStrictEqual({
				element: 'div',
				slots: [
					{
						element: 'ul',
						attrs: [{ name: 'role', value: 'tablist' }],
						contents: [{ element: 'li' }, { slot: true }],
					},
				],
			});
		});
	});

	describe('the outer component renders its children in a wrapper (slots: [...])', () => {
		test('the wrapper of the outer one is the result', () => {
			expect(
				composeIdentity(
					{ element: 'Card', slots: [{ element: 'p' }] },
					{ element: 'div', slots: true, contents: [{ element: 'h2' }, { slot: true }] },
				),
			).toStrictEqual({ element: 'div', slots: [{ element: 'p' }] });
		});
	});

	describe('the inner component is only an element name', () => {
		test('an outer component that never renders its children gives the inner element its contents', () => {
			expect(
				composeIdentity({ element: 'Pic', slots: null, contents: [{ element: 'img' }] }, 'picture'),
			).toStrictEqual({ element: 'picture', slots: null, contents: [{ element: 'img' }] });
		});

		test('an outer component that renders its children keeps the default slot implicit', () => {
			expect(
				composeIdentity(
					{ element: 'Pic', slots: true, contents: [{ slot: true }, { element: 'img' }] },
					'picture',
				),
			).toStrictEqual({ element: 'picture', contents: [{ slot: true }, { element: 'img' }] });
		});

		test('an outer component that renders its children and hands over nothing else gives the name only', () => {
			expect(composeIdentity({ element: 'Base', slots: true }, 'details')).toBe('details');
		});
	});

	describe('what the outer component hands over is not described', () => {
		test('slots: null without contents hands over nothing', () => {
			expect(composeIdentity({ element: 'Base', slots: null }, { element: 'div', slots: true })).toStrictEqual({
				element: 'div',
				slots: null,
			});
		});

		test('the wrapper of the outer component wins over the wrapper of the inner one', () => {
			expect(
				composeIdentity(
					{ element: 'Card', slots: [{ element: 'p' }] },
					{ element: 'div', slots: [{ element: 'ul' }] },
				),
			).toStrictEqual({ element: 'div', slots: [{ element: 'p' }] });
		});

		test('the attributes of the outer component are not composed', () => {
			expect(
				composeIdentity(
					{
						element: 'Pic',
						attrs: [{ name: 'class', value: 'outer' }],
						slots: null,
						contents: [{ element: 'img' }],
					},
					{ element: 'picture', attrs: [{ name: 'id', value: 'inner' }], slots: true },
				),
			).toStrictEqual({
				element: 'picture',
				attrs: [{ name: 'id', value: 'inner' }],
				slots: null,
				contents: [{ element: 'img' }],
			});
		});
	});

	describe('attributes the outer component writes on the inner one', () => {
		test('they are added when the inner component spreads its props', () => {
			expect(
				composeIdentity(
					{ element: 'Base', attrs: [{ name: 'type', value: 'submit' }], slots: true },
					{ element: 'button', slots: true, inheritAttrs: true },
				),
			).toStrictEqual({ element: 'button', attrs: [{ name: 'type', value: 'submit' }], slots: true });
		});

		test('they are dropped when the inner component does not spread its props', () => {
			expect(
				composeIdentity(
					{ element: 'Base', attrs: [{ name: 'variant', value: 'primary' }], slots: true },
					{ element: 'button', slots: true },
				),
			).toStrictEqual({ element: 'button', slots: true });
		});

		test('the same name with the same value stays as it is', () => {
			expect(
				composeIdentity(
					{ element: 'Base', attrs: [{ name: 'type', value: 'button' }], slots: true },
					{ element: 'button', attrs: [{ name: 'type', value: 'button' }], slots: true, inheritAttrs: true },
				),
			).toStrictEqual({ element: 'button', attrs: [{ name: 'type', value: 'button' }], slots: true });
		});

		test('the same name with a different value is dynamic, as which one wins depends on the position of the spread', () => {
			expect(
				composeIdentity(
					{ element: 'Base', attrs: [{ name: 'type', value: 'submit' }], slots: true },
					{ element: 'button', attrs: [{ name: 'type', value: 'button' }], slots: true, inheritAttrs: true },
				),
			).toStrictEqual({ element: 'button', attrs: [{ name: 'type', value: { dynamic: true } }], slots: true });
		});

		test('an attribute that only the outer component writes is added after those of the inner one', () => {
			expect(
				composeIdentity(
					{ element: 'Base', attrs: [{ name: 'id', value: 'a' }], slots: true },
					{ element: 'button', attrs: [{ name: 'type', value: 'button' }], slots: true, inheritAttrs: true },
				),
			).toStrictEqual({
				element: 'button',
				attrs: [
					{ name: 'type', value: 'button' },
					{ name: 'id', value: 'a' },
				],
				slots: true,
			});
		});

		test('they are added even when the inner component does not render its children', () => {
			expect(
				composeIdentity(
					{ element: 'Base', attrs: [{ name: 'alt', value: 'x' }], slots: true },
					{ element: 'img', slots: null, inheritAttrs: true },
				),
			).toStrictEqual({ element: 'img', attrs: [{ name: 'alt', value: 'x' }], slots: null });
		});
	});

	describe('the same attribute written in different ways', () => {
		test('names that differ only in case are one attribute', () => {
			expect(
				composeIdentity(
					{ element: 'Base', attrs: [{ name: 'tabIndex', value: '0' }], slots: true },
					{ element: 'button', attrs: [{ name: 'tabindex', value: '-1' }], slots: true, inheritAttrs: true },
				),
			).toStrictEqual({
				element: 'button',
				attrs: [{ name: 'tabindex', value: { dynamic: true } }],
				slots: true,
			});
		});

		test('values that say the same thing agree whatever the order of their keys', () => {
			expect(
				composeIdentity(
					{
						element: 'Base',
						attrs: [{ name: 'aria-label', value: { omitIfMissing: true, fromAttr: 'text' } }],
						slots: true,
					},
					{
						element: 'button',
						attrs: [{ name: 'aria-label', value: { fromAttr: 'text', omitIfMissing: true } }],
						slots: true,
						inheritAttrs: true,
					},
				),
			).toStrictEqual({
				element: 'button',
				attrs: [{ name: 'aria-label', value: { fromAttr: 'text', omitIfMissing: true } }],
				slots: true,
			});
		});
	});

	describe('inheritAttrs', () => {
		test('it holds when both components spread their props', () => {
			expect(
				composeIdentity(
					{ element: 'Base', slots: true, inheritAttrs: true },
					{ element: 'button', slots: true, inheritAttrs: true },
				),
			).toStrictEqual({ element: 'button', slots: true, inheritAttrs: true });
		});

		test('it does not when only the inner component spreads', () => {
			expect(
				composeIdentity(
					{ element: 'Base', slots: true },
					{ element: 'button', slots: true, inheritAttrs: true },
				),
			).toStrictEqual({ element: 'button', slots: true });
		});

		test('it does not when only the outer component spreads', () => {
			expect(
				composeIdentity(
					{ element: 'Base', slots: true, inheritAttrs: true },
					{ element: 'button', slots: true },
				),
			).toStrictEqual({ element: 'button', slots: true });
		});

		test('a bare element name of the outer component spreads nothing', () => {
			expect(composeIdentity('Base', { element: 'button', slots: true, inheritAttrs: true })).toStrictEqual({
				element: 'button',
				slots: true,
			});
		});
	});

	test('a slot cannot tell which props are left out: what is written on it is not told', () => {
		const li = {
			element: 'li',
			inheritAttrs: true,
			omitInheritedAttrs: ['x'],
			contents: [{ slot: true }],
		} as const;
		const inner = { element: 'ul', slots: [{ element: 'li', dynamicAttrs: true }], contents: [li] } as const;
		const composed = composeIdentity({ element: 'W', slots: true, inheritAttrs: true }, inner);
		expect(composed).toMatchObject({ slots: [{ element: 'li', dynamicAttrs: true }] });
	});

	describe('attributes that are not told (dynamicAttrs)', () => {
		const inner = (as: Omit<Exclude<Identity, string>, 'element'>): Identity => ({
			element: 'a',
			slots: true,
			...as,
		});
		const outer: Identity = { element: 'Inner', slots: true, dynamicAttrs: true };

		test('those of the inner component stay', () => {
			expect(composeIdentity('Inner', inner({ dynamicAttrs: true }))).toStrictEqual(
				inner({ dynamicAttrs: true }),
			);
		});

		test('those that the outer component writes are on the element that takes the props', () => {
			expect(composeIdentity(outer, inner({ inheritAttrs: true }))).toStrictEqual(inner({ dynamicAttrs: true }));
		});

		test('those that the outer component writes can be the prop that an attribute takes', () => {
			const attrs = [{ name: 'href', value: { fromAttr: 'to', omitIfMissing: true } }] as const;
			expect(composeIdentity(outer, inner({ attrs }))).toStrictEqual(inner({ dynamicAttrs: true }));
		});

		test('an attribute that is there without the prop has a value that is not known', () => {
			const attrs = [{ name: 'href', value: { fromAttr: 'to' } }];
			expect(composeIdentity(outer, inner({ attrs }))).toStrictEqual(
				inner({ attrs: [{ name: 'href', value: { dynamic: true } }], dynamicAttrs: true }),
			);
		});

		test('those that the outer component writes do not reach an element that takes no props', () => {
			const attrs = [{ name: 'href', value: '/' }];
			expect(composeIdentity(outer, inner({ attrs }))).toStrictEqual(inner({ attrs }));
		});

		test('the attributes that the outer component writes beside them are there', () => {
			expect(
				composeIdentity({ ...outer, attrs: [{ name: 'href', value: '/' }] }, inner({ inheritAttrs: true })),
			).toStrictEqual(inner({ attrs: [{ name: 'href', value: '/' }], dynamicAttrs: true }));
		});

		test('they are on the elements of the contents and on the slots that take the props', () => {
			const link = { element: 'a', inheritAttrs: true, contents: [{ slot: true as const }] };
			expect(
				composeIdentity(outer, {
					element: 'li',
					slots: [{ element: 'a', inheritAttrs: true }],
					contents: [{ element: 'b' }, link],
				}),
			).toStrictEqual({
				element: 'li',
				slots: [{ element: 'a', dynamicAttrs: true }],
				contents: [{ element: 'b' }, { element: 'a', dynamicAttrs: true, contents: [{ slot: true }] }],
			});
		});
	});

	describe('an attribute that takes the value of a prop (fromAttr) of the inner component', () => {
		const inner = {
			element: 'button',
			attrs: [{ name: 'aria-label', value: { fromAttr: 'label', omitIfMissing: true as const } }],
			slots: true as const,
		};

		test('it takes the value that the outer component writes', () => {
			expect(
				composeIdentity({ element: 'Base', attrs: [{ name: 'label', value: 'Save' }], slots: true }, inner),
			).toStrictEqual({ element: 'button', attrs: [{ name: 'aria-label', value: 'Save' }], slots: true });
		});

		test('it is dynamic when the outer component writes an expression', () => {
			expect(
				composeIdentity(
					{ element: 'Base', attrs: [{ name: 'label', value: { dynamic: true } }], slots: true },
					inner,
				),
			).toStrictEqual({
				element: 'button',
				attrs: [{ name: 'aria-label', value: { dynamic: true } }],
				slots: true,
			});
		});

		test('it is dynamic when the outer component writes the attribute without a value', () => {
			expect(composeIdentity({ element: 'Base', attrs: [{ name: 'label' }], slots: true }, inner)).toStrictEqual({
				element: 'button',
				attrs: [{ name: 'aria-label', value: { dynamic: true } }],
				slots: true,
			});
		});

		test('it follows a prop of the outer component that the outer component forwards', () => {
			expect(
				composeIdentity(
					{
						element: 'Base',
						attrs: [{ name: 'label', value: { fromAttr: 'text', omitIfMissing: true } }],
						slots: true,
					},
					inner,
				),
			).toStrictEqual({
				element: 'button',
				attrs: [{ name: 'aria-label', value: { fromAttr: 'text', omitIfMissing: true } }],
				slots: true,
			});
		});

		test('it is dynamic when the outer component writes it and spreads its props too', () => {
			expect(
				composeIdentity(
					{
						element: 'Base',
						attrs: [{ name: 'label', value: 'Save' }],
						slots: true,
						inheritAttrs: true,
					},
					inner,
				),
			).toStrictEqual({
				element: 'button',
				attrs: [{ name: 'aria-label', value: { dynamic: true } }],
				slots: true,
			});
		});

		test('it is left as it is when the outer component spreads its props and does not write it', () => {
			expect(composeIdentity({ element: 'Base', slots: true, inheritAttrs: true }, inner)).toStrictEqual(inner);
		});

		test('it is omitted when the outer component neither writes it nor spreads its props', () => {
			expect(composeIdentity({ element: 'Base', slots: true }, inner)).toStrictEqual({
				element: 'button',
				slots: true,
			});
		});

		test('it is omitted when the outer component is only an element name', () => {
			expect(composeIdentity('Base', inner)).toStrictEqual({ element: 'button', slots: true });
		});

		test('it is an empty attribute without omitIfMissing when the outer component neither writes it nor spreads', () => {
			expect(
				composeIdentity(
					{ element: 'Base', slots: true },
					{
						element: 'button',
						attrs: [{ name: 'type', value: { fromAttr: 'kind' } }],
						slots: true,
					},
				),
			).toStrictEqual({ element: 'button', attrs: [{ name: 'type' }], slots: true });
		});

		test('it is resolved in the wrapper of a slot and in the contents too', () => {
			expect(
				composeIdentity(
					{ element: 'Base', attrs: [{ name: 'label', value: 'Save' }], slots: true },
					{
						element: 'div',
						slots: [
							{
								element: 'span',
								attrs: [{ name: 'title', value: { fromAttr: 'label', omitIfMissing: true } }],
								contents: [
									{
										element: 'i',
										attrs: [
											{ name: 'aria-label', value: { fromAttr: 'label', omitIfMissing: true } },
										],
									},
									{ slot: true },
								],
							},
						],
					},
				),
			).toStrictEqual({
				element: 'div',
				slots: [
					{
						element: 'span',
						attrs: [{ name: 'title', value: 'Save' }],
						contents: [{ element: 'i', attrs: [{ name: 'aria-label', value: 'Save' }] }, { slot: true }],
					},
				],
			});
		});

		test('it is resolved in the contents of the root too', () => {
			expect(
				composeIdentity(
					{ element: 'Base', slots: true },
					{
						element: 'div',
						slots: true,
						contents: [
							{
								element: 'i',
								attrs: [{ name: 'aria-label', value: { fromAttr: 'label', omitIfMissing: true } }],
							},
							{ slot: true },
						],
					},
				),
			).toStrictEqual({
				element: 'div',
				slots: true,
				contents: [{ element: 'i' }, { slot: true }],
			});
		});
	});

	describe('both components tell the position of their slot in the tree of what they render', () => {
		const slot = { slot: true } as const;
		const heading = { element: 'h2', contents: [{ text: 'Title' }] } as const;
		const card = {
			element: 'Box',
			slots: [{ element: 'p' }],
			contents: [heading, { element: 'p', contents: [slot] }],
		} as const;
		const box = {
			element: 'div',
			slots: [{ element: 'section', contents: [{ element: 'i', contents: [] }, slot] }],
			contents: [{ element: 'section', contents: [{ element: 'i', contents: [] }, slot] }],
		} as const;

		test('what the outer one renders is in the element that wraps the slot of the inner one', () => {
			expect(composeIdentity(card, box)).toStrictEqual({
				element: 'div',
				slots: [{ element: 'p' }],
				contents: [
					{
						element: 'section',
						contents: [{ element: 'i', contents: [] }, heading, { element: 'p', contents: [slot] }],
					},
				],
			});
		});

		test('the inner one that renders its children in the outermost element has what it renders around them', () => {
			expect(
				composeIdentity(card, {
					element: 'div',
					slots: true,
					contents: [{ element: 'i', contents: [] }, slot],
				}),
			).toStrictEqual({
				element: 'div',
				slots: [{ element: 'p' }],
				contents: [{ element: 'i', contents: [] }, heading, { element: 'p', contents: [slot] }],
			});
			expect(composeIdentity(card, 'div')).toStrictEqual({ ...card, element: 'div' });
		});

		test('the outer one that never renders its children gives the inner one its own', () => {
			expect(composeIdentity({ element: 'Box', slots: null, contents: [heading] }, box)).toStrictEqual({
				element: 'div',
				slots: null,
				contents: [{ element: 'section', contents: [{ element: 'i', contents: [] }, heading] }],
			});
			expect(composeIdentity({ element: 'Box', slots: null }, box)).toStrictEqual({
				element: 'div',
				slots: null,
				contents: [{ element: 'section', contents: [{ element: 'i', contents: [] }] }],
			});
		});

		test('the outer one that gives its children to the inner one has the slot of the inner one', () => {
			expect(composeIdentity({ element: 'Box', slots: true }, box)).toStrictEqual(box);
			expect(composeIdentity({ element: 'Box' }, box)).toStrictEqual(box);
			expect(
				composeIdentity({ element: 'Box', slots: true, contents: [{ text: 'a' }, slot] }, box),
			).toStrictEqual({
				element: 'div',
				slots: [{ element: 'section', contents: [{ element: 'i', contents: [] }, { text: 'a' }, slot] }],
				contents: [{ element: 'section', contents: [{ element: 'i', contents: [] }, { text: 'a' }, slot] }],
			});
		});

		test('the texts of the two that are next to each other are one', () => {
			expect(
				composeIdentity(
					{ element: 'Box', slots: null, contents: [{ text: 'b' }] },
					{ element: 'p', slots: true, contents: [{ text: 'a' }, slot, { text: 'c' }] },
				),
			).toStrictEqual({ element: 'p', slots: null, contents: [{ text: 'abc' }] });
		});

		test('every position of the slot of the inner one has what the outer one gives it', () => {
			expect(
				composeIdentity(
					{ element: 'Box', slots: true, contents: [{ text: 'a' }, slot] },
					{
						element: 'div',
						slots: [
							{ element: 'div', contents: [slot, { element: 'p', optional: true, contents: [slot] }] },
							{ element: 'p' },
						],
						contents: [slot, { element: 'p', optional: true, contents: [slot] }],
					},
				),
			).toStrictEqual({
				element: 'div',
				slots: [
					{
						element: 'div',
						contents: [
							{ text: 'a' },
							slot,
							{ element: 'p', optional: true, contents: [{ text: 'a' }, slot] },
						],
					},
					{ element: 'p', contents: [{ text: 'a' }, slot] },
				],
				contents: [{ text: 'a' }, slot, { element: 'p', optional: true, contents: [{ text: 'a' }, slot] }],
			});
		});

		test('a prop that an element at any depth takes is what the outer one writes', () => {
			expect(
				composeIdentity(
					{ element: 'Box', attrs: [{ name: 'label', value: 'Save' }], slots: null },
					{
						element: 'button',
						slots: null,
						contents: [
							{
								element: 'span',
								contents: [
									{
										element: 'img',
										attrs: [{ name: 'alt', value: { fromAttr: 'label', omitIfMissing: true } }],
									},
								],
							},
						],
					},
				),
			).toStrictEqual({
				element: 'button',
				slots: null,
				contents: [
					{ element: 'span', contents: [{ element: 'img', attrs: [{ name: 'alt', value: 'Save' }] }] },
				],
			});
		});

		test('an element that the inner one spreads its props on has the attributes that the outer one writes', () => {
			const field = {
				element: 'div',
				slots: null,
				contents: [
					{
						element: 'input',
						attrs: [{ name: 'type', value: 'text' }],
						inheritAttrs: true,
						omitInheritedAttrs: ['label'],
					},
				],
			} as const;
			const attrs = [
				{ name: 'type', value: 'checkbox' },
				{ name: 'label', value: 'a' },
				{ name: 'id', value: 'b' },
			];
			const composed = {
				element: 'input',
				attrs: [
					{ name: 'type', value: { dynamic: true } },
					{ name: 'id', value: 'b' },
				],
			};

			expect(composeIdentity({ element: 'Field', attrs, slots: null }, field)).toStrictEqual({
				element: 'div',
				slots: null,
				contents: [composed],
			});
			expect(
				composeIdentity(
					{ element: 'Field', attrs, slots: null, inheritAttrs: true, omitInheritedAttrs: ['a'] },
					field,
				),
			).toStrictEqual({
				element: 'div',
				slots: null,
				contents: [{ ...composed, inheritAttrs: true, omitInheritedAttrs: ['a', 'label'] }],
			});
		});

		test('an element whose attributes are not all known stays so', () => {
			const inner = { element: 'p', slots: null, contents: [{ element: 'img', dynamicAttrs: true }] } as const;
			expect(composeIdentity({ element: 'Box', slots: null }, inner)).toStrictEqual(inner);
		});

		test('the namespace of the wrapper is by the integration points of the language', () => {
			const outer = {
				element: 'Icon',
				slots: [{ element: 'b' }],
				contents: [{ element: 'b', contents: [slot] }],
			};
			const inner = {
				element: 'svg',
				slots: [{ element: 'desc', namespace: 'svg' }],
				contents: [{ element: 'desc', contents: [slot] }],
			} as const;
			const contents = [{ element: 'desc', contents: [{ element: 'b', contents: [slot] }] }];

			expect(composeIdentity(outer, inner)).toStrictEqual({
				element: 'svg',
				slots: [{ element: 'b', namespace: 'html' }],
				contents,
			});
			expect(composeIdentity(outer, inner, { integrationPoints: 'foreign-object' })).toStrictEqual({
				element: 'svg',
				slots: [{ element: 'b', namespace: 'svg' }],
				contents,
			});
		});
	});

	describe('the named slots of the inner component', () => {
		const items: NamedPlace = { dynamic: true, slotName: 'items' };
		const inner: ScannedIdentity = {
			element: 'div',
			slots: true,
			contents: [{ element: 'ul', contents: [items] }, { slot: true }],
		};

		test('what the outer one passes to one is where that slot is', () => {
			const outer: ScannedIdentity = {
				element: 'List',
				slots: null,
				passed: new Map([['items', [{ element: 'li', contents: [{ slot: true }] }]]]),
			};
			expect(composeIdentity(outer, inner)).toStrictEqual({
				element: 'div',
				slots: [{ element: 'li' }],
				contents: [{ element: 'ul', contents: [{ element: 'li', contents: [{ slot: true }] }] }],
			});
		});

		test('one that nothing is passed to is not known', () => {
			const outer: ScannedIdentity = {
				element: 'List',
				slots: true,
				passed: new Map([['other', [{ text: 'a' }]]]),
			};
			expect(composeIdentity(outer, inner)).toStrictEqual({
				element: 'div',
				slots: true,
				contents: [{ element: 'ul', contents: [{ dynamic: true }] }, { slot: true }],
			});
		});

		test('what is passed to one is rendered though the inner one does not render its children', () => {
			const outer: ScannedIdentity = {
				element: 'List',
				slots: true,
				passed: new Map([['items', [{ text: 'a' }]]]),
			};
			expect(
				composeIdentity(outer, { element: 'ul', slots: null, contents: [items] } as ScannedIdentity),
			).toStrictEqual({ element: 'ul', slots: null, contents: [{ text: 'a' }] });
		});

		test('a slot of the outer one that is passed to one of the inner one stays a named slot', () => {
			const outer: ScannedIdentity = { element: 'List', slots: null, passed: new Map([['items', [items]]]) };
			expect(composeIdentity(outer, inner)).toStrictEqual({
				element: 'div',
				slots: null,
				contents: [{ element: 'ul', contents: [items] }],
			});
		});

		test('what the inner one passes to its own root takes what the outer one gives it', () => {
			const outer: ScannedIdentity = { element: 'List', slots: true, contents: [{ text: 'a' }, { slot: true }] };
			const passing: ScannedIdentity = {
				element: 'Base',
				slots: null,
				passed: new Map([['items', [{ element: 'li', contents: [{ slot: true }] }]]]),
			};
			expect(composeIdentity(outer, passing)).toStrictEqual({
				element: 'Base',
				slots: null,
				passed: new Map([['items', [{ element: 'li', contents: [{ text: 'a' }, { slot: true }] }]]]),
			});
		});
	});

	describe('toPretended: what a pretender has no place for', () => {
		test('the place of a named slot has no name', () => {
			const identity: ScannedIdentity = {
				element: 'ul',
				slots: null,
				contents: [{ element: 'li', contents: [{ dynamic: true, slotName: 'a' } as NamedPlace] }],
			};
			expect(toPretended(identity, 'html')).toStrictEqual({
				element: 'ul',
				slots: null,
				contents: [{ element: 'li', contents: [{ dynamic: true }] }],
			});
		});

		test('what is passed to a slot of a root that is not described is left out when it does not hold the children', () => {
			const identity: ScannedIdentity = {
				element: 'List',
				slots: true,
				passed: new Map([['a', [{ text: 'b' }]]]),
			};
			expect(toPretended(identity, 'html')).toStrictEqual({ element: 'List', slots: true });
		});

		test('one that holds the children is somewhere in the root, beside the children of the root itself', () => {
			const identity: ScannedIdentity = {
				element: 'List',
				slots: true,
				passed: new Map([['a', [{ element: 'li', contents: [{ slot: true }] }]]]),
			};
			expect(toPretended(identity, 'html')).toStrictEqual({
				element: 'List',
				slots: [{ element: 'List' }, { element: 'li' }],
				contents: [{ dynamic: true }, { slot: true }, { element: 'li', contents: [{ slot: true }] }],
			});
		});

		test('a bare name is as it is', () => {
			expect(toPretended('ul', 'html')).toBe('ul');
		});
	});

	describe('through dependencyMapper', () => {
		test('a cycle ends with the identity of the component it came back to, composed no further', () => {
			const [a] = dependencyMapper(
				new Map([
					['A', ['A', { element: 'B', slots: true, contents: [{ slot: true }, { element: 'img' }] }]],
					['B', ['B', { element: 'A', slots: true }]],
				]),
			);

			expect(a).toStrictEqual({
				selector: 'A',
				_via: ['B', '...[Recursive]'],
				as: { element: 'B', slots: true, contents: [{ slot: true }, { element: 'img' }] },
			});
		});

		test('a chain that enters a cycle also ends with the identity of the component it came back to', () => {
			const result = dependencyMapper(
				new Map([
					['X', ['X', { element: 'A', slots: null, contents: [{ element: 'img' }] }]],
					['A', ['A', { element: 'B', slots: true }]],
					['B', ['B', { element: 'A', slots: true }]],
				]),
			);

			expect(result.find(pretender => pretender.selector === 'X')).toStrictEqual({
				selector: 'X',
				_via: ['A', 'B', '...[Recursive]'],
				as: { element: 'B', slots: true },
			});
		});

		test('components that render each other terminate and report the recursion', () => {
			const result = dependencyMapper(
				new Map([
					['A', ['A', { element: 'B', slots: null, contents: [{ element: 'img' }] }]],
					['B', ['B', { element: 'A', slots: true }]],
				]),
			);

			expect(result.map(pretender => pretender.selector)).toStrictEqual(['A', 'B']);
			expect(result.map(pretender => (pretender as { _via?: readonly string[] })._via?.at(-1))).toStrictEqual([
				'...[Recursive]',
				'...[Recursive]',
			]);
		});

		test('Hero -> Pic: the img that Hero always renders is in the contents', () => {
			const img = { element: 'img', attrs: [{ name: 'alt', value: 'Example' }] };

			expect(
				dependencyMapper(
					new Map([
						['Pic', ['Pic', { element: 'picture', slots: true }]],
						['Hero', ['Hero', { element: 'Pic', slots: null, contents: [img] }]],
					]),
				),
			).toStrictEqual([
				{
					selector: 'Hero',
					_via: ['Pic'],
					as: { element: 'picture', slots: null, contents: [img] },
				},
				{ selector: 'Pic', as: { element: 'picture', slots: true } },
			]);
		});

		test('Page -> Hero -> Pic: composes one hop at a time', () => {
			expect(
				dependencyMapper(
					new Map([
						['Pic', ['Pic', { element: 'picture', slots: true }]],
						[
							'Hero',
							['Hero', { element: 'Pic', slots: true, contents: [{ slot: true }, { element: 'img' }] }],
						],
						['Page', ['Page', { element: 'Hero', slots: null, contents: [{ element: 'source' }] }]],
					]),
				),
			).toStrictEqual([
				{
					selector: 'Hero',
					_via: ['Pic'],
					as: { element: 'picture', slots: true, contents: [{ slot: true }, { element: 'img' }] },
				},
				{
					selector: 'Page',
					_via: ['Hero', 'Pic'],
					as: { element: 'picture', slots: null, contents: [{ element: 'source' }, { element: 'img' }] },
				},
				{ selector: 'Pic', as: { element: 'picture', slots: true } },
			]);
		});
	});
});

describe('an inner component that renders the element that the usage site writes (`elementFromAttr`)', () => {
	const inner = {
		element: 'p',
		slots: true,
		elementFromAttr: 'as',
		inheritAttrs: true,
		omitInheritedAttrs: ['as', 'align'],
	} as const;

	test('the outer component writes the element: it is the element', () => {
		const outer = { element: 'Text', attrs: [{ name: 'as', value: 'h2' }] } as const;
		expect(composeIdentity(outer, inner)).toStrictEqual({ element: 'h2', slots: true });
		expect(isElementUnknown(outer, inner)).toBe(false);
	});

	test('the outer component writes the element beside something that is not told: it is not known', () => {
		const outer = { element: 'Text', attrs: [{ name: 'as', value: 'button' }], dynamicAttrs: true } as const;
		expect(isElementUnknown(outer, inner)).toBe(true);
		expect(isElementUnknown({ element: 'Text', dynamicAttrs: true }, inner)).toBe(false);
	});

	test('the outer component takes the element from one of its props: the prop tells it', () => {
		const outer = {
			element: 'Text',
			attrs: [{ name: 'as', value: { fromAttr: 'tag', omitIfMissing: true } }],
		} as const;
		expect(composeIdentity(outer, inner)).toStrictEqual({ element: 'p', slots: true, elementFromAttr: 'tag' });
		expect(isElementUnknown(outer, inner)).toBe(false);
	});

	test('the outer component spreads its props: the prop of the usage site tells it, and the omitted props are both', () => {
		const outer = { element: 'Text', inheritAttrs: true, omitInheritedAttrs: ['variant'] } as const;
		expect(composeIdentity(outer, inner)).toStrictEqual({
			element: 'p',
			slots: true,
			elementFromAttr: 'as',
			inheritAttrs: true,
			omitInheritedAttrs: ['variant', 'as', 'align'],
		});
	});

	test('the outer component takes the prop for itself: the usage site does not tell the element', () => {
		const outer = { element: 'Text', inheritAttrs: true, omitInheritedAttrs: ['as'] } as const;
		expect(composeIdentity(outer, inner)).toStrictEqual({
			element: 'p',
			slots: true,
			inheritAttrs: true,
			omitInheritedAttrs: ['as', 'align'],
		});
	});

	test('the outer component writes nothing and spreads nothing: the element is the default', () => {
		expect(composeIdentity({ element: 'Text' }, inner)).toStrictEqual({ element: 'p', slots: true });
		expect(composeIdentity('Text', inner)).toStrictEqual({ element: 'p', slots: true });
	});

	test('what the outer component writes that the inner one takes for itself is not an attribute of the element', () => {
		const outer = {
			element: 'Text',
			attrs: [
				{ name: 'align', value: 'center' },
				{ name: 'title', value: 'x' },
			],
		} as const;
		expect(composeIdentity(outer, inner)).toStrictEqual({
			element: 'p',
			slots: true,
			attrs: [{ name: 'title', value: 'x' }],
		});
	});

	test.each([
		['an expression', { name: 'as', value: { expression: 'tag' } }],
		['a value that is not known', { name: 'as', value: { dynamic: true } }],
		['a boolean', { name: 'as' }],
		['an empty string', { name: 'as', value: '' }],
	] as const)('the outer component writes %s: the element is not known', (_, attr) => {
		expect(isElementUnknown({ element: 'Text', attrs: [attr] }, inner)).toBe(true);
	});

	test('the outer component writes the prop beside a spread: which of them wins is not known', () => {
		const outer = { element: 'Text', attrs: [{ name: 'as', value: 'h2' }], inheritAttrs: true } as const;
		expect(isElementUnknown(outer, inner)).toBe(true);
	});

	test('an inner component that renders a fixed element has nothing unknown', () => {
		expect(
			isElementUnknown({ element: 'Text', attrs: [{ name: 'as', value: { dynamic: true } }] }, { element: 'p' }),
		).toBe(false);
		expect(isElementUnknown('Text', inner)).toBe(false);
	});

	test('through dependencyMapper: the chain stops at the component whose element is not known', () => {
		const result = dependencyMapper(
			new Map([
				['Heading', ['Heading', { element: 'Text', attrs: [{ name: 'as', value: { expression: 'level' } }] }]],
				['Text', ['Text', inner]],
			]),
		);
		expect(result.find(pretender => pretender.selector === 'Heading')?.as).toStrictEqual({
			element: 'Text',
			attrs: [{ name: 'as', value: { expression: 'level' } }],
		});
	});

	test('through dependencyMapper: the tag of a prop with no default is not the name of a component', () => {
		const noDefault = { element: 'Tag', slots: true, elementFromAttr: 'as', inheritAttrs: true } as const;
		const result = dependencyMapper(
			new Map([
				['Text', ['Text', noDefault]],
				['Tag', ['Tag', { element: 'img', slots: null }]],
			]),
		);
		expect(result.find(pretender => pretender.selector === 'Text')?.as).toStrictEqual(noDefault);
	});

	test('through dependencyMapper: the tag of a prop with no default that the outer component does not write is not the name of a component', () => {
		const noDefault = { element: 'Tag', slots: true, elementFromAttr: 'as' } as const;
		const result = dependencyMapper(
			new Map([
				['Box', ['Box', { element: 'Text', slots: true }]],
				['Text', ['Text', noDefault]],
				['Tag', ['Tag', { element: 'img', slots: null }]],
			]),
		);
		expect(result.find(pretender => pretender.selector === 'Box')?.as).toStrictEqual({
			element: 'Tag',
			slots: true,
		});
	});

	test('through dependencyMapper: a written element is the element of the wrapper', () => {
		const result = dependencyMapper(
			new Map([
				['Heading', ['Heading', { element: 'Text', attrs: [{ name: 'as', value: 'h2' }] }]],
				['Text', ['Text', inner]],
			]),
		);
		expect(result.find(pretender => pretender.selector === 'Heading')?.as).toStrictEqual({
			element: 'h2',
			slots: true,
		});
	});
});
