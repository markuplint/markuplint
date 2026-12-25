import assert from 'node:assert';
import test from 'node:test';

// eslint-disable-next-line import/no-extraneous-dependencies
import { MLEngine } from 'markuplint';

void test('ts', async () => {
	const file = await MLEngine.toMLFile('../../fixture/002.html');

	if (!file) {
		throw new Error('File not found');
	}

	const engine = new MLEngine(file, {
		locale: 'en',
	});
	const result = await engine.exec();

	assert.equal(result?.violations.length, 6);
});

void test('JSX, whose parser has native code for the platform', async () => {
	const engine = await MLEngine.fromCode('const a = <span><div>{b}</div></span>;', {
		name: 'a.jsx',
		locale: 'en',
		config: {
			parser: { '\\.jsx$': '@markuplint/jsx-parser' },
			rules: { 'permitted-contents': true },
		},
	});
	const result = await engine.exec();

	assert.deepEqual(
		result?.violations.map(({ ruleId, line, col, raw }) => ({ ruleId, line, col, raw })),
		[{ ruleId: 'permitted-contents', line: 1, col: 17, raw: '<div>' }],
	);
});
