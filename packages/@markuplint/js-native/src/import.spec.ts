import { expect, test, vi } from 'vitest';

import { loadBinding } from './load.js';

vi.mock('./load.js', { spy: true });

// The reason is in the module JSDoc of `index.ts`: a failure would say that the parser is not installed
test('the first call loads the code, and not the import', async () => {
	const { parseJsx } = await import('./index.js');
	expect(loadBinding).not.toHaveBeenCalled();
	parseJsx('', () => 0);
	parseJsx('', () => 0);
	expect(loadBinding).toHaveBeenCalledTimes(1);
});
