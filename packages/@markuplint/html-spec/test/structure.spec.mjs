import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { resolveNamespace, getAttrSpecsByNames } from '@markuplint/ml-spec';
import { glob } from '@markuplint/test-tools';
import Ajv from 'ajv';
import { parse } from 'jsonc-parser';
import { describe, test, expect } from 'vitest';

import { applyBCD, handWrittenExperimentalThatBCDHas, loadBCD } from '../generator/bcd.ts';
import { BCD_ATTRIBUTE_REVIEW } from '../generator/bcd-attribute-review.ts';
import { getGlobalAttrs } from '../generator/global-attrs.ts';
import { getElements } from '../generator/html-elements.ts';
import { getDefinitionCite } from '../generator/read-json.ts';
import htmlSpec from '../index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const require = createRequire(import.meta.url);

/**
 * The status flags that an attribute may carry in `index.json`: `obsolete` and the spec's `deprecated` are written
 * in the sources, the other flags are the sources' or BCD's (`generator/bcd.ts`).
 */
const STATUS_FLAGS = ['experimental', 'obsolete', 'deprecated', 'nonStandard'];

const schemas = {
	element: {
		$id: '@markuplint/ml-spec/schemas/element.schema.json',
		...require('../../ml-spec/schemas/element.schema.json'),
	},
	aria: {
		$id: '@markuplint/ml-spec/schemas/aria.schema.json',
		...require('../../ml-spec/schemas/aria.schema.json'),
	},
	contentModels: {
		$id: '@markuplint/ml-spec/schemas/content-models.schema.json',
		...require('../../ml-spec/schemas/content-models.schema.json'),
	},
	globalAttributes: {
		$id: '@markuplint/ml-spec/schemas/global-attributes.schema.json',
		...require('../../ml-spec/schemas/global-attributes.schema.json'),
	},
	attributes: {
		$id: '@markuplint/ml-spec/schemas/attributes.schema.json',
		...require('../../ml-spec/schemas/attributes.schema.json'),
	},
	types: {
		$id: '@markuplint/types/types.schema.json',
		...require('../../types/types.schema.json'),
	},
};

test('structure', () => {
	for (const el of htmlSpec.specs) {
		const { localName, namespaceURI } = resolveNamespace(el.name);
		try {
			getAttrSpecsByNames(localName, namespaceURI, htmlSpec);
		} catch {
			throw el;
		}
	}
});

/**
 * The data carries no prose: the weekly spec citation watch reads the specifications themselves, and what the W3C
 * documents say in their own words is not copied into the package (`generator/strip-prose.ts`).
 */
describe('index.json carries no prose', () => {
	const aria = htmlSpec.def['#aria'];

	test('no element has a description', () => {
		expect(htmlSpec.specs.filter(el => 'description' in el).map(el => el.name)).toStrictEqual([]);
	});

	test('no attribute of an element has a description', () => {
		const withDescription = htmlSpec.specs.flatMap(el =>
			Object.entries(el.attributes ?? {})
				.filter(([, attr]) => 'description' in attr)
				.map(([name]) => `${el.name}[${name}]`),
		);
		expect(withDescription).toStrictEqual([]);
	});

	test('no global attribute has a description', () => {
		const withDescription = Object.entries(htmlSpec.def['#globalAttrs']).flatMap(([category, attrs]) =>
			Object.entries(attrs)
				.filter(([, attr]) => 'description' in attr)
				.map(([name]) => `${category}[${name}]`),
		);
		expect(withDescription).toStrictEqual([]);
	});

	/**
	 * The keys of `attributes` and of a category of `#globalAttrs` are attribute names, and an attribute can be called
	 * `description`; everywhere else the key is a field of the data.
	 */
	test('no field called description or valueDescriptions is anywhere', () => {
		const found = [];
		const walk = (value, trail, isNameMap) => {
			if (Array.isArray(value)) {
				for (const [i, item] of value.entries()) {
					walk(item, `${trail}[${i}]`, false);
				}
			} else if (value && typeof value === 'object') {
				for (const [key, child] of Object.entries(value)) {
					if (!isNameMap && (key === 'description' || key === 'valueDescriptions')) {
						found.push(`${trail}.${key}`);
					}
					const childIsNameMap = key === 'attributes' || (trail === '$.def.#globalAttrs' && !isNameMap);
					walk(child, `${trail}.${key}`, childIsNameMap);
				}
			}
		};
		walk(htmlSpec, '$', false);
		expect(found).toStrictEqual([]);
	});

	test.each(['1.1', '1.2', '1.3'])(
		'ARIA %s: no role has a description and no property has valueDescriptions',
		version => {
			const roles = ['roles', 'graphicsRoles', 'dpubRoles'].flatMap(key => aria[version][key] ?? []);
			expect(roles.filter(role => 'description' in role).map(role => role.name)).toStrictEqual([]);
			expect(roles.length).toBeGreaterThan(0);
			expect(
				(aria[version].props ?? []).filter(prop => 'valueDescriptions' in prop).map(prop => prop.name),
			).toStrictEqual([]);
		},
	);
});

/**
 * The generator reads deprecation only from marker wording in the spec text
 * (`generator/utils.ts`), so a rewording upstream drops the flags without any
 * error. These are the roles and properties the specs list as deprecated.
 */
describe('deprecation flags scraped from the specs', () => {
	const aria = htmlSpec.def['#aria'];

	test.each(['1.2', '1.3'])('ARIA %s: directory is deprecated', version => {
		expect(aria[version].roles.find(role => role.name === 'directory')?.deprecated).toBe(true);
	});

	test.each(['1.1', '1.2', '1.3'])('ARIA %s: doc-biblioentry and doc-endnote are deprecated', version => {
		const deprecated = aria[version].dpubRoles.filter(role => role.deprecated).map(role => role.name);
		expect(deprecated).toStrictEqual(['doc-biblioentry', 'doc-endnote']);
	});

	test.each(['1.2', '1.3'])('ARIA %s: aria-errormessage is deprecated on the button role', version => {
		const button = aria[version].roles.find(role => role.name === 'button');
		expect(button?.ownedProperties?.find(prop => prop.name === 'aria-errormessage')?.deprecated).toBe(true);
	});

	test.each(['1.1', '1.2', '1.3'])('ARIA %s: no DPUB-ARIA role lists a property twice', version => {
		const duplicated = aria[version].dpubRoles.filter(role => {
			const names = (role.ownedProperties ?? []).map(prop => prop.name);
			return new Set(names).size !== names.length;
		});
		expect(duplicated.map(role => role.name)).toStrictEqual([]);
	});

	test.each(['1.2', '1.3'])('ARIA %s: doc-noteref takes the deprecated properties of link', version => {
		const noteref = aria[version].dpubRoles.find(role => role.name === 'doc-noteref');
		const deprecated = noteref?.ownedProperties?.filter(prop => prop.deprecated).map(prop => prop.name);
		expect(deprecated).toStrictEqual(['aria-errormessage', 'aria-invalid']);
	});
});

/**
 * What an element says about where it is defined comes from the sources: the `cite` of an element with
 * a source file is the section on the first line of that file, which the weekly spec citation watch reads, and the
 * categories and the tag omission are not written at all.
 */
describe('index.json carries what the sources own', () => {
	const sourceDir = path.resolve(__dirname, '..', 'src');

	/**
	 * @returns A map of the qualified name of an element to the URL on the first line of its source file
	 */
	async function readDefinitionCites() {
		const files = await glob('spec.*.jsonc', { cwd: sourceDir, absolute: true });
		// A pattern that matches nothing checks nothing and passes: the source files are in `src/`.
		expect(files.length).toBeGreaterThan(0);
		const cites = new Map();
		for (const file of files) {
			const name = path
				.basename(file)
				.replace(/^spec\.(.+)\.jsonc$/, '$1')
				.replace(/^svg_/, 'svg:')
				.replace(/^mml_/, 'mml:');
			cites.set(name, getDefinitionCite(await readFile(file, { encoding: 'utf-8' }), file));
		}
		return cites;
	}

	test('no element has categories or omission', () => {
		expect(htmlSpec.specs.filter(el => 'categories' in el || 'omission' in el).map(el => el.name)).toStrictEqual(
			[],
		);
	});

	test('there is no list of reference URLs', () => {
		expect('cites' in htmlSpec).toBe(false);
	});

	test('the cite of an element with a source file is the URL on the first line of the file', async () => {
		const cites = await readDefinitionCites();
		const mismatched = htmlSpec.specs
			.filter(el => cites.has(el.name) && el.cite !== cites.get(el.name))
			.map(el => `${el.name}: ${el.cite}`);
		expect(mismatched).toStrictEqual([]);
	});

	test('every source file is an element of the data', async () => {
		const cites = await readDefinitionCites();
		const names = new Set(htmlSpec.specs.map(el => el.name));
		expect([...cites.keys()].filter(name => !names.has(name))).toStrictEqual([]);
	});

	/**
	 * The names of the attributes of an element are what the sources define, each with the citation of its section:
	 * in the `attributes` of its file, or through the categories of `globalAttrs` that the file selects. BCD adds an
	 * attribute only with a status flag.
	 */
	test('every attribute of an element is in its source file or carries a status flag', async () => {
		const stray = [];
		for (const el of htmlSpec.specs) {
			const file = path.join(
				sourceDir,
				`spec.${el.name.replace(/^svg:/, 'svg_').replace(/^mml:/, 'mml_')}.jsonc`,
			);
			let source = {};
			try {
				const parseErrors = [];
				source = parse(await readFile(file, { encoding: 'utf-8' }), parseErrors);
				expect(parseErrors, `${el.name}: ${file}`).toStrictEqual([]);
			} catch (error) {
				// Every element has a source file (a test below says so): only a read error other than a missing file is thrown.
				if (error?.code !== 'ENOENT') {
					throw error;
				}
			}
			const defined = new Set(Object.keys(source.attributes ?? {}));
			for (const [category, selected] of Object.entries(source.globalAttrs ?? {})) {
				if (selected === true) {
					const names = htmlSpec.def['#globalAttrs'][category];
					expect(names, `${el.name} selects the category ${category}`).toBeDefined();
					for (const name of Object.keys(names)) {
						defined.add(name);
					}
				} else if (Array.isArray(selected)) {
					for (const name of selected) {
						defined.add(name);
					}
				}
			}
			for (const [name, attr] of Object.entries(el.attributes ?? {})) {
				if (!defined.has(name) && !STATUS_FLAGS.some(flag => attr[flag])) {
					stray.push(`${el.name}[${name}]`);
				}
			}
		}
		expect(stray).toStrictEqual([]);
	});

	/**
	 * `no-default-value` reads the missing value default of an enumerated attribute as the default value where it is a
	 * keyword of the attribute, the attribute does not mark its defaults `provisionalDefaults` and the keyword is not the empty
	 * string (`experimental` is not read: `input[colorspace]` is experimental while the HTML Standard defines its default), so an edit
	 * of the data that makes another attribute one widens what the rule reports and a fix removes. The attributes are
	 * listed: when one joins, check against the specification that leaving the attribute out is the same as the keyword
	 * wherever the attribute may be written.
	 */
	test('the attributes whose missing value default no-default-value reads as the default value', () => {
		const read = (where, attributes) =>
			Object.entries(attributes ?? {}).flatMap(([name, attribute]) => {
				const type = attribute.type;
				if (typeof type !== 'object' || Array.isArray(type) || !('enum' in type) || type.provisionalDefaults) {
					return [];
				}
				const state = type.missingValueDefault;
				return state && type.enum.includes(state) ? [`${where}[${name}]`] : [];
			});
		const names = [
			...htmlSpec.specs.flatMap(el => read(el.name, el.attributes)),
			...Object.entries(htmlSpec.def['#globalAttrs']).flatMap(([category, attributes]) =>
				read(category, attributes),
			),
		];
		expect(names.toSorted()).toStrictEqual([
			'#HTMLGlobalAttrs[autocorrect]',
			'#HTMLLinkAndFetchingAttrs[fetchpriority]',
			'#HTMLLinkAndFetchingAttrs[loading]',
			'area[shape]',
			'button[popovertargetaction]',
			'form[autocomplete]',
			'form[enctype]',
			'form[method]',
			'img[decoding]',
			'input[colorspace]',
			'input[popovertargetaction]',
			'input[type]',
			'model[stagemode]',
			'svg:image[decoding]',
			'template[shadowrootslotassignment]',
			'textarea[wrap]',
			'track[kind]',
		]);
	});

	/**
	 * The missing value default of `button[type]` is the Auto state, which has no keyword and is not `submit` (a submit
	 * button only without `command` and `commandfor` and outside a `select`): `no-default-value` reads the state as a
	 * keyword only when it is in `enum`. That of `track[kind]` is `subtitles`; `metadata` is its invalid value default.
	 */
	test('the missing value default of button[type] is a state with no keyword, that of track[kind] is subtitles', () => {
		const button = htmlSpec.specs.find(el => el.name === 'button')?.attributes.type;
		expect(button?.type).toStrictEqual({
			enum: ['submit', 'reset', 'button'],
			invalidValueDefault: 'auto',
			missingValueDefault: 'auto',
		});
		const track = htmlSpec.specs.find(el => el.name === 'track')?.attributes.kind;
		expect(track?.type).toStrictEqual({
			enum: ['subtitles', 'captions', 'descriptions', 'chapters', 'metadata'],
			missingValueDefault: 'subtitles',
			invalidValueDefault: 'metadata',
		});
	});

	/**
	 * No specification defines `decoding` for the SVG `image` element (SVG 2 lists none, and the HTML Standard
	 * defines it for `img`), while browsers implement it: it is known, and flagged as no specification's.
	 */
	test('decoding of the SVG image element is known and non-standard', () => {
		const attribute = htmlSpec.specs.find(el => el.name === 'svg:image')?.attributes.decoding;
		expect(attribute?.nonStandard).toBe(true);
		expect(attribute?.type).toStrictEqual({
			enum: ['sync', 'async', 'auto'],
			invalidValueDefault: 'auto',
			missingValueDefault: 'auto',
		});
	});

	test('every element has a source file', async () => {
		const cites = await readDefinitionCites();
		const withoutSource = htmlSpec.specs.filter(el => !cites.has(el.name));
		expect(withoutSource.map(el => el.name)).toStrictEqual([]);
	});
});

/**
 * The elements that 16.2 lists as obsolete and that the data defines anew from a proposal that re-uses the name: the pull
 * request whatwg/html#12011 renames the legacy `menuitem` to `legacy-menuitem` and defines the new `menuitem` of the menu
 * elements (#5171). The page of `obsolete-features.json` still lists the legacy element, so the list stays as it was
 * read, and the data follows the proposal until the pull request merges or closes.
 * @see https://whatpr.org/html/12011/obsolete.html#non-conforming-features
 */
const REDEFINED_BY_PROPOSAL = ['menuitem'];

/**
 * The elements of SVG 1.1 that SVG 2 removed ("Changes from SVG 1.1"), `animateColor`, which SVG Animations removed,
 * and `discard`, which SVG 2 moved to SVG Animations, a module that does not define it (SVG Tiny 1.2 is its only
 * definition): the sources flag them `obsolete`.
 * @see https://w3c.github.io/svgwg/svg2-draft/changes.html#text
 * @see https://w3c.github.io/svgwg/svg2-draft/changes.html#fonts
 * @see https://w3c.github.io/svgwg/svg2-draft/changes.html#interact
 * @see https://w3c.github.io/svgwg/svg2-draft/changes.html#color
 * @see https://w3c.github.io/svgwg/specs/animations/#ChangesSinceSVG11
 * @see https://w3c.github.io/svgwg/svg2-draft/changes.html#structure
 */
const SVG_OBSOLETE_ELEMENTS = [
	'svg:discard',
	'svg:tref',
	'svg:altGlyph',
	'svg:altGlyphDef',
	'svg:altGlyphItem',
	'svg:glyphRef',
	'svg:color-profile',
	'svg:cursor',
	'svg:animateColor',
	'svg:font',
	'svg:glyph',
	'svg:missing-glyph',
	'svg:hkern',
	'svg:vkern',
	'svg:font-face',
	'svg:font-face-src',
	'svg:font-face-uri',
	'svg:font-face-format',
	'svg:font-face-name',
];

/**
 * An obsolete SVG element takes the attributes that SVG 2 gives every element, as an obsolete HTML element takes the
 * global attributes of HTML.
 */
test('the obsolete SVG elements are the ones SVG 2 removed or moved out to a module that does not define them, and take the attributes of every SVG element', () => {
	const obsolete = htmlSpec.specs.filter(el => el.obsolete && el.name.startsWith('svg:'));
	expect(obsolete.map(el => el.name).toSorted()).toStrictEqual(SVG_OBSOLETE_ELEMENTS.toSorted());
	const without = obsolete
		.filter(el => !['#SVGCoreAttrs', '#GlobalEventAttrs', '#ARIAAttrs'].every(c => el.globalAttrs?.[c]))
		.map(el => el.name);
	expect(without).toStrictEqual([]);
	// As an obsolete HTML element: any content and any role, so that no rule reports it from a definition it lost.
	const constrained = obsolete
		.filter(el => el.contentModel.contents !== true || el.aria.permittedRoles !== true)
		.map(el => el.name);
	expect(constrained).toStrictEqual([]);
});

/**
 * SVG 2 names no element for `xml:lang`, so it applies to every SVG element: each one that selects the attributes
 * of every SVG element selects it, or has it in its own `attributes` (`glyph`, whose `lang` is a list).
 *
 * > The ‘lang’ attribute in the XML namespace may be used on SVG elements in XML documents.
 *
 * @see https://w3c.github.io/svgwg/svg2-draft/struct.html#LangSpaceAttrs
 */
/**
 * `sameValueAs` and `clockValueNotGreaterThan` name another attribute of the same element, which `no-invalid-attr-value`
 * looks up by that name: a name that no element with the attribute has would turn the check off without a word. An
 * element may lack the other one: the elements of Filter Effects and CSS Masking take the core attributes of SVG 1.1
 * (`xml:lang`, no `lang`), so `xml:lang` there has nothing to be compared with.
 */
test('the attribute that sameValueAs or clockValueNotGreaterThan names is an attribute of an element that has the attribute naming it', () => {
	/** @type {Map<string, boolean>} */
	const found = new Map();
	for (const el of htmlSpec.specs) {
		const { localName, namespaceURI } = resolveNamespace(el.name);
		const attrs = getAttrSpecsByNames(localName, namespaceURI, htmlSpec);
		const names = new Set(attrs.map(attr => attr.name));
		for (const attr of attrs) {
			for (const other of [attr.sameValueAs, attr.clockValueNotGreaterThan]) {
				if (other !== undefined) {
					const key = `${attr.name} → ${other}`;
					found.set(key, (found.get(key) ?? false) || names.has(other));
				}
			}
		}
	}
	expect([...found.keys()].toSorted()).toStrictEqual(['min → max', 'xml:lang → lang']);
	expect([...found.entries()].filter(([, has]) => !has)).toStrictEqual([]);
});

/**
 * A key ending with `-*` is a family of names (`findAttrSpec` of `@markuplint/rules` matches its members), and some
 * readers take the key as a name: `require-attr` expects an attribute of that name (`required`, `requiredEither`),
 * and `getBooleanAttrNames` of `@markuplint/ml-core` lists the names of Boolean attributes. A family carries neither.
 */
test('no family of attribute names is required or Boolean, and no attribute requires one', () => {
	/** Whether a type has `Boolean` anywhere, as `getBooleanAttrNames` reads it: in a list or a conditional type. */
	const hasBoolean = type =>
		[type].flat().some(t => t === 'Boolean' || (typeof t === 'object' && t !== null && hasBoolean(t.type)));
	const wrong = [];
	for (const el of htmlSpec.specs) {
		const { localName, namespaceURI } = resolveNamespace(el.name);
		for (const attr of getAttrSpecsByNames(localName, namespaceURI, htmlSpec)) {
			const family = attr.name.endsWith('-*');
			if (family && (attr.required || attr.requiredEither || hasBoolean(attr.type))) {
				wrong.push(`${el.name}[${attr.name}]`);
			}
			for (const other of attr.requiredEither ?? []) {
				if (other.endsWith('-*')) {
					wrong.push(`${el.name}[${attr.name}] requiredEither ${other}`);
				}
			}
		}
	}
	expect(wrong).toStrictEqual([]);
});

test.each([
	['x-*', true],
	['msg-*', true],
	['*', false],
	['x*', false],
	['-*', false],
	['x-*-*', false],
	['xml:lang', true],
	['xml:x-*', false],
	['msg-user-*', true],
	['data-*', true],
	['X-*', false],
	['x-Y-*', false],
])('the schema of an attribute name takes %j: %s', (name, valid) => {
	const validator = new Ajv({ schemas: [schemas.globalAttributes, schemas.attributes, schemas.types] }).compile({
		$ref: `${schemas.attributes.$id}#/definitions/AttributeName`,
	});
	expect(validator(name)).toBe(valid);
});

test('every SVG element that selects #SVGCoreAttrs selects xml:lang or defines it', () => {
	const without = htmlSpec.specs
		.filter(el => el.name.startsWith('svg:'))
		.filter(el => {
			const selected = el.globalAttrs?.['#SVGCoreAttrs'];
			return Array.isArray(selected) && !selected.includes('xml:lang') && !el.attributes?.['xml:lang'];
		})
		.map(el => el.name);
	expect(without).toStrictEqual([]);
});

/**
 * What the HTML Standard calls obsolete is written in the sources, with the citation of its section: "Non-conforming
 * features" lists the attributes that "must not be used by authors", and the ones it lists "except as noted in the
 * previous section" are the "obsolete but conforming" ones, which conformance checkers must warn about. The pairs are
 * the list of the page as read on 2026-11-15 (`obsolete-features.json`), not read from the data, so that an attribute
 * dropped from the sources fails here.
 * @see https://html.spec.whatwg.org/multipage/obsolete.html#non-conforming-features
 */
describe('obsolete features of the HTML Standard', () => {
	const {
		obsoleteElements,
		nonConformingAttributes,
		obsoleteButConforming,
		conditionalWarnings,
	} = require('./obsolete-features.json');
	const htmlNames = htmlSpec.specs.filter(el => !el.name.includes(':')).map(el => el.name);

	/**
	 * @param {string} element - The local name of an HTML element
	 * @param {string} name - The attribute name
	 * @returns The resolved attribute spec, or `undefined` for an unknown attribute
	 */
	function getAttr(element, name) {
		const { localName, namespaceURI } = resolveNamespace(element);
		return getAttrSpecsByNames(localName, namespaceURI, htmlSpec).find(attr => attr.name === name);
	}

	test('the list of the page has no entry twice, and none is missing from it', () => {
		for (const pairs of [nonConformingAttributes, obsoleteButConforming, conditionalWarnings]) {
			expect(pairs.length).toBeGreaterThan(0);
			expect(new Set(pairs.map(pair => pair.join('[')))).toHaveProperty('size', pairs.length);
		}
		expect(obsoleteElements.length).toBeGreaterThan(0);
	});

	test('every element that the proposal redefines is one that 16.2 lists, so the carve-out is not stale', () => {
		for (const name of REDEFINED_BY_PROPOSAL) {
			expect(obsoleteElements, name).toContain(name);
		}
	});

	test('the elements that 16.2 lists and the SVG elements that SVG 2 removed or moved out (`discard`) are the obsolete elements of the data', () => {
		const obsolete = htmlSpec.specs.filter(el => el.obsolete).map(el => el.name);
		expect(obsolete.toSorted()).toStrictEqual(
			[
				...obsoleteElements.filter(name => !REDEFINED_BY_PROPOSAL.includes(name)),
				...SVG_OBSOLETE_ELEMENTS,
			].toSorted(),
		);
	});

	test('no HTML attribute is obsolete that 16.2 does not list', () => {
		const listed = new Set(nonConformingAttributes.map(([element, name]) => `${element}[${name}]`));
		const unlisted = [];
		for (const el of htmlSpec.specs.filter(el => !el.name.includes(':'))) {
			for (const [name, attr] of Object.entries(el.attributes ?? {})) {
				if (attr.obsolete && !listed.has(`${el.name}[${name}]`) && !listed.has(`*[${name}]`)) {
					unlisted.push(`${el.name}[${name}]`);
				}
			}
		}
		for (const name of ['#HTMLGlobalAttrs', '#GlobalEventAttrs']) {
			for (const [attr, spec] of Object.entries(htmlSpec.def['#globalAttrs'][name])) {
				if (spec.obsolete && !listed.has(`*[${attr}]`)) {
					unlisted.push(`${name}[${attr}]`);
				}
			}
		}
		expect(unlisted).toStrictEqual([]);
	});

	test('every attribute of 16.2 is known and obsolete', () => {
		const wrong = [];
		for (const [element, name] of nonConformingAttributes) {
			for (const el of element === '*' ? htmlNames : [element]) {
				const attr = getAttr(el, name);
				if (!attr?.obsolete) {
					wrong.push(`${el}[${name}]`);
				}
			}
		}
		expect(wrong).toStrictEqual([]);
	});

	test('the obsolete but conforming ones are known and deprecated, not obsolete', () => {
		const wrong = obsoleteButConforming
			.filter(([element, name]) => {
				const attr = getAttr(element, name);
				return !attr?.deprecated || attr.obsolete;
			})
			.map(([element, name]) => `${element}[${name}]`);
		expect(wrong).toStrictEqual([]);
	});

	test('the ones that depend on the value or on another attribute are deprecated by a selector', () => {
		const wrong = conditionalWarnings
			.filter(([element, name]) => {
				const attr = getAttr(element, name);
				return !attr?.deprecatedWhen || attr.deprecated || attr.obsolete;
			})
			.map(([element, name]) => `${element}[${name}]`);
		expect(wrong).toStrictEqual([]);
	});

	test('no attribute is both obsolete and deprecated', () => {
		const both = [];
		for (const el of htmlSpec.specs) {
			for (const [name, attr] of Object.entries(el.attributes ?? {})) {
				if (attr.obsolete && attr.deprecated) {
					both.push(`${el.name}[${name}]`);
				}
			}
		}
		for (const [category, attrs] of Object.entries(htmlSpec.def['#globalAttrs'])) {
			for (const [name, attr] of Object.entries(attrs)) {
				if (attr.obsolete && attr.deprecated) {
					both.push(`${category}[${name}]`);
				}
			}
		}
		expect(both).toStrictEqual([]);
	});

	/**
	 * Every obsolete HTML element takes the global attributes of HTML: "The following attributes are global attributes and may be
	 * specified on all HTML elements (even those not defined in this specification)".
	 * @see https://html.spec.whatwg.org/multipage/dom.html#global-attributes
	 */
	test('an obsolete HTML element takes the global attributes of HTML', () => {
		const obsoleteInData = htmlSpec.specs.filter(el => el.obsolete);
		expect(obsoleteInData.length).toBe(
			obsoleteElements.length - REDEFINED_BY_PROPOSAL.length + SVG_OBSOLETE_ELEMENTS.length,
		);
		const without = obsoleteInData
			.filter(el => !['#HTMLGlobalAttrs', '#GlobalEventAttrs', '#ARIAAttrs'].every(c => el.globalAttrs?.[c]))
			.map(el => el.name);
		expect(without.toSorted()).toStrictEqual(SVG_OBSOLETE_ELEMENTS.toSorted());
	});
});

/**
 * The aliases of the selector (`#ClassicScript`) are expanded where `index.json` is written: an alias that is left in
 * a selector never matches, and the rules would run a selector that no engine parses.
 */
test('no selector of the data holds an alias that was not expanded', () => {
	const selectors = [];
	const collect = (where, attr) => {
		for (const field of ['condition', 'deprecatedWhen', 'ineffective']) {
			selectors.push(...[attr[field] ?? []].flat().map(selector => [where, selector]));
		}
	};
	for (const el of htmlSpec.specs) {
		for (const [name, attr] of Object.entries(el.attributes ?? {})) {
			collect(`${el.name}[${name}]`, attr);
		}
	}
	for (const [category, attrs] of Object.entries(htmlSpec.def['#globalAttrs'])) {
		for (const [name, attr] of Object.entries(attrs)) {
			collect(`${category}[${name}]`, attr);
		}
	}
	expect(selectors.length).toBeGreaterThan(0);
	expect(selectors.filter(([, selector]) => /#[A-Z]/.test(selector)).map(([where]) => where)).toStrictEqual([]);
});

/**
 * `permitted-contents` throws on a `:model()` whose category has no member, and for a category that is not there, so a
 * content model that names one turns every document that holds the element into a crash of the rule, reported at the
 * top of the file. A category that is not a member list (`#text`, `#nonEmptyText`, `#custom`) is not looked up.
 */
describe('the categories that the data refers to', () => {
	const NOT_MEMBER_LISTS = new Set(['#text', '#nonemptytext', '#custom']);
	const categories = new Map(
		Object.entries(htmlSpec.def['#contentModels']).map(([name, list]) => [name.toLowerCase(), list]),
	);

	/**
	 * The categories that a value names: `:model(name)` anywhere in a string, and, where a content model is, `#name` as a
	 * whole string (`wholeString`).
	 */
	function referencesOf(value, wholeString, found = new Set()) {
		if (typeof value === 'string') {
			for (const [, name] of value.matchAll(/:model\(([^)]+)\)/g)) {
				found.add(`#${name}`);
			}
			if (wholeString && /^#[\w-]+$/.test(value)) {
				found.add(value);
			}
		} else if (Array.isArray(value)) {
			for (const item of value) {
				referencesOf(item, wholeString, found);
			}
		} else if (typeof value === 'object' && value !== null) {
			for (const item of Object.values(value)) {
				referencesOf(item, wholeString, found);
			}
		}
		return found;
	}

	// A selector of any field can hold `:model()` (an attribute's `condition`, an ARIA condition), so the whole element is read
	const references = htmlSpec.specs.flatMap(el =>
		[...new Set([...referencesOf(el.contentModel, true), ...referencesOf(el, false)])]
			.filter(name => !NOT_MEMBER_LISTS.has(name.toLowerCase()))
			.map(name => ({ element: el.name, name })),
	);

	test('the content models refer to some', () => {
		expect(references.length).toBeGreaterThan(0);
	});

	test('every category that a content model refers to is in the data', () => {
		expect(references.filter(({ name }) => !categories.has(name.toLowerCase()))).toStrictEqual([]);
	});

	test('every category that a content model refers to has a member', () => {
		expect(references.filter(({ name }) => categories.get(name.toLowerCase())?.length === 0)).toStrictEqual([]);
	});
});

/**
 * A key of BCD that the sources lack becomes an attribute only where `generator/bcd-attribute-review.ts` says it is
 * one: BCD has no field that tells an attribute from a behavior or a URL syntax, so someone reads what the feature is
 * and writes the decision with the passage (`html-spec/CLAUDE.md`, "Data precedence"; the `spec-check` skill). A BCD
 * version that adds a key fails here until that is done, and an entry that no key matches is taken out.
 */
describe('the decisions of whether a key of BCD is an attribute', async () => {
	const srcDir = path.resolve(__dirname, '..', 'src');
	const [specs, categories, bcd] = await Promise.all([
		getElements(path.join(srcDir, 'spec.*.jsonc')),
		getGlobalAttrs(path.join(srcDir, 'spec-common.attributes.jsonc')),
		loadBCD(),
	]);
	// With the decisions, as the generator reads them: a global attribute that is decided to be one is in its category,
	// and the key beneath an element that selects the category is not a candidate again
	const keys = applyBCD(specs, categories, bcd, BCD_ATTRIBUTE_REVIEW).candidates.map(candidate => candidate.key);
	const HOW = 'Decide it in generator/bcd-attribute-review.ts, by reading the feature (the spec-check skill)';

	test('read some keys', () => {
		// A pattern that matches nothing checks nothing and passes: the source files are in `src/`.
		expect(specs.length).toBeGreaterThan(0);
		expect(keys.length).toBeGreaterThan(0);
	});

	test('every key of BCD that the sources lack has a decision', () => {
		expect(
			keys.filter(key => !Object.hasOwn(BCD_ATTRIBUTE_REVIEW, key)).toSorted(),
			`BCD has these keys, and no decision says whether each is an attribute. ${HOW}`,
		).toStrictEqual([]);
	});

	test('every decision has a key of BCD that the sources lack', () => {
		expect(
			Object.keys(BCD_ATTRIBUTE_REVIEW).filter(key => !keys.includes(key)),
			'No key matches these decisions: BCD dropped the key, or the sources define the attribute now. Take the entry out of generator/bcd-attribute-review.ts',
		).toStrictEqual([]);
	});

	test.each(Object.entries(BCD_ATTRIBUTE_REVIEW))(
		'the decision of %s gives its reason and the passages that show it',
		(key, entry) => {
			expect(['attribute', 'not-attribute'], key).toContain(entry.verdict);
			expect(entry.reason.split(' ').length, `${key}: the reason is a sentence`).toBeGreaterThan(5);
			expect(entry.sources.length, `${key} has no passage that shows it`).toBeGreaterThan(0);
			for (const source of entry.sources) {
				expect(source, `${key}: a passage is a URL, or the key of BCD when BCD is the only evidence`).toMatch(
					/^(?:https:\/\/\S+|BCD: \S+)$/,
				);
			}
			if (entry.verdict === 'not-attribute') {
				expect(
					entry.sources.some(source => source.startsWith('https://')),
					`${key}: what is not an attribute is shown by a page, not by BCD alone`,
				).toBe(true);
			}
		},
	);
});

/**
 * Where a specification does not define an attribute, `nonStandard` comes from BCD (`generator/bcd.ts`): an attribute
 * that BCD has for an element, the sources lack and `bcd-attribute-review.ts` says is an attribute is added, and BCD's
 * `standard_track` flags the others. The list is pinned, so that a change that adds or drops one fails here and a
 * person reads it: a real attribute that a specification defines is written in the sources (`html-spec/CLAUDE.md`,
 * "Data precedence"), any other is added to this list.
 */
test('the non-standard attributes are the ones that were read', () => {
	const found = [];
	for (const el of htmlSpec.specs) {
		for (const [name, attr] of Object.entries(el.attributes ?? {})) {
			if (attr.nonStandard) {
				found.push(`${el.name}[${name}]`);
			}
		}
	}
	for (const [category, attrs] of Object.entries(htmlSpec.def['#globalAttrs'])) {
		for (const [name, attr] of Object.entries(attrs)) {
			if (attr.nonStandard) {
				found.push(`${category}[${name}]`);
			}
		}
	}
	expect(found.toSorted()).toStrictEqual([
		'#GlobalEventAttrs[onfencedtreeclick]',
		'#HTMLGlobalAttrs[anchor]',
		'#HTMLGlobalAttrs[drawable]',
		'#HTMLGlobalAttrs[focusgroup]',
		'#HTMLGlobalAttrs[focusgroupstart]',
		'#MathMLGlobalAttrs[drawable]',
		'#MathMLGlobalAttrs[href]',
		'#SVGCoreAttrs[drawable]',
		'#SVGCoreAttrs[focusgroup]',
		'#SVGCoreAttrs[focusgroupstart]',
		'#SVGCoreAttrs[font-width]',
		'a[attributiondestination]',
		'a[attributionsourceid]',
		'a[attributionsrc]',
		'a[hreftranslate]',
		'a[interestfor]',
		'area[attributionsrc]',
		'area[interestfor]',
		'button[interestfor]',
		'canvas[content]',
		'canvas[moz-opaque]',
		'colgroup[align]',
		'colgroup[char]',
		'colgroup[charoff]',
		'colgroup[valign]',
		'colgroup[width]',
		'html[xmlns]',
		'iframe[allowpaymentrequest]',
		'iframe[browsingtopics]',
		'iframe[connectionallowlist]',
		'iframe[credentialless]',
		'img[attributionsrc]',
		'input[incremental]',
		'input[orient]',
		'input[results]',
		'mml:menclose[notation]',
		'mml:mfrac[denomalign]',
		'mml:mfrac[numalign]',
		'mml:mmultiscripts[subscriptshift]',
		'mml:mmultiscripts[superscriptshift]',
		'mml:mo[accent]',
		'mml:msub[subscriptshift]',
		'mml:msubsup[subscriptshift]',
		'mml:msubsup[superscriptshift]',
		'mml:msup[superscriptshift]',
		'mml:mtable[align]',
		'mml:mtable[columnalign]',
		'mml:mtable[columnlines]',
		'mml:mtable[columnspacing]',
		'mml:mtable[frame]',
		'mml:mtable[framespacing]',
		'mml:mtable[rowalign]',
		'mml:mtable[rowlines]',
		'mml:mtable[rowspacing]',
		'mml:mtable[width]',
		'mml:mtd[columnalign]',
		'mml:mtd[rowalign]',
		'mml:mtr[columnalign]',
		'mml:mtr[rowalign]',
		'pre[wrap]',
		'script[attributionsrc]',
		'svg:a[interestfor]',
		'svg:defs[systemLanguage]',
		'svg:feImage[fetchpriority]',
		'svg:feImage[referrerpolicy]',
		'svg:filter[xlink:href]',
		'svg:image[decoding]',
		'svg:image[fetchpriority]',
		'svg:pattern[systemLanguage]',
		'svg:script[async]',
		'svg:script[defer]',
		'svg:script[fetchpriority]',
		'tbody[bgcolor]',
		'template[shadowrootreferencetarget]',
		'tfoot[bgcolor]',
		'thead[bgcolor]',
	]);
});

/**
 * `#HTMLGlobalAttrs` is the global attributes of HTML elements, most of which (`hidden`, `accesskey`, `popover`, …) are
 * defined for an HTML element only. An SVG element takes the attributes of any element from `#SVGCoreAttrs`.
 *
 * @see https://html.spec.whatwg.org/multipage/dom.html#global-attributes
 */
describe('the global attributes of an SVG element', () => {
	const svgElements = htmlSpec.specs.filter(el => el.name.startsWith('svg:'));

	/** The attributes of any element in a shadow tree or in the DOM, whatever its namespace. */
	const ANY_ELEMENT = ['part', 'exportparts', 'slot', 'nonce', 'elementtiming'];

	/** What the element resolves from the categories it selects and its own attributes. */
	function resolvedNames(element) {
		const { localName, namespaceURI } = resolveNamespace(element);
		return getAttrSpecsByNames(localName, namespaceURI, htmlSpec).map(attr => attr.name);
	}

	test('are not the ones of HTML elements', () => {
		expect(svgElements.length).toBeGreaterThan(0);
		expect(svgElements.filter(el => el.globalAttrs?.['#HTMLGlobalAttrs']).map(el => el.name)).toStrictEqual([]);
	});

	test('are those of any element: part, exportparts, slot, nonce and elementtiming', () => {
		// > Any element in a shadow tree can have the attribute, SVG and MathML elements too.
		// @see https://drafts.csswg.org/css-shadow-1/#part-attr
		//
		// > DOM defines the user agent requirements for the class, id, and slot attributes for any element in any namespace.
		// @see https://html.spec.whatwg.org/multipage/dom.html#global-attributes
		const lacking = svgElements.filter(el => !ANY_ELEMENT.every(name => resolvedNames(el.name).includes(name)));
		expect(lacking.map(el => el.name)).toStrictEqual([]);
	});

	test('carry the status of elementtiming that BCD gives the HTML one', () => {
		// BCD has no entry of SVG or MathML for it (`CLAUDE.md`, "Data precedence").
		const { def } = htmlSpec;
		const html = def['#globalAttrs']['#HTMLGlobalAttrs'].elementtiming;
		expect(html.experimental).toBe(true);
		for (const category of ['#SVGCoreAttrs', '#MathMLGlobalAttrs']) {
			expect(def['#globalAttrs'][category].elementtiming.experimental, category).toBe(html.experimental);
		}
	});

	test('are those of any element for a MathML element too', () => {
		const mathml = htmlSpec.specs.filter(el => el.name.startsWith('mml:'));
		expect(mathml.length).toBeGreaterThan(0);
		const lacking = mathml.filter(el => !ANY_ELEMENT.every(name => resolvedNames(el.name).includes(name)));
		expect(lacking.map(el => el.name)).toStrictEqual([]);
	});
});

/**
 * `presentationAttribute` is what makes `no-invalid-attr-value` accept the CSS-wide keywords, and a presentation
 * attribute is parsed as a value of its property, so the flag is exactly the entries of `#SVGPresentationAttrs`.
 *
 * @see https://w3c.github.io/svgwg/svg2-draft/styling.html#PresentationAttributes
 */
describe('the presentation attributes of SVG', () => {
	const categories = htmlSpec.def['#globalAttrs'];
	const group = categories['#SVGPresentationAttrs'];
	const svgElements = htmlSpec.specs.filter(el => el.name.startsWith('svg:'));

	/** The names that an element takes from a category: `true` is all of it, an array is the ones it selects. */
	function selectedNames(element, category) {
		const selection = element.globalAttrs?.[category];
		if (!selection) {
			return [];
		}
		return selection === true ? Object.keys(categories[category]) : selection;
	}

	test('every entry of #SVGPresentationAttrs carries the flag', () => {
		const unflagged = Object.entries(group)
			.filter(([, attr]) => attr.presentationAttribute !== true)
			.map(([name]) => name);
		expect(Object.keys(group).length).toBeGreaterThan(0);
		expect(unflagged).toStrictEqual([]);
	});

	test('every entry of #SVGPresentationAttrs is selected by at least one SVG element', () => {
		const selected = new Set(svgElements.flatMap(el => selectedNames(el, '#SVGPresentationAttrs')));
		expect(Object.keys(group).filter(name => !selected.has(name))).toStrictEqual([]);
	});

	// The table of the section: the geometry properties have a presentation attribute on designated elements only,
	// and `transform` is represented by another attribute on the elements that the table names.
	// @see https://w3c.github.io/svgwg/svg2-draft/styling.html#PresentationAttributes
	test.each([
		['cx', ['circle', 'ellipse']],
		['cy', ['circle', 'ellipse']],
		['r', ['circle']],
		['rx', ['ellipse', 'rect']],
		['ry', ['ellipse', 'rect']],
		['x', ['foreignObject', 'image', 'rect', 'svg', 'symbol', 'use']],
		['y', ['foreignObject', 'image', 'rect', 'svg', 'symbol', 'use']],
		['width', ['foreignObject', 'image', 'rect', 'svg', 'symbol', 'use']],
		['height', ['foreignObject', 'image', 'rect', 'svg', 'symbol', 'use']],
		['d', ['path']],
		['patternTransform', ['pattern']],
		['gradientTransform', ['linearGradient', 'radialGradient']],
	])('%s is a presentation attribute of the elements that the table names, and of no other', (name, expected) => {
		const actual = svgElements
			.filter(el => selectedNames(el, '#SVGPresentationAttrs').includes(name))
			.map(el => el.name.replace('svg:', ''));
		expect(actual.toSorted()).toStrictEqual(expected.toSorted());
	});

	test('transform is a presentation attribute of every element but pattern, linearGradient and radialGradient', () => {
		const without = svgElements
			.filter(el => !selectedNames(el, '#SVGPresentationAttrs').includes('transform'))
			.map(el => el.name.replace('svg:', ''));
		for (const name of ['pattern', 'linearGradient', 'radialGradient']) {
			expect(without).toContain(name);
		}
		for (const name of ['g', 'circle', 'path', 'rect', 'text', 'use']) {
			expect(without).not.toContain(name);
		}
	});

	test('no other attribute carries the flag', () => {
		const flagged = [];
		for (const [category, attrs] of Object.entries(categories)) {
			if (category === '#SVGPresentationAttrs') {
				continue;
			}
			for (const [name, attr] of Object.entries(attrs)) {
				if (attr?.presentationAttribute) {
					flagged.push(`${category}/${name}`);
				}
			}
		}
		for (const el of htmlSpec.specs) {
			for (const [name, attr] of Object.entries(el.attributes ?? {})) {
				if (attr?.presentationAttribute) {
					flagged.push(`${el.name}/${name}`);
				}
			}
		}
		expect(flagged).toStrictEqual([]);
	});

	test('an SVG element does not take one attribute name from two categories', () => {
		// The two specs of a name are merged into one that takes the type of the one that comes later
		// (`animate[fill]`: the presentation `fill` over the animation `fill`).
		const duplicated = [];
		for (const el of svgElements) {
			const count = new Map();
			for (const category of Object.keys(el.globalAttrs ?? {})) {
				for (const name of selectedNames(el, category)) {
					count.set(name, [...(count.get(name) ?? []), category]);
				}
			}
			for (const [name, from] of count) {
				if (from.length > 1) {
					duplicated.push(`${el.name}/${name}: ${from.join(', ')}`);
				}
			}
		}
		expect(duplicated).toStrictEqual([]);
	});
});

/**
 * The elements are what the sources define: an element is added by writing its source file, and nothing in the
 * generator notices that a specification or a browser has a new one. BCD lists the elements of the browsers, so the
 * ones that it has and the data lacks are pinned here, and a change of the BCD version that adds one fails the test and
 * a person reads it: an element that a specification defines is written in `src/`, any other is added to this list.
 */
test('the elements that BCD has and the data lacks are the ones that were read', async () => {
	const { default: bcd } = await import('@mdn/browser-compat-data/forLegacyNode');
	const names = new Set(htmlSpec.specs.map(el => el.name));
	const missing = [];
	for (const [namespace, prefix] of [
		['html', ''],
		['svg', 'svg:'],
		['mathml', 'mml:'],
	]) {
		for (const [name, feature] of Object.entries(bcd[namespace].elements)) {
			if (feature.__compat && !names.has(`${prefix}${name}`)) {
				missing.push(`${prefix}${name}`);
			}
		}
	}
	expect(missing.toSorted()).toStrictEqual([]);
});

/**
 * The categories of the elements that another specification defines, which no rule observes in full:
 * `no-empty-palpable-content` allows these elements before it reads `#palpable`.
 * @see https://wicg.github.io/PEPC/geolocation-element.html#geolocation-element
 * > Categories: Flow content. Phrasing content. Interactive content. Palpable content.
 * @see https://w3c.github.io/mediacapture-extensions/#the-camera-html-element
 * > The camera element belongs to the flow content, phrasing content, interactive content, and palpable content
 * > categories.
 */
test('the capability elements are flow, phrasing, interactive and palpable content', () => {
	const models = htmlSpec.def['#contentModels'];
	for (const category of ['#flow', '#phrasing', '#interactive', '#palpable']) {
		expect(
			['camera', 'geolocation', 'microphone', 'usermedia'].filter(name => models[category].includes(name)),
		).toStrictEqual(['camera', 'geolocation', 'microphone', 'usermedia']);
	}
});

/**
 * @see https://wicg.github.io/install-element/#install-element
 * > Categories: Flow content. Phrasing content. Interactive content. Palpable content.
 */
test('the install element is flow, phrasing, interactive and palpable content', () => {
	const models = htmlSpec.def['#contentModels'];
	expect(
		['#flow', '#phrasing', '#interactive', '#palpable'].filter(category => models[category].includes('install')),
	).toStrictEqual(['#flow', '#phrasing', '#interactive', '#palpable']);
});

/**
 * @see https://immersive-web.github.io/model-element/#the-model-element
 * > Categories Flow content. Phrasing content. Embedded content. If the element’s stagemode attribute is in the orbit state: interactive content. Palpable content.
 */
test('the model element is flow, phrasing, embedded and palpable content, and interactive content in the orbit stage mode', () => {
	const models = htmlSpec.def['#contentModels'];
	expect(
		['#flow', '#phrasing', '#embedded', '#interactive', '#palpable'].filter(category =>
			models[category].includes('model'),
		),
	).toStrictEqual(['#flow', '#phrasing', '#embedded', '#palpable']);
	expect(models['#interactive'].filter(selector => selector.startsWith('model'))).toStrictEqual([
		"model[stagemode='orbit' i]",
	]);
});

test('the toolbar element and its disabled attribute are experimental and not non-standard', () => {
	const toolbar = htmlSpec.specs.find(spec => spec.name === 'toolbar');
	expect(toolbar?.experimental).toBe(true);
	expect(toolbar?.nonStandard).toBeUndefined();
	expect(toolbar?.attributes.disabled).toMatchObject({ experimental: true, type: 'Boolean' });
	expect(toolbar?.attributes.disabled.nonStandard).toBeUndefined();
});

/**
 * @see https://whatpr.org/html/12585/media.html#the-poster-element
 * > Categories: None.
 */
test('the poster element is in no content category', () => {
	const models = htmlSpec.def['#contentModels'];
	for (const [category, names] of Object.entries(models)) {
		expect(names, category).not.toContain('poster');
	}
});

test('the poster element is experimental and not non-standard', () => {
	const poster = htmlSpec.specs.find(spec => spec.name === 'poster');
	expect(poster?.experimental).toBe(true);
	expect(poster?.nonStandard).toBeUndefined();
});

/**
 * The categories that the explainer of the `toolbar` element states none of: it is a box of controls with flow content in it,
 * so it is flow and palpable content as `fieldset` is, and neither phrasing (its content is flow) nor interactive (a container).
 * @see https://open-ui.org/components/toolbar.explainer/#new-toolbar-element
 */
test('the toolbar element is flow and palpable content, and neither phrasing nor interactive content', () => {
	const models = htmlSpec.def['#contentModels'];
	expect(
		['#flow', '#phrasing', '#interactive', '#palpable'].filter(category => models[category].includes('toolbar')),
	).toStrictEqual(['#flow', '#palpable']);
});

/**
 * The menu elements of the pull request whatwg/html#12011: `menubar` and `menulist` are flow and interactive content, and
 * palpable when they hold an item; the items and `submenu` are palpable only (no flow, no phrasing).
 * @see https://whatpr.org/html/12011/interactive-elements.html#the-menubar-element
 */
test('the menu elements are in the content categories that the pull request gives them', () => {
	const models = htmlSpec.def['#contentModels'];
	const categoriesOf = name =>
		['#flow', '#phrasing', '#interactive', '#palpable'].filter(category =>
			models[category].some(entry => entry === name || entry.startsWith(`${name}:`)),
		);
	expect(models['#palpable']).toContain('menubar:has(menuitem, menuitemcheckbox, menuitemradio)');
	expect(models['#palpable']).toContain('menulist:has(menuitem, menuitemcheckbox, menuitemradio)');
	expect(categoriesOf('menubar')).toStrictEqual(['#flow', '#interactive', '#palpable']);
	expect(categoriesOf('menulist')).toStrictEqual(['#flow', '#interactive', '#palpable']);
	for (const name of ['submenu', 'menuitem', 'menuitemcheckbox', 'menuitemradio']) {
		expect(categoriesOf(name), name).toStrictEqual(['#palpable']);
	}
});

test('the menu elements are experimental and not non-standard, and the new menuitem is no longer the obsolete one', () => {
	for (const name of ['menubar', 'menulist', 'submenu', 'menuitem', 'menuitemcheckbox', 'menuitemradio']) {
		const spec = htmlSpec.specs.find(s => s.name === name);
		expect(spec?.experimental, name).toBe(true);
		expect(spec?.nonStandard, name).toBeUndefined();
		expect(spec?.obsolete, name).toBeUndefined();
	}
});

test('every keyword that a `conflicts` entry names is a keyword of its list, and no keyword conflicts with itself', () => {
	/** Every list type in the data, with the path to it: wherever an attribute's type sits. */
	function* listTypes(node, path) {
		if (!node || typeof node !== 'object') return;
		if ('token' in node && 'separator' in node) yield [path, node];
		for (const [key, value] of Object.entries(node)) yield* listTypes(value, `${path}/${key}`);
	}
	const found = [];
	const problems = [];
	for (const [path, list] of listTypes(htmlSpec, '')) {
		if (!list.conflicts) continue;
		found.push(path);
		const keywords = new Set(list.token.enum);
		for (const entry of list.conflicts) {
			for (const keyword of [entry.keyword, ...entry.with]) {
				if (!keywords.has(keyword)) problems.push(`${path}: ${keyword} is not a keyword of the list`);
			}
			if (entry.with.includes(entry.keyword)) problems.push(`${path}: ${entry.keyword} conflicts with itself`);
		}
	}
	// Proves the walk reaches the data; add the path here when another list gains `conflicts`.
	expect(found).toStrictEqual(['/specs/64/attributes/sandbox/type']);
	expect(problems).toStrictEqual([]);
});

/**
 * @see https://wicg.github.io/fenced-frame/#the-fencedframe-element
 * > Categories: Flow content. Phrasing content. Embedded content. Interactive content. Palpable content.
 */
test('the fencedframe element is flow, phrasing, embedded, interactive and palpable content', () => {
	const models = htmlSpec.def['#contentModels'];
	expect(
		['#flow', '#phrasing', '#embedded', '#interactive', '#palpable'].filter(category =>
			models[category].includes('fencedframe'),
		),
	).toStrictEqual(['#flow', '#phrasing', '#embedded', '#interactive', '#palpable']);
});

describe('schema', () => {
	const map = [
		[
			'spec.*.jsonc',
			new Ajv({
				schemas: [
					schemas.element,
					schemas.aria,
					schemas.contentModels,
					schemas.globalAttributes,
					schemas.attributes,
					schemas.types,
				],
			}).getSchema(schemas.element.$id),

			'spec.*.jsonc',
		],
		[
			'spec-common.attributes.jsonc',
			new Ajv({
				schemas: [schemas.globalAttributes, schemas.attributes, schemas.types],
			}).getSchema(schemas.globalAttributes.$id),

			'spec-common.attributes.jsonc',
		],
	];

	for (const [testName, validator, pattern] of map) {
		test(testName, async () => {
			const files = await glob(pattern, { cwd: path.resolve(__dirname, '..', 'src'), absolute: true });
			// A pattern that matches nothing validates nothing and passes: the source files are in `src/`.
			expect(files.length).toBeGreaterThan(0);
			for (const jsonPath of files) {
				const json = parse(await readFile(jsonPath, { encoding: 'utf-8' }));
				const isValid = validator(json);
				if (!isValid) {
					throw new Error(`${path.basename(jsonPath)} is invalid (${validator.schemaEnv.baseId})`);
				}
			}
		});
	}
});

/**
 * The keywords of `experimentalValues` / `experimentalTokens` are compared with the value folded to ASCII lowercase and
 * looked up as BCD keys (`generator/bcd.ts`): one with an uppercase letter or whitespace would never match. An empty
 * list is what the generator writes for an element on which BCD has shipped every keyword of a category's entry.
 */
test.each([
	['an uppercase letter', { experimentalValues: ['Messages'] }, false],
	['whitespace', { experimentalTokens: ['a b'] }, false],
	['no keyword', { experimentalTokens: [] }, true],
])('the schema takes an experimental keyword list with %s: %s', async (_, attr, valid) => {
	const validator = new Ajv({ schemas: [schemas.globalAttributes, schemas.attributes, schemas.types] }).getSchema(
		schemas.globalAttributes.$id,
	);
	const source = parse(
		await readFile(path.resolve(__dirname, '..', 'src', 'spec-common.attributes.jsonc'), { encoding: 'utf-8' }),
	);
	const withDir = dir => ({ ...source, '#HTMLGlobalAttrs': { ...source['#HTMLGlobalAttrs'], dir } });
	expect(validator(withDir({ ...source['#HTMLGlobalAttrs'].dir, experimentalValues: ['messages'] }))).toBe(true);
	expect(validator(withDir({ ...source['#HTMLGlobalAttrs'].dir, ...attr }))).toBe(valid);
});

test('the sources write one experimental keyword or more in a list', async () => {
	const srcDir = path.resolve(__dirname, '..', 'src');
	const [elements, categories] = await Promise.all([
		getElements(path.join(srcDir, 'spec.*.jsonc')),
		getGlobalAttrs(path.join(srcDir, 'spec-common.attributes.jsonc')),
	]);
	const entries = [
		...elements.flatMap(el =>
			Object.entries(el.attributes ?? {}).map(([name, attr]) => [`${el.name}[${name}]`, attr]),
		),
		...Object.entries(categories).flatMap(([category, attrs]) =>
			Object.entries(attrs).map(([name, attr]) => [`${category}[${name}]`, attr]),
		),
	];
	const empty = entries
		.filter(([, attr]) => [attr.experimentalValues, attr.experimentalTokens].some(list => list?.length === 0))
		.map(([where]) => where);
	expect(empty).toStrictEqual([]);
});

/**
 * The enumerated attributes of the data, with where they are: an element's and a category of the global attributes.
 *
 * @returns Pairs of `Element[name]` (or `#Category[name]`) and the attribute
 */
function allAttributes() {
	return [
		...htmlSpec.specs.flatMap(el =>
			Object.entries(el.attributes ?? {}).map(([name, attr]) => [`${el.name}[${name}]`, attr]),
		),
		...Object.entries(htmlSpec.def['#globalAttrs']).flatMap(([category, attrs]) =>
			Object.entries(attrs).map(([name, attr]) => [`${category}[${name}]`, attr]),
		),
	].filter(([, attr]) => typeof attr === 'object' && typeof attr.type === 'object' && !Array.isArray(attr.type));
}

/**
 * An experimental attribute is BCD's status of the implementation, not the specification's of the values, so
 * `provisionalDefaults` is what says that the defaults of an attribute may change (`no-default-value` reads it, not
 * `experimental`). An experimental attribute that has a default without it is one that a stable specification, or a
 * report that states the defaults outright, defines: the exceptions name each with its passage.
 */
const DEFAULTS_STATED_OUTRIGHT = [
	// https://html.spec.whatwg.org/multipage/input.html#attr-input-colorspace
	// > The attribute's missing value default and invalid value default are both the Limited sRGB state.
	'input[colorspace]',
	// https://immersive-web.github.io/model-element/#stagemode-attribute
	// > Its missing value default and invalid value default are the none state.
	'model[stagemode]',
	// https://html.spec.whatwg.org/multipage/scripting.html#attr-template-shadowrootslotassignment
	// > The attribute's missing value default and invalid value default are both the Named state.
	'template[shadowrootslotassignment]',
];

test('an experimental attribute with a default is marked provisionalDefaults, or its source states the default outright', () => {
	const unmarked = allAttributes()
		.filter(
			([, attr]) =>
				attr.experimental === true &&
				('missingValueDefault' in attr.type || 'invalidValueDefault' in attr.type) &&
				attr.type.provisionalDefaults !== true,
		)
		.map(([where]) => where);
	expect(unmarked.toSorted()).toStrictEqual(DEFAULTS_STATED_OUTRIGHT);
});

test('provisionalDefaults is written on an attribute of a proposal only: one that is experimental or nonStandard', () => {
	const stray = allAttributes()
		.filter(([, attr]) => attr.type.provisionalDefaults === true && !attr.experimental && !attr.nonStandard)
		.map(([where]) => where);
	expect(stray).toStrictEqual([]);
});

describe('the manual override of separator in the generator', () => {
	test.each(['1.1', '1.2', '1.3'])(
		'ARIA %s: aria-valuenow is required when focusable, aria-valuemin / aria-valuemax never',
		version => {
			const separator = htmlSpec.def['#aria'][version].roles.find(role => role.name === 'separator');
			const props = Object.fromEntries(
				separator.ownedProperties
					.filter(p => ['aria-valuenow', 'aria-valuemin', 'aria-valuemax'].includes(p.name))
					.map(p => [p.name, p]),
			);
			expect(props).toStrictEqual({
				'aria-valuenow': { name: 'aria-valuenow', required: true, requiredCondition: 'focusable' },
				'aria-valuemin': { name: 'aria-valuemin' },
				'aria-valuemax': { name: 'aria-valuemax' },
			});
		},
	);
});

/**
 * A hand-written `experimental: true` is for a feature that BCD lacks (`handWrittenExperimentalThatBCDHas` in
 * `generator/bcd.ts` says why); once the pinned BCD has the feature, take the flag out of the source and let BCD give it.
 * A keyword of `experimentalValues` / `experimentalTokens` (`<attribute>=<keyword>`) is taken out once BCD has it
 * without marking it experimental: the generator already leaves it out of the data.
 */
test('no source writes experimental: true for a feature that BCD has', async () => {
	const srcDir = path.resolve(__dirname, '..', 'src');
	const [specs, categories, bcd] = await Promise.all([
		getElements(path.join(srcDir, 'spec.*.jsonc')),
		getGlobalAttrs(path.join(srcDir, 'spec-common.attributes.jsonc')),
		loadBCD(),
	]);
	// A pattern that matches nothing checks nothing and passes: the source files are in `src/`.
	expect(specs.length).toBeGreaterThan(0);
	expect(Object.keys(categories).length).toBeGreaterThan(0);
	expect(
		handWrittenExperimentalThatBCDHas(specs, categories, bcd),
		'BCD has these features now: take "experimental": true (or, for <attribute>=<keyword>, the keyword of experimentalValues / experimentalTokens) out of their sources, regenerate, and let BCD give the flag',
	).toStrictEqual([]);
});
