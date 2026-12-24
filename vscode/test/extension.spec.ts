import assert from 'node:assert';
import { ChildProcess } from 'node:child_process';

import { suite, suiteSetup, teardown, test } from 'mocha';
import * as vscode from 'vscode';

const EXTENSION_ID = 'markuplint.markuplint-vscode';

/** How long a report of the server is waited for, in milliseconds. It loads markuplint for the first one. */
const PUBLISH_TIMEOUT = 15_000;

/**
 * The diagnostic's code. VS Code wraps it in { value, target } when the server sends a `codeDescription`.
 */
function codeOf(diagnostic: vscode.Diagnostic) {
	return typeof diagnostic.code === 'object' ? diagnostic.code.value : diagnostic.code;
}

async function waitForExtension(timeout = 5000): Promise<vscode.Extension<unknown>> {
	const start = Date.now();
	while (Date.now() - start < timeout) {
		const extension = vscode.extensions.getExtension(EXTENSION_ID);
		if (extension) {
			if (!extension.isActive) {
				await extension.activate();
			}
			return extension;
		}
		await new Promise(resolve => setTimeout(resolve, 100));
	}
	throw new Error(`Extension ${EXTENSION_ID} not found within ${timeout}ms`);
}

async function openDuplicateId() {
	const doc = await vscode.workspace.openTextDocument({
		language: 'html',
		content: '<div id="a" id="a"></div>\n',
	});
	await vscode.window.showTextDocument(doc);
	return doc;
}

async function waitForDuplication(doc: vscode.TextDocument, line = 0) {
	const deadline = Date.now() + PUBLISH_TIMEOUT;
	for (;;) {
		const diagnostics = vscode.languages.getDiagnostics(doc.uri);
		const duplication = diagnostics.find(
			d => codeOf(d) === 'html-standard/attr-duplication' && d.range.start.line === line,
		);
		if (duplication) {
			return duplication;
		}
		if (Date.now() >= deadline) {
			throw new Error(
				`html-standard/attr-duplication was not published on line ${line}; got ${JSON.stringify(diagnostics)}`,
			);
		}
		await new Promise(resolve => setTimeout(resolve, 200));
	}
}

/**
 * The command shows what fails in a message and does not throw it, so that it has restarted the server is seen by what
 * the client shows: stopping it removes the diagnostics of the old server, which are what a test would find otherwise.
 */
async function restartServer(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	reported: vscode.TextDocument,
) {
	await vscode.commands.executeCommand('markuplint.restartServer');
	assert.deepStrictEqual(vscode.languages.getDiagnostics(reported.uri), [], 'The old server should be stopped');
}

/**
 * The process of the language server. The client does not give it, and it is a child of the extension host, in which the
 * tests run as well.
 */
function getServerProcess() {
	const handles: unknown[] = (process as unknown as { _getActiveHandles(): unknown[] })._getActiveHandles();
	const servers = handles.filter(
		(handle): handle is ChildProcess =>
			handle instanceof ChildProcess && handle.spawnargs.some(arg => arg.includes('markuplint-language-server')),
	);
	assert.strictEqual(servers.length, 1, 'One language server should be running');
	return servers[0]!;
}

suite('Extension Tests', () => {
	suiteSetup(async function () {
		this.timeout(10_000);
		await waitForExtension();
	});

	// VS Code gives the name of a closed untitled document to the next one, which would then have the diagnostics of the
	// closed one until the server clears them
	teardown(async function () {
		this.timeout(PUBLISH_TIMEOUT);
		await vscode.commands.executeCommand('workbench.action.closeAllEditors');
		while (vscode.languages.getDiagnostics().some(([, diagnostics]) => diagnostics.length > 0)) {
			await new Promise(resolve => setTimeout(resolve, 100));
		}
	});

	suite('Command Registration', () => {
		test('markuplint.restartServer command should be registered', async () => {
			const commands = await vscode.commands.getCommands(true);
			assert.ok(commands.includes('markuplint.restartServer'), 'Restart server command should be registered');
		});

		test('markuplint.openLog command should be registered', async () => {
			const commands = await vscode.commands.getCommands(true);
			assert.ok(commands.includes('markuplint.openLog'), 'Open log command should be registered');
		});
	});

	suite('Restart Server Command', () => {
		test('the restarted server reads the open document and its edits', async function () {
			this.timeout(60_000);

			const doc = await openDuplicateId();
			await waitForDuplication(doc);

			await restartServer(doc);

			await waitForDuplication(doc);
			const edit = new vscode.WorkspaceEdit();
			edit.insert(doc.uri, new vscode.Position(0, 0), '\n');
			assert.ok(await vscode.workspace.applyEdit(edit), 'The document should be edited');
			await waitForDuplication(doc, 1);
		});

		test('the restarted server reads a document that is opened after it', async function () {
			this.timeout(60_000);

			const before = await openDuplicateId();
			await waitForDuplication(before);

			await restartServer(before);

			const after = await openDuplicateId();
			await waitForDuplication(after);
		});

		test('a server that hangs is restarted', async function () {
			if (process.platform === 'win32') {
				// No signal stops a process there without ending it
				this.skip();
			}
			this.timeout(60_000);

			const doc = await openDuplicateId();
			await waitForDuplication(doc);

			const hung = getServerProcess();
			hung.kill('SIGSTOP');
			try {
				await restartServer(doc);
				assert.notStrictEqual(getServerProcess().pid, hung.pid, 'Another server should be running');
				await waitForDuplication(doc);
			} finally {
				hung.kill('SIGKILL');
			}
		});
	});

	suite('Diagnostics', () => {
		test('the server publishes markuplint diagnostics to the client', async function () {
			this.timeout(20_000);

			const doc = await openDuplicateId();
			const duplication = await waitForDuplication(doc);

			assert.deepStrictEqual(
				{
					source: duplication.source,
					line: duplication.range.start.line,
					character: duplication.range.start.character,
				},
				{ source: 'Markuplint', line: 0, character: 12 },
			);
		});
	});

	suite('Extension Activation', () => {
		test('extension should be active', () => {
			const extension = vscode.extensions.getExtension(EXTENSION_ID);
			assert.ok(extension, 'Extension should be installed');
			assert.strictEqual(extension.isActive, true, 'Extension should be active');
		});
	});
});
