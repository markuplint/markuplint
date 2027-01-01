import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type {
	Expression,
	ExpressionStatement,
	Node,
	ObjectLiteralElementLike,
	PropertyAssignment,
} from 'typescript/ast';
import { isObjectLiteralExpression, isPropertyAssignment, isStringLiteral } from 'typescript/ast';
import { describe, expect, test } from 'vitest';

import type { Citation } from './types.ts';

import { parseSpecUrl } from './collect.ts';
import { definitionCitations, elementSourcePath } from './definition.ts';
import { collectAll, collectFiles, listCitingFiles } from './discover.ts';
import { parseSource } from './extract-source.ts';

const root = fileURLToPath(new URL('../../', import.meta.url));
const files = listCitingFiles(root);
const { citations } = await collectFiles(root, files);
const definitions = definitionCitations(citations);
const cited = new Set((await collectAll(root)).citations.map(c => `${c.page}#${c.fragment}`));

type Element = { readonly name: string; readonly cite?: string };
const { specs } = JSON.parse(readFileSync(join(root, 'packages/@markuplint/html-spec/index.json'), 'utf8')) as {
	readonly specs: readonly Element[];
};

/** An element whose source file the monitor reads cites its definition there; one whose file is not tracked yet has only its `cite`. */
const withSource = specs.filter(s => files.some(f => f.path === elementSourcePath(s.name)));
const withoutSource = specs.filter(s => !withSource.includes(s));

/**
 * The elements whose definition is a section that is named after another: the specification defines them together
 * (`text` and `tspan` in SVG 2, `semantics` and its two annotations in MathML Core, `mmultiscripts` and its
 * `mprescripts`; in SVG 1.1, `altGlyphDef` with `altGlyphItem` and `glyphRef`, `hkern` with `vkern`, `font-face-uri` with
 * `font-face-format`). The section is pinned, so that moving the citation away from it fails as any other mismatch does.
 */
const SHARED_SECTIONS: Readonly<Record<string, string>> = {
	acronym: 'non-conforming-features',
	applet: 'non-conforming-features',
	bgsound: 'non-conforming-features',
	dir: 'non-conforming-features',
	frameset: 'non-conforming-features',
	isindex: 'non-conforming-features',
	listing: 'non-conforming-features',
	nextid: 'non-conforming-features',
	noembed: 'non-conforming-features',
	param: 'non-conforming-features',
	plaintext: 'non-conforming-features',
	strike: 'non-conforming-features',
	xmp: 'non-conforming-features',
	'mml:annotation': 'semantics-and-presentation',
	'mml:annotation-xml': 'semantics-and-presentation',
	'mml:mprescripts': 'prescripts-and-tensor-indices-mmultiscripts',
	'svg:tspan': 'TextElement',
	'svg:altGlyphDef': 'AlternateGlyphDefinitions',
	'svg:altGlyphItem': 'AlternateGlyphDefinitions',
	'svg:glyphRef': 'AlternateGlyphDefinitions',
	'svg:hkern': 'KernElements',
	'svg:vkern': 'KernElements',
	'svg:font-face-format': 'FontFaceURIElement',
};

/**
 * Whether a fragment names the element: one of its words is the name, or the name followed by `Element` (SVG 2). SVG
 * 1.1 drops the hyphens of a name in its fragments (`#FontFaceSrcElement` of `font-face-src`).
 */
const namesElement = (fragment: string, local: string) =>
	fragment
		.toLowerCase()
		.split(/[^\da-z]+/)
		.some(word => [local, local.replaceAll('-', '')].some(name => word === name || word === `${name}element`));

const firstLine = (path: string) => readFileSync(join(root, path), 'utf8').split('\n', 1)[0] ?? '';

/**
 * The weekly monitor, which reads the section itself, is what notices that the specification reworded the definition
 * of an element. These tests hold, offline, the part of that promise that does not need the network: every element
 * of the generated data cites the section that defines it, on the first line of its source file, at a URL that the
 * monitor reads; an element whose source file is not tracked yet has a `cite` that a tracked file cites. Whether the section holds
 * enough text to be one is the monitor's own check (`anchor-thin`), which needs the page.
 */
describe('every element cites the section that defines it', () => {
	test('[coverage-001] the source file of an element opens with a comment that cites a URL', () => {
		const missing = withSource
			.map(s => elementSourcePath(s.name))
			.filter(path => !/^\/\/ https?:\/\/\S+$/.test(firstLine(path)))
			.map(path => `${path}: the first line is \`${firstLine(path)}\``);
		expect(missing).toStrictEqual([]);
	});

	test('[coverage-002] that URL is one that the monitor reads', () => {
		const unread = withSource
			.map(s => elementSourcePath(s.name))
			.filter(path => /^\/\/ https?:\/\/\S+$/.test(firstLine(path)) && !definitions.has(path))
			.map(path => `${path}: ${firstLine(path)}`);
		expect(unread).toStrictEqual([]);
	});

	test('[coverage-003] it names a section by its fragment, not the whole page', () => {
		const loose = [...definitions.values()]
			.filter(c => c.fragment === null)
			.map(c => `${c.file}:${c.line} ${c.url}`);
		expect(loose).toStrictEqual([]);
	});

	test("[coverage-004] the `cite` of an element without a source file is a section that the monitor reads, at the element's own term where the specification has one", () => {
		const unread = withoutSource
			.filter(s => {
				const parsed = s.cite === undefined ? null : parseSpecUrl(s.cite);
				if (parsed === null || parsed.fragment === null || !cited.has(`${parsed.page}#${parsed.fragment}`)) {
					return true;
				}
				return parsed.fragment !== s.name && parsed.fragment !== 'non-conforming-features';
			})
			.map(s => `${s.name} cite=${s.cite ?? '(none)'}`);
		expect(unread).toStrictEqual([]);
	});

	test('[coverage-005] the section that an element cites is named after it, unless the specification defines it together with another', () => {
		const mismatched = withSource.flatMap(s => {
			const citation = definitions.get(elementSourcePath(s.name));
			if (citation === undefined || citation.fragment === null) {
				return [];
			}
			const shared = SHARED_SECTIONS[s.name];
			const local = s.name.slice(s.name.indexOf(':') + 1).toLowerCase();
			const fits = shared === undefined ? namesElement(citation.fragment, local) : citation.fragment === shared;
			return fits ? [] : [`${s.name}: ${citation.url}`];
		});
		expect(mismatched).toStrictEqual([]);
	});
});

/**
 * A fragment that names the definition of one attribute: HTML (`attr-`, `handler-`, `the-<name>-attribute`), SVG and
 * the CSS WG drafts (`attrdef-`, `element-attrdef-`, SVG 2's `<Name>Attribute`), SMIL (`adef-`), the event handlers of
 * CSS Animations and Transitions (`dom-<interface>-on…`), and a presentation attribute's property (`propdef-`).
 */
const ATTRIBUTE_DFN =
	/^(?:attr-|attrdef-|element-attrdef-|handler-|propdef-|adef-|dom-[a-z]+-on)|-attribute$|^[A-Z][A-Za-z]*Attribute$/;

/**
 * Whether `fragment`, one of the forms of `ATTRIBUTE_DFN`, names the attribute `name`. Compared lowercased, because
 * anchors are lowercase where names are not (`clipPathUnits` → `#element-attrdef-clippath-clippathunits`), and also
 * without the colon, which the anchors of a namespaced attribute drop (`xlink:href` → `…-feimage-xlinkhref`). SVG 2
 * spells an event attribute `On<Name>EventAttribute`.
 */
function namesAttribute(fragment: string, name: string) {
	const anchor = fragment.toLowerCase();
	return [name.toLowerCase(), name.toLowerCase().replace(':', '')].some(n => {
		if (anchor.endsWith(`-${n}`) || anchor === `${n}-attribute` || anchor.endsWith(`-${n}-attribute`)) {
			return true;
		}
		if (anchor.replaceAll('-', '') === `${n}attribute`) {
			return true;
		}
		return ['Attribute', 'EventAttribute'].some(suffix => {
			const tail = fragment.slice(fragment.length - n.length - suffix.length);
			return /^[A-Z]/.test(tail) && tail.toLowerCase() === `${n}${suffix.toLowerCase()}`;
		});
	});
}

/**
 * The attributes whose definition is a kind of attribute that the specification defines once for several: the anchor
 * names the kind, not the attribute. Pinned, so that moving the citation away fails as any other mismatch does.
 */
const KIND_SECTIONS: Readonly<Record<string, string>> = {
	// https://html.spec.whatwg.org/multipage/urls-and-fetching.html#cors-settings-attribute
	// > A CORS settings attribute is an enumerated attribute with the following keywords and states:
	crossorigin: 'cors-settings-attribute',
};

type AttributeKey = {
	readonly name: string;
	readonly line: number;
	readonly firstMemberLine: number | null;
};

/**
 * The attributes a source of the data defines, with the line of each key: the members of `attributes` in an element's
 * source, the members of each category in `spec-common.attributes.jsonc`. Read from the structure, so that a key that
 * is not an attribute (a condition under `aria`, `type`) is never taken for one. A source that does not parse as an
 * object throws, so that the guard cannot pass by reading nothing.
 */
async function attributeKeys(path: string, text: string): Promise<AttributeKey[]> {
	// The sources are JSON with comments, and the parser reads them as JSON by the name
	const source = await parseSource('source.json', text);
	const top = (source.statements[0] as ExpressionStatement | undefined)?.expression;
	if (top === undefined || !isObjectLiteralExpression(top)) {
		throw new Error(`${path} is not a JSON object`);
	}
	const lineOf = (node: Node) => source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
	const keyName = (property: ObjectLiteralElementLike) =>
		isPropertyAssignment(property) && isStringLiteral(property.name) ? property.name.text : null;
	const membersOf = (object: Expression) =>
		isObjectLiteralExpression(object)
			? object.properties.filter((p): p is PropertyAssignment => keyName(p) !== null)
			: [];
	const groups = path.endsWith('/spec-common.attributes.jsonc')
		? membersOf(top).map(category => category.initializer)
		: membersOf(top)
				.filter(p => keyName(p) === 'attributes')
				.map(p => p.initializer);
	return groups.flatMap(group =>
		membersOf(group).map(attribute => {
			const first = isObjectLiteralExpression(attribute.initializer)
				? attribute.initializer.properties[0]
				: undefined;
			return {
				name: keyName(attribute) ?? '',
				line: lineOf(attribute),
				firstMemberLine: first === undefined ? null : lineOf(first),
			};
		}),
	);
}

/**
 * The first line of the run of `//` lines that ends right above line `line` (1-based); `line` itself when the line
 * above is not a comment, so that nothing above a blank or a code line is taken.
 */
function commentRunStart(line: number, lines: readonly string[]) {
	let top = line;
	while (top > 1 && lines[top - 2]?.trim().startsWith('//')) {
		top--;
	}
	return top;
}

/**
 * The citations of one file (`inFile`) that document one attribute: the ones on the run of `//` lines right above its
 * key, or, when the monitor reads none there, the ones inside its object before its first member.
 */
function attributeCitations(
	key: AttributeKey,
	lines: readonly string[],
	inFile: readonly Pick<Citation, 'line' | 'url' | 'fragment'>[],
) {
	const top = commentRunStart(key.line, lines);
	const above = inFile.filter(c => c.line >= top && c.line < key.line);
	if (above.length > 0 || key.firstMemberLine === null) {
		return above;
	}
	const end = key.firstMemberLine;
	return inFile.filter(c => c.line > key.line && c.line < end);
}

const ATTRIBUTE_SOURCES = files
	.map(f => f.path)
	.filter(path => /^packages\/@markuplint\/html-spec\/src\/spec[.-][^/]*\.jsonc$/.test(path));

/** Every attribute of the sources with the attribute-definition citations that document it. */
const attributeDefinitionReads = ATTRIBUTE_SOURCES.map(async path => {
	const text = readFileSync(join(root, path), 'utf8');
	const lines = text.split('\n');
	const inFile = citations.filter(c => c.file === path);
	return (await attributeKeys(path, text)).flatMap(key =>
		attributeCitations(key, lines, inFile)
			.filter(c => c.fragment !== null && ATTRIBUTE_DFN.test(c.fragment))
			.map(c => ({ path, key, citation: c })),
	);
});
const attributeDefinitionCitations = (await Promise.all(attributeDefinitionReads)).flat();

describe('every attribute cites the definition of that attribute', () => {
	/**
	 * The monitor checks that a cited anchor exists and that the quoted text is in its section; it does not know which
	 * key a comment documents. Two attributes whose citations were swapped (`muted` / `controls`) pass it, so the name
	 * is checked here: a citation of an attribute's definition beside an attribute names that attribute. Only the
	 * attribute's name is compared, not the element in the anchor: a definition shared by several elements
	 * (`#attr-fs-action`, `#attr-dim-width`) names none of them. A comment that has to cite another attribute's
	 * definition goes elsewhere in the file; a definition shared by attributes under the name of their kind goes in
	 * `KIND_SECTIONS`.
	 */
	test('[coverage-006] a citation of an attribute definition above or at the start of an attribute names that attribute', () => {
		const mismatched = attributeDefinitionCitations
			.filter(
				({ key, citation }) =>
					!namesAttribute(citation.fragment!, key.name) && KIND_SECTIONS[key.name] !== citation.fragment,
			)
			.map(({ path, key, citation }) => `${path}:${key.line} ${key.name}: ${citation.url}`);
		expect(mismatched).toStrictEqual([]);
		// The guard reads the data: the sources and a known citation (a lower bound, so that adding attributes does not fail it).
		expect(ATTRIBUTE_SOURCES.length).toBeGreaterThan(250);
		expect(attributeDefinitionCitations.length).toBeGreaterThanOrEqual(500);
		expect(
			attributeDefinitionCitations
				.filter(({ path, key }) => path.endsWith('/spec-common.attributes.jsonc') && key.name === 'muted')
				.map(({ citation }) => citation.url),
		).toStrictEqual(['https://html.spec.whatwg.org/multipage/media.html#attr-media-muted']);
	});

	test('[coverage-007] the comments of an attribute are the run of `//` lines right above its key, and none above a blank or a code line', () => {
		const lines = [
			'{',
			'// https://example.com/#attr-foo',
			'"foo": { "type": "Boolean" },',
			'"bar": {',
			'// one',
			'// two',
			'"baz": {',
			'// cite',
			'',
			'"qux": {',
		];
		expect(commentRunStart(3, lines)).toBe(2);
		expect(commentRunStart(4, lines)).toBe(4);
		expect(commentRunStart(7, lines)).toBe(5);
		expect(commentRunStart(10, lines)).toBe(10);
		expect(commentRunStart(1, lines)).toBe(1);
	});

	test('[coverage-008] an attribute without a citation above it is documented by the comments at the start of its object, and only those', async () => {
		const text = [
			'{',
			'\t"attributes": {',
			'\t\t// https://example.com/#attr-x-alpha',
			'\t\t"alpha": { "type": "Boolean" },',
			'\t\t"beta": {',
			'\t\t\t// https://example.com/#attr-x-beta',
			'\t\t\t"type": "Boolean",',
			'\t\t\t// https://example.com/#attr-x-later',
			'\t\t\t"condition": "[x]"',
			'\t\t},',
			'\t\t"aria": { "conditions": { "[x]": {} } }',
			'\t}',
			'}',
		].join('\n');
		const inFile = [3, 6, 8].map(line => {
			const url = text.split('\n')[line - 1]!.trim().slice(3);
			return { line, url, fragment: url.slice(url.indexOf('#') + 1) };
		});
		const keys = await attributeKeys('packages/@markuplint/html-spec/src/spec.x.jsonc', text);
		expect(keys.map(k => k.name)).toStrictEqual(['alpha', 'beta', 'aria']);
		expect(keys.map(key => attributeCitations(key, text.split('\n'), inFile).map(c => c.fragment))).toStrictEqual([
			['attr-x-alpha'],
			['attr-x-beta'],
			[],
		]);
	});

	test('[coverage-009] the name is compared lowercased, with or without its colon, in each form of anchor', () => {
		expect(namesAttribute('element-attrdef-clippath-clippathunits', 'clipPathUnits')).toBe(true);
		expect(namesAttribute('element-attrdef-feimage-xlinkhref', 'xlink:href')).toBe(true);
		expect(namesAttribute('the-hidden-attribute', 'hidden')).toBe(true);
		expect(namesAttribute('PathLengthAttribute', 'pathLength')).toBe(true);
		expect(namesAttribute('OnBeginEventAttribute', 'onbegin')).toBe(true);
		expect(namesAttribute('attr-media-controls', 'muted')).toBe(false);
		expect(namesAttribute('attr-media-muted', 'ted')).toBe(false);
	});
});
