import type { Host } from './load.js';

import { createRequire } from 'node:module';

import { downloadWasm } from './web-container.js';

const require = createRequire(import.meta.url);

const { version } = require('../package.json') as { readonly version: string };

/** Where this process runs. */
export const host: Host = {
	platform: process.platform,
	arch: process.arch,
	version,
	isWebContainer: 'webcontainer' in process.versions,
	isMusl,
	require,
	downloadWasm: name => downloadWasm(name, version),
};

function isMusl(): boolean {
	// `excludeNetwork` is not in the types. When it is not set, the report looks up the name of every address that the process
	// is connected to
	const report = process.report as NodeJS.ProcessReport & { excludeNetwork?: boolean };
	const { excludeNetwork } = report;
	report.excludeNetwork = true;
	try {
		const { header } = report.getReport() as { readonly header?: { readonly glibcVersionRuntime?: string } };
		return header !== undefined && header.glibcVersionRuntime === undefined;
	} finally {
		report.excludeNetwork = excludeNetwork;
	}
}
