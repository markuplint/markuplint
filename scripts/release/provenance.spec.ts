import { describe, expect, test } from 'vitest';

import { checkProvenance, readView, run } from './provenance.ts';

const answer = (status: number | string, stdout: string, stderr = '') => ({ status, stdout, stderr });
const view = (dist: object) => answer(0, JSON.stringify({ version: '5.12.0', dist }));
const errorView = (error: object) => answer(1, JSON.stringify({ error }));

const attested = view({
	attestations: {
		url: 'https://registry.npmjs.org/-/npm/v1/attestations/@markuplint%2fparser@5.12.0',
		provenance: { predicateType: 'https://slsa.dev/provenance/v1' },
	},
});

describe('what the registry says of a version', () => {
	test('it has its attestation', () => {
		expect(readView(attested)).toStrictEqual({ provenance: 'attested' });
	});

	test.each([
		['no attestation', { fileCount: 6 }],
		['attestations without a provenance', { attestations: { url: 'https://registry.npmjs.org/x' } }],
	])('it has none: %s', (_, dist) => {
		expect(readView(view(dist))).toStrictEqual({ provenance: 'unattested' });
	});

	test('it is not on the registry', () => {
		expect(readView(errorView({ code: 'E404' }))).toStrictEqual({ provenance: 'missing' });
	});

	test.each([
		[
			'another error of the registry',
			errorView({ code: 'E500', summary: '500 Internal Server Error' }),
			'500 Internal Server Error',
		],
		['an error without a summary', errorView({ code: 'ETIMEDOUT' }), 'ETIMEDOUT'],
		['what the command said', answer(127, '', 'npm: command not found\r\nsee the log'), 'npm: command not found'],
		['an answer that is not JSON', answer(1, 'Usage: npm view'), 'Usage: npm view'],
		['an answer that was cut off', answer('SIGTERM', '{\n\t"error": {'), '{'],
		['no answer', answer(1, ''), 'exit code 1'],
		['a command that was killed', answer('SIGTERM', ''), 'killed by SIGTERM'],
		['an empty answer of a command that ended well', answer(0, ''), 'exit code 0'],
		['an answer without the dist', answer(0, '{"version":"5.12.0"}'), '{"version":"5.12.0"}'],
	])('it cannot be told: %s', (_, result, reason) => {
		expect(readView(result)).toStrictEqual({ provenance: 'unchecked', reason });
	});
});

describe('the check of a release', () => {
	const specs = (count: number) => Array.from({ length: count }, (_, i) => `@markuplint/p${i}@5.12.0`);

	test.each([1, 8, 9, 17])('every one of %i versions is asked for, and passes with its attestation', async count => {
		const asked: string[] = [];
		const result = await checkProvenance('5.12.0', specs(count), spec => {
			asked.push(spec);
			return Promise.resolve(attested);
		});
		expect(asked).toStrictEqual(specs(count));
		expect(result).toStrictEqual({
			passed: true,
			report: `lerna.json is at 5.12.0.\nAll ${count} versions have a provenance attestation.`,
		});
	});

	test('each kind of problem is told apart, and one that could not be asked hides no other', async () => {
		const answers: Record<string, ReturnType<typeof answer>> = {
			'markuplint@5.12.0': attested,
			'@markuplint/a@5.12.0': view({}),
			'@markuplint/b@5.12.0': errorView({ code: 'E404' }),
			'@markuplint/c@5.12.0': errorView({ code: 'ETIMEDOUT' }),
			'@markuplint/d@5.12.0': view({}),
		};
		const result = await checkProvenance('5.12.0', Object.keys(answers), spec => Promise.resolve(answers[spec]!));
		expect(result).toStrictEqual({
			passed: false,
			report: [
				'lerna.json is at 5.12.0.',
				'Published without provenance:',
				'  @markuplint/a@5.12.0',
				'  @markuplint/d@5.12.0',
				'Not on the registry (a published version can take minutes to appear):',
				'  @markuplint/b@5.12.0',
				'Could not be checked (run the command again):',
				'  @markuplint/c@5.12.0: ETIMEDOUT',
			].join('\n'),
		});
	});

	test('it does not pass by asking for nothing', async () => {
		await expect(checkProvenance('5.12.0', [], () => Promise.resolve(attested))).resolves.toStrictEqual({
			passed: false,
			report: 'lerna.json is at 5.12.0.\nNo published package was found.',
		});
	});
});

// `echo` and `exit` are the same in the shells of Windows and of the others
describe('a command', () => {
	test('what it printed, when it ended well', async () => {
		const { status, stdout } = await run('echo out');
		expect([status, stdout.trim()]).toStrictEqual([0, 'out']);
	});

	test('its exit code and what it said, when it failed', async () => {
		const { status, stderr } = await run('echo err 1>&2 && exit 3');
		expect([status, stderr.trim()]).toStrictEqual([3, 'err']);
	});
});
