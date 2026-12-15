import { describe, expect, test } from 'vitest';

import { checkContentSecurityPolicy, checkRequiredCSP } from './check-content-security-policy.js';

const check = checkContentSecurityPolicy();

describe('valid per CSP3 §4 "Framework" serialized-policy grammar', () => {
	test('empty policy: ""', () => {
		expect(check('').matched).toBe(true);
	});

	test('single keyword-source: "default-src \'self\'"', () => {
		expect(check("default-src 'self'").matched).toBe(true);
	});

	test("multiple directives: \"default-src 'none'; script-src 'self' 'unsafe-inline'\"", () => {
		expect(check("default-src 'none'; script-src 'self' 'unsafe-inline'").matched).toBe(true);
	});

	test("scheme-source and keyword-source mixed: \"default-src https: data: 'unsafe-inline' 'unsafe-eval'\"", () => {
		expect(check("default-src https: data: 'unsafe-inline' 'unsafe-eval'").matched).toBe(true);
	});

	test('wildcard and host-source: "img-src *; media-src media1.com media2.com; script-src userscripts.example.com"', () => {
		expect(check('img-src *; media-src media1.com media2.com; script-src userscripts.example.com').matched).toBe(
			true,
		);
	});

	test('sandbox with no tokens is not allowed in meta: "sandbox"', () => {
		expect(check('sandbox').matched).toBe(false);
	});

	test('sandbox with tokens is not allowed in meta: "sandbox allow-forms allow-popups allow-scripts"', () => {
		expect(check('sandbox allow-forms allow-popups allow-scripts').matched).toBe(false);
	});

	test('require-trusted-types-for: "require-trusted-types-for \'script\'"', () => {
		expect(check("require-trusted-types-for 'script'").matched).toBe(true);
	});

	test('trusted-types with policy name only: "trusted-types myPolicy"', () => {
		expect(check('trusted-types myPolicy').matched).toBe(true);
	});

	test('trusted-types with allow-duplicates: "trusted-types myPolicy \'allow-duplicates\'"', () => {
		expect(check("trusted-types myPolicy 'allow-duplicates'").matched).toBe(true);
	});

	test('nonce-source: "script-src \'nonce-rAnd0m123\'"', () => {
		expect(check("script-src 'nonce-rAnd0m123'").matched).toBe(true);
	});

	test('hash-source (sha256/384/512): three directives', () => {
		expect(check("script-src 'sha256-47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU='").matched).toBe(true);
		expect(
			check("script-src 'sha384-OLBgp1GsljhM2TJ+sbHjaiH9txEUvgdDTAzHv2P24donTt6/529l+9Ua0vFImLlb'").matched,
		).toBe(true);
		expect(
			check(
				"script-src 'sha512-z4PhNX7vuL3xVChQ1m2AB9Yg5AULVxXcg/SpIdNs6c5H0NE8XYXysP+DGNKHfuwvY7kxvUdBeoGlODJ6+SfaPg=='",
			).matched,
		).toBe(true);
	});

	test('bare boolean directive: "upgrade-insecure-requests"', () => {
		expect(check('upgrade-insecure-requests').matched).toBe(true);
	});

	test('a fetch directive with no value at all: "default-src"', () => {
		expect(check('default-src').matched).toBe(true);
	});

	test('trusted-types wildcard: "trusted-types *"', () => {
		expect(check('trusted-types *').matched).toBe(true);
	});

	test('bare trusted-types with no policy list: "trusted-types"', () => {
		expect(check('trusted-types').matched).toBe(true);
	});

	test('report-uri is not allowed in meta', () => {
		expect(check('report-uri /csp-report-endpoint').matched).toBe(false);
	});

	test('report-to accepts any value (grammar not further validated)', () => {
		expect(check('report-to csp-endpoint-name').matched).toBe(true);
	});

	test('webrtc accepts any value (grammar not further validated)', () => {
		expect(check("webrtc 'allow'").matched).toBe(true);
	});

	test("a comma-separated policy list is not one policy: \"default-src 'self', script-src 'unsafe-inline'\"", () => {
		expect(check("default-src 'self', script-src 'unsafe-inline'").matched).toBe(false);
	});

	test('a comma-separated policy list with repeated directive across policies is not one policy', () => {
		expect(check("default-src 'none', default-src 'self', script-src 'unsafe-inline'").matched).toBe(false);
	});

	test('white space other than SPACE between tokens: TAB, LF, FF and CR', () => {
		// > required-ascii-whitespace = 1*( %x09 / %x0A / %x0C / %x0D / %x20 )
		// @see https://www.w3.org/TR/CSP3/#framework-infrastructure
		expect(check("default-src 'self'\n\timg-src https:;\r\nstyle-src\f'self'").matched).toBe(true);
	});

	test('a realistic multi-directive policy without frame-ancestors', () => {
		expect(
			check(
				"default-src 'none'; base-uri 'none'; script-src 'strict-dynamic' 'nonce-VVz1fXT3a0vl40s51oUfepWP2SS22WWFPA+HKdp5dUE=' https: 'unsafe-inline'; style-src 'self' 'nonce-VVz1fXT3a0vl40s51oUfepWP2SS22WWFPA+HKdp5dUE='; img-src 'self'; object-src 'none'; connect-src 'self'; frame-src 'none'; manifest-src 'self'; form-action 'self'; font-src 'self'; require-trusted-types-for 'script'; upgrade-insecure-requests",
			).matched,
		).toBe(true);
	});

	test('a realistic multi-directive policy, which holds frame-ancestors that meta does not allow', () => {
		expect(
			check(
				"default-src 'none'; base-uri 'none'; frame-ancestors 'self'; script-src 'strict-dynamic' 'nonce-VVz1fXT3a0vl40s51oUfepWP2SS22WWFPA+HKdp5dUE=' https: 'unsafe-inline'; style-src 'self' 'nonce-VVz1fXT3a0vl40s51oUfepWP2SS22WWFPA+HKdp5dUE='; img-src 'self'; object-src 'none'; connect-src 'self'; frame-src 'none'; manifest-src 'self'; form-action 'self'; font-src 'self'; require-trusted-types-for 'script'; upgrade-insecure-requests",
			).matched,
		).toBe(false);
	});
});

describe('invalid per CSP3 §4 "Framework" serialized-policy grammar', () => {
	test('unrecognized directive name: nu-validator fixture csp-invalid-directive-haswarn.html', () => {
		// nu message: 'Unrecognized directive invalid-directive'
		const result = check("default-src 'self'; invalid-directive 'none'");
		expect(result.matched).toBe(false);
		expect(result.matched || result.reason).toBe('doesnt-exist-in-enum');
	});

	test('unrecognized source-expression: nu-validator fixture csp-invalid-source-novalid.html', () => {
		// nu message: "Unrecognized source-expression 'invalid-keyword'"
		const result = check("default-src 'invalid-keyword'");
		expect(result.matched).toBe(false);
		expect(result.matched || result.reason).toBe('unexpected-token');
	});

	test('non-ASCII authority: nu-validator fixture csp-non-ascii-novalid.html', () => {
		// nu message: 'Content Security Policy must contain only ASCII characters.'
		const result = check("default-src 'self'; img-src https://例え.com");
		expect(result.matched).toBe(false);
		expect(result.matched || result.reason).toBe('syntax-error');
	});

	test('"\'none\'" combined with another source-expression is illegal', () => {
		const result = check("default-src 'none' 'self'");
		expect(result.matched).toBe(false);
		expect(result.matched || result.reason).toBe('illegal-combination');
	});

	test('a vertical tab is not white space in the grammar', () => {
		const result = check("default-src\v'self'");
		expect(result.matched).toBe(false);
		expect(result.matched || result.reason).toBe('syntax-error');
	});

	test('sandbox with an unrecognized token: sandbox is not allowed in meta', () => {
		const result = check('sandbox allow-nothing-such');
		expect(result.matched).toBe(false);
		expect(result.matched || result.reason).toBe('doesnt-exist-in-enum');
	});

	test('require-trusted-types-for with a non-"script" keyword', () => {
		const result = check("require-trusted-types-for 'style'");
		expect(result.matched).toBe(false);
		expect(result.matched || result.reason).toBe('doesnt-exist-in-enum');
	});

	test('require-trusted-types-for with no value', () => {
		const result = check('require-trusted-types-for');
		expect(result.matched).toBe(false);
		expect(result.matched || result.reason).toBe('missing-token');
	});

	test('upgrade-insecure-requests must not carry a value', () => {
		const result = check('upgrade-insecure-requests always');
		expect(result.matched).toBe(false);
		expect(result.matched || result.reason).toBe('extra-token');
	});

	test('a directive-name outside the ALPHA/DIGIT/"-" charset', () => {
		const result = check("default_src 'self'");
		expect(result.matched).toBe(false);
		expect(result.matched || result.reason).toBe('unexpected-token');
	});
});

describe('the content of meta[http-equiv=content-security-policy] per HTML', () => {
	// > Let policy be the result of executing Content Security Policy's parse a serialized Content Security Policy algorithm on the meta element's content attribute's value, with a source of "meta", and a disposition of "enforce".
	//
	// > For meta elements with an http-equiv attribute in the Content security policy state, the content attribute must have a value consisting of a valid Content Security Policy, but must not contain any report-uri, frame-ancestors, or sandbox directives.
	// @see https://html.spec.whatwg.org/multipage/semantics.html#attr-meta-http-equiv-content-security-policy

	test('one policy: a comma is not a policy separator', () => {
		const result = check("default-src 'self', script-src 'unsafe-inline'");
		expect(result).toMatchObject({ matched: false, reason: 'unexpected-comma', raw: ',', offset: 18 });
	});

	test.each([
		['report-uri /csp-report-endpoint', 'report-uri'],
		["frame-ancestors 'self'", 'frame-ancestors'],
		['sandbox allow-forms', 'sandbox'],
		['SANDBOX', 'SANDBOX'],
	])('a directive that meta must not contain: %s', (value, name) => {
		expect(check(`default-src 'self'; ${value}`)).toMatchObject({
			matched: false,
			reason: 'doesnt-exist-in-enum',
			partName: 'directive-name',
			raw: name,
			offset: 20,
			expects: [{ type: 'common', value: 'a directive other than report-uri, frame-ancestors and sandbox' }],
		});
	});
});

describe('checkRequiredCSP: the csp attribute of iframe', () => {
	// > A string (value) is a valid attribute value for a given element (element)'s csp attribute if all of the following statements are true:
	// @see https://w3c.github.io/webappsec-cspee/#csp-attribute
	const checkCSP = checkRequiredCSP();

	test.each([
		"script-src 'none'",
		"script-src 'self'; object-src 'none'; sandbox",
		'not-a-directive https://whatever.not-a-tld',
		"script-src 'none';",
		'a;;b',
		'a; ;b',
		"sandbox; script-src 'none'",
		"default-src 'self' ; img-src *",
		"script-src\t'self'\f'unsafe-inline'",
		'script-src ',
		'a\t;',
		'report-urix /r',
		`a ${'b'.repeat(4094)}`,
	])('valid: %j', value => {
		expect(checkCSP(value).matched).toBe(true);
	});

	// The grammar lets a directive value end with white space, and the section's conditions do not exclude it
	// (reported upstream as https://github.com/w3c/webappsec-cspee/issues/45; #5219 follows its outcome).
	test.each(["script-src 'none' ", "script-src 'self'; object-src 'none'\t"])(
		'valid: white space at the end of a directive value %j',
		value => {
			expect(checkCSP(value).matched).toBe(true);
		},
	);

	test.each([
		['', { reason: 'empty-token', raw: '', offset: 0 }],
		[
			`a ${'b'.repeat(4095)}`,
			{ reason: 'out-of-range', offset: 0, expects: [{ type: 'common', value: '4096 or fewer characters' }] },
		],
		['script-src *\nInjected-Header: XSS!', { reason: 'unexpected-newline', raw: '\n', offset: 12 }],
		["script-src 'none';\rimg-src *", { reason: 'unexpected-newline', raw: '\r', offset: 18 }],
		['💩', { reason: 'unexpected-token', partName: 'directive-name', raw: '💩', offset: 0 }],
		['a😀', { reason: 'unexpected-token', partName: 'directive-name', raw: '😀', offset: 1 }],
		["a 'x'😀", { reason: 'unexpected-token', raw: '😀', offset: 5 }],
		['a\u0000', { reason: 'unexpected-token', partName: 'directive-name', raw: '\u0000', offset: 1 }],
		['a;\t', { reason: 'unexpected-space', raw: '\t', offset: 2 }],
		['report-uri', { reason: 'doesnt-exist-in-enum', partName: 'directive-name', raw: 'report-uri', offset: 0 }],
		["script-src 'none' ☃", { reason: 'unexpected-token', raw: '☃', offset: 18 }],
		["script-src\v'none'", { reason: 'unexpected-token', partName: 'directive-name', raw: '\v', offset: 10 }],
		[' ', { reason: 'unexpected-space', raw: ' ', offset: 0 }],
		[" script-src 'none'", { reason: 'unexpected-space', raw: ' ', offset: 0 }],
		["script-src 'none';  ", { reason: 'unexpected-space', raw: '  ', offset: 18 }],
		[';script-src', { reason: 'missing-token', partName: 'directive-name', raw: ';', offset: 0 }],
		["script-src 'none', img-src *", { reason: 'unexpected-comma', raw: ',', offset: 17 }],
		[",script-src 'none'", { reason: 'unexpected-comma', raw: ',', offset: 0 }],
		["script-src'none'", { reason: 'unexpected-token', partName: 'directive-name', raw: "'", offset: 10 }],
		[
			'report-uri /r',
			{
				reason: 'doesnt-exist-in-enum',
				partName: 'directive-name',
				raw: 'report-uri',
				offset: 0,
				expects: [{ type: 'common', value: 'a directive other than report-uri and report-to' }],
			},
		],
		[
			"script-src 'none'; REPORT-TO x",
			{ reason: 'doesnt-exist-in-enum', partName: 'directive-name', raw: 'REPORT-TO', offset: 19 },
		],
	] as const)('invalid: %j', (value, expected) => {
		expect(checkCSP(value)).toMatchObject({ matched: false, ...expected });
	});
});
