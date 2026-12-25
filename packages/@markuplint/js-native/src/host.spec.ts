import { afterEach, describe, expect, test, vi } from 'vitest';

import manifest from '../package.json' with { type: 'json' };

import { host } from './host.js';
import { downloadWasm } from './web-container.js';

vi.mock('./web-container.js', () => ({ downloadWasm: vi.fn(() => '/a') }));

const report = process.report as NodeJS.ProcessReport & { excludeNetwork?: boolean };
const { excludeNetwork } = report;

afterEach(() => {
	report.excludeNetwork = excludeNetwork;
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
	vi.resetModules();
});

test('the host is this process', () => {
	expect(host).toMatchObject({
		platform: process.platform,
		arch: process.arch,
		version: manifest.version,
		isWebContainer: false,
	});
});

test('what is downloaded is of the version of this package', () => {
	expect(host.downloadWasm('b')).toBe('/a');
	expect(downloadWasm).toHaveBeenCalledWith('b', manifest.version);
});

test('WebContainer is told by the versions of the process', async () => {
	vi.stubGlobal('process', { ...process, versions: { ...process.versions, webcontainer: '1.2.3' } });
	vi.resetModules();
	const { host: other } = await import('./host.js');
	expect(other.isWebContainer).toBe(true);
});

describe('the C library is musl', () => {
	test.each([
		['when the report has a header without glibc', { header: { nodejsVersion: 'v26.0.0' } }, true],
		['not when it has the version of glibc', { header: { glibcVersionRuntime: '2.28' } }, false],
		// Bun and Deno have reports with less in them
		['not when it has no header', {}, false],
	])('%s', (_, given, expected) => {
		vi.spyOn(report, 'getReport').mockReturnValue(given);
		expect(host.isMusl()).toBe(expected);
	});

	test('without a look at the network, and what the user has set for the report stays', () => {
		report.excludeNetwork = false;
		const during: unknown[] = [];
		const getReport = vi.spyOn(report, 'getReport').mockImplementation(() => {
			during.push(report.excludeNetwork);
			return {};
		});
		host.isMusl();
		expect(report.excludeNetwork).toBe(false);
		getReport.mockImplementation(() => {
			throw new Error('a');
		});
		expect(() => host.isMusl()).toThrow('a');
		expect(during).toStrictEqual([true]);
		expect(report.excludeNetwork).toBe(false);
	});
});
