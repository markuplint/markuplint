// Spawns the built binary, as Claude Code, OpenCode and Neovim do, to cover the `--stdio` path
// that `server.spec.ts` (in-memory streams) and the VS Code extension (IPC) never take.
import type { ChildProcessWithoutNullStreams } from 'node:child_process';
import type { InitializeResult, PublishDiagnosticsParams } from 'vscode-languageserver';

import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import { createMessageConnection, StreamMessageReader, StreamMessageWriter } from 'vscode-jsonrpc/node';
import { afterEach, expect, onTestFailed, test } from 'vitest';

const binPath = path.resolve(import.meta.dirname, '../../bin/markuplint-language-server.mjs');

const cleanups: (() => void)[] = [];

afterEach(() => {
	for (const cleanup of cleanups.splice(0)) {
		cleanup();
	}
});

/**
 * Makes a workspace that has no markuplint, so that the server runs the one that it is built with. It has an empty
 * `node_modules`: without one in the directory that it looks in or above, Bun installs a package that is not found,
 * and the server would run the markuplint of npm.
 *
 * @see https://bun.com/docs/runtime/auto-install
 */
function makeWorkspace() {
	const root = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'markuplint-language-server-stdio-')));
	cleanups.push(() => rmSync(root, { recursive: true, force: true }));
	mkdirSync(path.join(root, 'node_modules'));
	return root;
}

/**
 * Splits raw stdout into LSP frames and throws on any byte that is not part of one.
 */
function parseFrames(stdout: Buffer) {
	const bodies: unknown[] = [];
	let offset = 0;
	while (offset < stdout.length) {
		const headerEnd = stdout.indexOf('\r\n\r\n', offset);
		const header = stdout.subarray(offset, headerEnd === -1 ? stdout.length : headerEnd).toString('utf8');
		const length = /^Content-Length: (\d+)(?:\r\n[^\r\n]+)*$/.exec(header)?.[1];
		if (headerEnd === -1 || length === undefined) {
			throw new Error(`Not an LSP frame at byte ${offset}: ${JSON.stringify(header.slice(0, 200))}`);
		}
		const bodyStart = headerEnd + 4;
		const bodyEnd = bodyStart + Number(length);
		bodies.push(JSON.parse(stdout.subarray(bodyStart, bodyEnd).toString('utf8')));
		offset = bodyEnd;
	}
	return bodies;
}

test('--stdio answers initialize, publishes diagnostics, and writes nothing but LSP frames to stdout', async () => {
	const root = makeWorkspace();
	const filePath = path.join(root, 'index.html');
	const text = '<div id="a" id="a"></div>\n';
	writeFileSync(filePath, text);
	const uri = pathToFileURL(filePath).href;

	const child: ChildProcessWithoutNullStreams = spawn(process.execPath, [binPath, '--stdio'], { cwd: root });
	cleanups.push(() => child.kill());

	const rawStdout: Buffer[] = [];
	child.stdout.on('data', (chunk: Buffer) => rawStdout.push(chunk));
	// Read so that a full pipe cannot block the server, and shown when the test fails (a crash on
	// start otherwise surfaces only as the timeout of `initialize`).
	const rawStderr: Buffer[] = [];
	child.stderr.on('data', (chunk: Buffer) => rawStderr.push(chunk));
	onTestFailed(() => {
		// eslint-disable-next-line no-console
		console.error(`server stderr:\n${Buffer.concat(rawStderr).toString('utf8')}`);
	});
	// 'close', not 'exit': the stdio streams may still hold output when 'exit' fires.
	const closed = new Promise<number | null>(resolve => child.on('close', resolve));

	const client = createMessageConnection(new StreamMessageReader(child.stdout), new StreamMessageWriter(child.stdin));
	const diagnostics = new Promise<PublishDiagnosticsParams>(resolve => {
		client.onNotification('textDocument/publishDiagnostics', (params: PublishDiagnosticsParams) => {
			if (params.uri === uri && params.diagnostics.length > 0) {
				resolve(params);
			}
		});
	});
	client.listen();
	cleanups.push(() => client.dispose());

	const initialized: InitializeResult = await client.sendRequest('initialize', {
		processId: process.pid,
		rootUri: pathToFileURL(root).href,
		workspaceFolders: [{ uri: pathToFileURL(root).href, name: 'root' }],
		capabilities: {},
	});
	expect(initialized.capabilities.textDocumentSync).toBeDefined();

	await client.sendNotification('initialized', {});
	await client.sendNotification('textDocument/didOpen', {
		textDocument: { uri, languageId: 'html', version: 1, text },
	});

	const published = await diagnostics;
	expect(published.diagnostics.map(d => ({ code: d.code, source: d.source, start: d.range.start }))).toContainEqual({
		code: 'html-standard/attr-duplication',
		source: 'Markuplint',
		start: { line: 0, character: 12 },
	});

	await client.sendRequest('shutdown');
	await client.sendNotification('exit');
	expect(await closed).toBe(0);

	const frames = parseFrames(Buffer.concat(rawStdout));
	expect(frames.length).toBeGreaterThanOrEqual(2);
}, 20_000);

/** Starts the server on a document in a workspace with the files, and gives what tells how it goes on */
async function openInWorkspace(files: Readonly<Record<string, string>>) {
	const root = makeWorkspace();
	for (const [name, content] of Object.entries(files)) {
		mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
		writeFileSync(path.join(root, name), content);
	}

	const child: ChildProcessWithoutNullStreams = spawn(process.execPath, [binPath, '--stdio'], { cwd: root });
	cleanups.push(() => child.kill());
	const rawStderr: Buffer[] = [];
	child.stderr.on('data', (chunk: Buffer) => rawStderr.push(chunk));
	const closed = new Promise<number | null>(resolve => child.on('close', resolve));

	const client = createMessageConnection(new StreamMessageReader(child.stdout), new StreamMessageWriter(child.stdin));
	const popups: string[] = [];
	const popup = new Promise<string>(resolve => {
		client.onNotification('window/showMessage', ({ message }: { readonly message: string }) => {
			popups.push(message);
			resolve(message);
		});
	});
	client.listen();
	cleanups.push(() => client.dispose());

	await client.sendRequest('initialize', {
		processId: process.pid,
		rootUri: pathToFileURL(root).href,
		capabilities: {},
	});
	await client.sendNotification('initialized', {});
	await client.sendNotification('textDocument/didOpen', {
		textDocument: {
			uri: pathToFileURL(path.join(root, 'index.html')).href,
			languageId: 'html',
			version: 1,
			text: '<p>a</p>\n',
		},
	});

	return { client, closed, popup, popups, getStderr: () => Buffer.concat(rawStderr).toString('utf8') };
}

test('--stdio goes on after a lint that needs a parser which is not installed', async () => {
	const { client, closed, popup, getStderr } = await openInWorkspace({
		'.markuplintrc': JSON.stringify({ parser: { '.html$': '@markuplint/none-parser' } }),
	});

	// The end of the server is told at once, not as a timeout
	expect(await Promise.race([popup, closed.then(code => `closed with ${code}: ${getStderr()}`)])).toContain(
		'Install markuplint and @markuplint/none-parser',
	);
	await client.sendRequest('shutdown');
	await client.sendNotification('exit');
	expect(await closed).toBe(0);
	expect(getStderr()).not.toContain('Error');
}, 20_000);

test('--stdio ends with a failure after a lint that throws a fatal error', async () => {
	const { closed, popups, getStderr } = await openInWorkspace({
		'node_modules/markuplint/package.json': JSON.stringify({
			name: 'markuplint',
			version: '5.0.0',
			type: 'module',
			main: 'lib/index.js',
		}),
		'node_modules/markuplint/lib/index.js': `
export class MLEngine {
	static async toMLFile() {
		return { setCode() {} };
	}
	on() {}
	async exec() {
		throw new TypeError('A defect of the engine');
	}
	async close() {}
}
`,
	});

	expect(await closed).toBe(1);
	expect(getStderr()).toContain('TypeError: A defect of the engine');
	expect(popups).toStrictEqual([]);
}, 20_000);
