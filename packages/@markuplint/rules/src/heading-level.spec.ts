import { createTestDocument, createTestElement } from '@markuplint/ml-core';
import { ARIA_RECOMMENDED_VERSION } from '@markuplint/ml-spec';
import { markAttrAsDynamic } from '@markuplint/test-tools';
import { describe, expect, test } from 'vitest';

import {
	getAccessibilityHeadingLevel,
	getHtmlHeadingLevels,
	isHeadingForLandmarkLabel,
	isTopHeading,
} from './heading-level.js';

function el(html: string, selector?: string) {
	if (!selector) {
		return createTestElement(html);
	}
	const document = createTestDocument(html);
	const found = document.querySelector(selector);
	if (!found) {
		throw new TypeError(`No element for ${selector} in ${html}`);
	}
	return found;
}

describe('getHtmlHeadingLevels', () => {
	test('returns the native rank', () => {
		expect(getHtmlHeadingLevels(el('<h3></h3>'))).toStrictEqual([3]);
	});

	test('applies headingoffset', () => {
		expect(getHtmlHeadingLevels(el('<section headingoffset="1"><h1></h1></section>', 'h1'))).toStrictEqual([2]);
	});

	test('returns null for a non-heading', () => {
		expect(getHtmlHeadingLevels(el('<div role="heading" aria-level="1"></div>'))).toBeNull();
	});
});

describe('getAccessibilityHeadingLevel', () => {
	test('uses the tag rank for a native heading', () => {
		const node = el('<h1></h1>');
		expect(getAccessibilityHeadingLevel(node, node.ownerMLDocument.specs, ARIA_RECOMMENDED_VERSION)).toBe(1);
	});

	test('does not take headingoffset as an input', () => {
		const node = el('<section headingoffset="1"><h1></h1></section>', 'h1');
		expect(getAccessibilityHeadingLevel(node, node.ownerMLDocument.specs, ARIA_RECOMMENDED_VERSION)).toBe(1);
	});

	test('reads an explicit aria-level', () => {
		const node = el('<h1 aria-level="3"></h1>');
		expect(getAccessibilityHeadingLevel(node, node.ownerMLDocument.specs, ARIA_RECOMMENDED_VERSION)).toBe(3);
	});

	test('returns null for role=heading without a usable aria-level under ARIA 1.3', () => {
		const node = el('<div role="heading"></div>');
		expect(getAccessibilityHeadingLevel(node, node.ownerMLDocument.specs, ARIA_RECOMMENDED_VERSION)).toBeNull();
	});

	test('returns null when the role is not heading', () => {
		const node = el('<div></div>');
		expect(getAccessibilityHeadingLevel(node, node.ownerMLDocument.specs, ARIA_RECOMMENDED_VERSION)).toBeNull();
	});
});

describe('isTopHeading', () => {
	test('is true for a native h1', () => {
		const node = el('<h1></h1>');
		expect(isTopHeading(node, node.ownerMLDocument.specs, ARIA_RECOMMENDED_VERSION)).toBe(true);
	});

	test('is true for an offset h1 via accessibility level 1', () => {
		const node = el('<section headingoffset="1"><h1></h1></section>', 'h1');
		expect(isTopHeading(node, node.ownerMLDocument.specs, ARIA_RECOMMENDED_VERSION)).toBe(true);
	});

	test('is true for role=heading aria-level=1', () => {
		const node = el('<div role="heading" aria-level="1"></div>');
		expect(isTopHeading(node, node.ownerMLDocument.specs, ARIA_RECOMMENDED_VERSION)).toBe(true);
	});

	test('is false for role=heading without aria-level', () => {
		const node = el('<div role="heading"></div>');
		expect(isTopHeading(node, node.ownerMLDocument.specs, ARIA_RECOMMENDED_VERSION)).toBe(false);
	});

	test('is false for an h1 with role=presentation', () => {
		const node = el('<h1 role="presentation"></h1>');
		expect(isTopHeading(node, node.ownerMLDocument.specs, ARIA_RECOMMENDED_VERSION)).toBe(false);
	});

	test('is true for a pretender as=h1 via the HTML level path', () => {
		const node = el('<x-h1 as="h1"></x-h1>');
		expect(getHtmlHeadingLevels(node)).toStrictEqual([1]);
		expect(isTopHeading(node, node.ownerMLDocument.specs, ARIA_RECOMMENDED_VERSION)).toBe(true);
	});

	test('is null for an h1 whose HTML level may be 1 and whose accessibility level is not', () => {
		const node = el(
			'<section headingoffset="1"><div headingreset="c"><h1 aria-level="2"></h1></div></section>',
			'h1',
		);
		markAttrAsDynamic(node.parentElement!, 'headingreset');
		expect(getHtmlHeadingLevels(node)).toStrictEqual([1, 2]);
		expect(isTopHeading(node, node.ownerMLDocument.specs, ARIA_RECOMMENDED_VERSION)).toBeNull();
	});

	test('is false for an h1 with role=presentation whose HTML level may be 1', () => {
		const node = el(
			'<section headingoffset="1"><div headingreset="c"><h1 role="presentation" aria-level="2"></h1></div></section>',
			'h1',
		);
		markAttrAsDynamic(node.parentElement!, 'headingreset');
		expect(isTopHeading(node, node.ownerMLDocument.specs, ARIA_RECOMMENDED_VERSION)).toBe(false);
	});
});

describe('isHeadingForLandmarkLabel', () => {
	test('is true for h2', () => {
		const node = el('<h2></h2>');
		expect(isHeadingForLandmarkLabel(node, node.ownerMLDocument.specs, ARIA_RECOMMENDED_VERSION)).toBe(true);
	});

	test('is true for role=heading', () => {
		const node = el('<div role="heading" aria-level="3"></div>');
		expect(isHeadingForLandmarkLabel(node, node.ownerMLDocument.specs, ARIA_RECOMMENDED_VERSION)).toBe(true);
	});

	test('is false for a plain div', () => {
		const node = el('<div></div>');
		expect(isHeadingForLandmarkLabel(node, node.ownerMLDocument.specs, ARIA_RECOMMENDED_VERSION)).toBe(false);
	});

	test('is false for an h2 with role=presentation', () => {
		const node = el('<h2 role="presentation"></h2>');
		expect(isHeadingForLandmarkLabel(node, node.ownerMLDocument.specs, ARIA_RECOMMENDED_VERSION)).toBe(false);
	});
});
