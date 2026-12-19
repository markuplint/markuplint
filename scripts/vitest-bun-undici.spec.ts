import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { gzipSync } from 'node:zlib';

import { JSDOM } from 'jsdom';
import { test, expect } from 'vitest';

import config from '../vitest.config.ts';

// Only the Bun job of the nightly tests can fail these: Node.js has the real `undici`.
// See `vitest-bun-undici.ts` for what they guard.
test('JSDOM can be constructed when the built-in undici of the runtime lacks decompress', () => {
	const { window } = new JSDOM('<p>a</p>');
	expect(window.document.body.innerHTML).toBe('<p>a</p>');
});

test('JSDOM.fromURL() reads a gzip response and the stylesheet it links', async () => {
	const server = createServer((request, response) => {
		const css = request.url === '/a.css';
		response.writeHead(200, { 'content-type': css ? 'text/css' : 'text/html', 'content-encoding': 'gzip' });
		response.end(gzipSync(css ? 'p{color:red}' : '<link rel="stylesheet" href="/a.css"><p>a</p>'));
	});
	await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
	try {
		const { port } = server.address() as AddressInfo;
		const dom = await JSDOM.fromURL(`http://127.0.0.1:${port}/`, { resources: 'usable' });
		if (dom.window.document.readyState !== 'complete') {
			await new Promise(resolve => dom.window.addEventListener('load', resolve));
		}
		expect(dom.window.document.querySelector('p')?.textContent).toBe('a');
		expect(dom.window.document.styleSheets).toHaveLength(1);
	} finally {
		server.closeAllConnections();
		server.close();
	}
});

test('vitest.config.ts loads the setup file', () => {
	expect(config.test?.setupFiles).toContain('./scripts/vitest-bun-undici.ts');
});
