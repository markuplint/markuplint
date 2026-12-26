import { expect, test } from 'vitest';

import { componentScanner } from './component-scanner.js';

const scan = (source: string) => componentScanner.scanComponent(source);

test('a root that only SVG has is of SVG', () => {
	expect(scan('<g fill="red"><slot /></g>')).toMatchObject({ rootElement: 'g', namespace: 'svg' });
	expect(scan('<div><slot /></div>')).toMatchObject({ rootElement: 'div', namespace: undefined });
});
