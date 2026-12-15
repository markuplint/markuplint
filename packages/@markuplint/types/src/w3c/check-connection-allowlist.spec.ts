import { test, expect } from 'vitest';

import { checkConnectionAllowlist } from './check-connection-allowlist.js';

// > A string (value) is a valid connectionAllowlist attribute value given a requirement parent required if all of the following are true:
// @see https://w3c.github.io/connection-allowlists/#embedded-enforcement-checking
const check = checkConnectionAllowlist();

test.each([
	'(response-origin)',
	'("https://example.com/*" response-origin);redirects=block;webrtc=block;report-to=endpoint;x=1',
	'(response-origin);webrtc=block',
	'()',
	'(response-origin;x=1)',
	'("https://a.example/*";p "b")',
	'(response-origin);redirects=allow;webrtc=allow;report-to=e;x="y";y',
	// The last value of a key is the one a browser reads.
	'(response-origin);redirects="x";redirects=block',
	// Any token other than block means allow.
	'(response-origin);redirects=blokc',
	'(), ("https://example.com/*")',
	// 4096 characters.
	`("${'a'.repeat(4092)}")`,
])('valid: %j', value => {
	expect(check(value).matched).toBe(true);
});

const EXPECTS_INNER_LIST = [{ type: 'common', value: 'an inner list' }];
const EXPECTS_ENTRY = [{ type: 'common', value: 'a URL pattern string or response-origin' }];
const EXPECTS_TOKEN = [{ type: 'common', value: 'a token' }];

test.each([
	['', { reason: 'empty-token', raw: '', offset: 0 }],
	[
		// 4097 characters.
		`("${'a'.repeat(4093)}")`,
		{ reason: 'out-of-range', offset: 0, expects: [{ type: 'common', value: '4096 or fewer characters' }] },
	],
	[' ', { reason: 'missing-token', raw: '', offset: 0, expects: EXPECTS_INNER_LIST }],
	['response-origin', { reason: 'unexpected-token', raw: 'response-origin', offset: 0, expects: EXPECTS_INNER_LIST }],
	['(response-origin), b', { reason: 'unexpected-token', raw: 'b', offset: 19, expects: EXPECTS_INNER_LIST }],
	// An unquoted URL pattern is a Token, which a browser drops.
	[
		'(https://example.com/*)',
		{ reason: 'unexpected-token', raw: 'https://example.com/*', offset: 1, expects: EXPECTS_ENTRY },
	],
	['(1)', { reason: 'unexpected-token', raw: '1', offset: 1, expects: EXPECTS_ENTRY }],
	['(Response-Origin)', { reason: 'unexpected-token', raw: 'Response-Origin', offset: 1, expects: EXPECTS_ENTRY }],
	['(), b', { reason: 'unexpected-token', raw: 'b', offset: 4, expects: EXPECTS_INNER_LIST }],
	['("é")', { reason: 'unexpected-token', raw: 'é', offset: 2 }],
	// > If key is redirects and value is a token:
	// @see https://w3c.github.io/connection-allowlists/#parsing
	[
		'(response-origin);redirects="block"',
		{ reason: 'unexpected-token', raw: '"block"', offset: 28, expects: EXPECTS_TOKEN },
	],
	['(response-origin);webrtc', { reason: 'unexpected-token', raw: 'webrtc', offset: 18, expects: EXPECTS_TOKEN }],
	['(response-origin);report-to=1', { reason: 'unexpected-token', raw: '1', offset: 28, expects: EXPECTS_TOKEN }],
	['(response-origin', { reason: 'missing-token', raw: '', offset: 16 }],
	['(response-origin);Redirects=block', { reason: 'unexpected-token', raw: 'R', offset: 18 }],
] as const)('invalid: %j', (value, expected) => {
	expect(check(value)).toMatchObject({ matched: false, ...expected });
});
