// @ts-nocheck

// This script OVERWRITES `schemas/global-attributes.schema.json` and
// `schemas/attributes.schema.json`. Never hand-edit those two files — JSON
// cannot carry a "DO NOT MODIFY" header, and any manual change is blown away
// the next time this runs (`schema:json` / `yarn up:schema`). All edits must
// live in this file (or in ./global-attribute.data.ts for category and
// attribute lists).
//
// The `AttributeType` definition below `$ref`s `@markuplint/types`'s
// `types.schema.json`, which that package must generate first. When
// cross-package references may be stale, run `yarn up:schema` from the
// repository root (it regenerates packages in dependency order) instead of
// this package's `schema` script.

import fs from 'node:fs';
import path from 'node:path';

import { globalAttrs } from './global-attribute.data.js';

const defs = {};
const properties = {};
const select = {};
for (const key of Object.keys(globalAttrs)) {
	const _key = key.replace('#', '');
	const value = globalAttrs[key];
	defs[_key] = {
		type: 'string',
		enum: value.attrs,
	};
	properties[key] = {
		description: value.description,
		type: 'object',
		required: value.attrs,
		propertyNames: {
			$ref: `#/definitions/${_key}`,
		},
		patternProperties: {
			'.+': {
				$ref: './attributes.schema.json#/definitions/AttributeJSON',
			},
		},
	};
	switch (key) {
		case '#HTMLGlobalAttrs':
		case '#ARIAAttrs':
		case '#MathMLGlobalAttrs': {
			select[key] = {
				type: 'boolean',
			};
			break;
		}
		case '#GlobalEventAttrs': {
			select[key] = {
				oneOf: [
					{
						type: 'boolean',
					},
					{
						type: 'array',
						minItems: 0,
						uniqueItems: true,
						items: {
							$ref: `./global-attributes.schema.json#/definitions/${_key}`,
						},
					},
				],
			};
			break;
		}
		default: {
			select[key] = {
				type: 'array',
				minItems: 0,
				uniqueItems: true,
				items: {
					$ref: `./global-attributes.schema.json#/definitions/${_key}`,
				},
			};
		}
	}
}

fs.writeFileSync(
	path.resolve(import.meta.dirname, '..', 'schemas', 'global-attributes.schema.json'),
	JSON.stringify({
		definitions: {
			category: {
				type: 'string',
				enum: Object.keys(globalAttrs),
			},
			...defs,
		},
		type: 'object',
		additionalProperties: false,
		propertyNames: {
			$ref: '#/definitions/category',
		},
		required: Object.keys(globalAttrs),
		properties,
	}),
);

fs.writeFileSync(
	path.resolve(import.meta.dirname, '..', 'schemas', 'attributes.schema.json'),
	JSON.stringify({
		definitions: {
			AttributeName: {
				type: 'string',
				// A key ending with `-*` is a family of names (`msg-*`, as the HTML Standard writes `data-*`): every
				// attribute whose name is the part before `*` followed by one character or more. Its prefix is lowercase,
				// as no member of a family has an ASCII upper alpha. No namespaced family: `data-*` is in no namespace,
				// and no source needs one. A family is never required, Boolean or named by `requiredEither` (those
				// read a name as written: `require-attr`, `getBooleanAttrNames` of `@markuplint/ml-core`); the bundled
				// data is held to it by `test/structure.spec.mjs` of `@markuplint/html-spec`, an extended spec is not.
				pattern: '^(?:(?:xml|xlink):[a-z][a-zA-Z0-9-]*|[a-z][a-zA-Z0-9-]*|[a-z][a-z0-9-]*-\\*)$',
				description:
					"The name of the attribute, or, a lowercase prefix ending with `-*`, a family of names (`msg-*`): every attribute whose name is the part before `*` followed by one character or more, with no ASCII upper alpha and no `*`. An attribute that the data also has by its own name takes that entry, not the family's. A family is never required, Boolean or named by `requiredEither`.",
			},
			AttributeCondition: {
				$ref: '#/definitions/Selectors',
			},
			Selectors: {
				oneOf: [
					{
						type: 'string',
					},
					{
						type: 'array',
						minItems: 2,
						items: {
							type: 'string',
						},
					},
				],
			},
			AttributeType: {
				$ref: '../../types/types.schema.json#/definitions/type',
			},
			// #3685: ConditionalAttributeType lets an attribute declare different
			// value types depending on another attribute's value (e.g. `input[value]`
			// is a color when `type=color`, a URL when `type=url`). The type shipped
			// in v5.0 (#3685); runtime resolution is implemented in
			// `@markuplint/rules` (`input[value]` by `type` in #3598, `link[as]` by
			// `rel` in #3189).
			ConditionalAttributeType: {
				description:
					"Declares that an attribute value type depends on a condition (a CSS selector) matched against the owning element. Used when an attribute's valid values differ based on the value of another attribute — for example, `<input value>` is `<'color'>` when `type=color`, or a `URL` when `type=url`. Shipped type-only in v5.0 (#3685); validation logic is deferred to #3598 and #3189.",
				type: 'object',
				additionalProperties: false,
				required: ['condition', 'type'],
				properties: {
					condition: {
						$ref: '#/definitions/AttributeCondition',
					},
					type: {
						oneOf: [
							{
								$ref: '#/definitions/AttributeType',
							},
							{
								type: 'array',
								minItems: 1,
								uniqueItems: true,
								items: {
									$ref: '#/definitions/AttributeType',
								},
							},
						],
					},
				},
			},
			AttributeJSON: {
				type: 'object',
				additionalProperties: false,
				minProperties: 1,
				properties: {
					type: {
						oneOf: [
							{
								$ref: '#/definitions/AttributeType',
							},
							{
								type: 'array',
								minItems: 1,
								uniqueItems: true,
								items: {
									$ref: '#/definitions/AttributeType',
								},
							},
							{
								type: 'array',
								minItems: 1,
								uniqueItems: true,
								items: {
									$ref: '#/definitions/ConditionalAttributeType',
								},
							},
						],
					},
					defaultValue: { type: 'string' },
					sameValueAs: {
						type: 'string',
						description:
							'The name of another attribute of the same element whose value this attribute has to have, compared as ASCII case-insensitive strings: `xml:lang` of an HTML element has to have the value of `lang` (HTML Standard, "The lang and xml:lang attributes"). The presence of that attribute is the business of `condition`.',
					},
					clockValueNotGreaterThan: {
						type: 'string',
						description:
							'The name of another attribute of the same element whose value this attribute\'s value must not be greater than, both read as SMIL clock values: `min` of an SVG animation element must not be greater than `max` (SMIL Animation, "The min and max attributes"). A value that is not a clock value (`media`, `indefinite`) or that its own type rejects is not compared.',
					},
					// Status-flag semantics are documented on `ElementSpec`/`Attribute` in ../src/types/index.ts.
					deprecated: { type: 'boolean' },
					// A deprecation that depends on the element (the value of the attribute or another attribute),
					// as the "obsolete but conforming" features of the HTML Standard do: the attribute is deprecated
					// on an element that one of the selectors matches. `deprecated: true` is the unconditional one.
					deprecatedWhen: {
						allOf: [{ $ref: '#/definitions/Selectors' }],
						description:
							'Deprecated for the elements that one of the selectors matches, as the "obsolete but conforming" features of the HTML Standard are: they depend on the value of the attribute or on another attribute. `deprecated: true` is the unconditional one.',
					},
					// The keywords that a proposal adds to an attribute that is not experimental itself (`messages` of
					// `rel` of `link`): the value, or a token of the value, that is one of them is experimental. Keywords,
					// not selectors as `deprecatedWhen` has: the report names the keyword, and BCD's status of the keyword
					// (keyed beneath the attribute, `html.elements.link.rel.preload`) decides once BCD has it
					// (`@markuplint/html-spec`, `generator/bcd.ts`). Lowercase and without whitespace, as they are
					// compared with the value folded to ASCII lowercase and looked up as BCD keys. An empty list is what the
					// generator writes for an element on which BCD has shipped every keyword of a category's entry (the
					// sources write one keyword or more: `test/structure.spec.mjs` of `@markuplint/html-spec`).
					// `experimental: true` is the flag of the attribute itself.
					experimentalValues: {
						type: 'array',
						items: { type: 'string', pattern: '^[^A-Z\\t\\n\\f\\r ]+$' },
						description:
							'The keywords that are experimental as the whole value of the attribute, compared ASCII case-insensitively (an enumerated attribute): the keywords that a proposal adds to an attribute that is not experimental itself. `experimental: true` is the flag of the attribute itself.',
					},
					experimentalTokens: {
						type: 'array',
						items: { type: 'string', pattern: '^[^A-Z\\t\\n\\f\\r ]+$' },
						description:
							'The keywords that are experimental as a token of the value, a set of tokens separated by ASCII whitespace, compared ASCII case-insensitively: the keywords that a proposal adds to an attribute that is not experimental itself. `experimental: true` is the flag of the attribute itself.',
					},
					// `const: true`: a flag is written when it holds, never as `false`.
					// What the HTML Standard lists as non-conforming (obsolete.html §16.2), which `deprecated`
					// does not say: the attribute "must not be used by authors".
					obsolete: {
						const: true,
						description: 'Obsolete: removed from the specification and must not be used by authors.',
					},
					required: {
						oneOf: [
							{
								type: 'boolean',
							},
							{
								$ref: '#/definitions/AttributeCondition',
							},
						],
					},
					requiredEither: {
						type: 'array',
						items: {
							type: 'string',
						},
						description:
							'The other attributes, any of which satisfies the requirement of this one. An attribute of the list counts only where its own `condition` holds on the element (a condition that the markup does not decide counts).',
					},
					noUse: {
						type: 'boolean',
					},
					condition: {
						$ref: '#/definitions/AttributeCondition',
					},
					ineffective: {
						$ref: '#/definitions/Selectors',
						description:
							"Selectors of the elements on which the attribute has no effect. A condition on the value of the attribute itself (`[dur~='media']`) does not hold for a value known only at run time, which the selector would read as written (`dur={media}`).",
					},
					inherited: {
						type: 'boolean',
						description:
							'The CSS property that the attribute stands for is inherited: an element that leaves it out takes the value of its parent, so a value equal to the default value is not redundant.',
					},
					presentationAttribute: {
						type: 'boolean',
						description:
							'The attribute is a presentation attribute of SVG: its value is parsed as a value of the CSS property of the same name, so it accepts the CSS-wide keywords (`inherit`, `initial`, `unset`, `revert`, `revert-layer`) besides what its type says.',
					},
					animatable: {
						type: 'boolean',
					},
					experimental: {
						type: 'boolean',
					},
					// A flag is written when it holds. `false` is a decision against BCD's flag (the generator writes it
					// where an element takes back the flag that BCD gave a global attribute), as with `experimental`.
					nonStandard: {
						type: 'boolean',
						description: 'Non-standard: never part of any standard (vendor-specific or proprietary).',
					},
				},
			},
			GlobalAttributes: {
				type: 'object',
				additionalProperties: false,
				propertyNames: {
					type: 'string',
					enum: Object.keys(globalAttrs),
				},
				properties: {
					...select,
				},
			},
			Attributes: {
				type: 'object',
				additionalProperties: false,
				propertyNames: {
					$ref: '#/definitions/AttributeName',
				},
				patternProperties: {
					'.*': {
						$ref: '#/definitions/AttributeJSON',
					},
				},
			},
		},
		type: 'object',
		additionalProperties: false,
		required: ['tag', 'attributes'],
		properties: {
			tag: { type: 'string' },
			global: {
				$ref: '#/definitions/GlobalAttributes',
			},
			attributes: {
				$ref: '#/definitions/Attributes',
			},
		},
	}),
);
