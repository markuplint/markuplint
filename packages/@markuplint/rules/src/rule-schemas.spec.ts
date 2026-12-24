import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { expect, test } from 'vitest';

const srcDir = path.dirname(fileURLToPath(import.meta.url));

/** The files that the website and the editors show the description of each rule from */
const files = readdirSync(srcDir, { recursive: true, encoding: 'utf8' }).filter(file =>
	/(?:^|[/\\])(?:schema\.json|README(?:\.ja)?\.md)$/.test(file),
);

test('no file of a rule has a placeholder of the template that it was made from', () => {
	expect(files.length).toBeGreaterThan(0);
	const left = files.filter(file => /__[A-Z]+(?:_[A-Z]+)*__/.test(readFileSync(path.join(srcDir, file), 'utf8')));
	expect(left).toStrictEqual([]);
});
