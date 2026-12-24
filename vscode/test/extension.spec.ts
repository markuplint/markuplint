import assert from 'node:assert';

import { suite, suiteSetup, test } from 'mocha';
import * as vscode from 'vscode';

const EXTENSION_ID = 'markuplint.markuplint-vscode';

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

/**
 * Waits until the server has reported the duplicate attribute of the document on the line.
 */
async function waitForDuplication(doc: vscode.TextDocument, line = 0, timeout = 15_000) {
	const deadline = Date.now() + timeout;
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

suite('Extension Tests', () => {
	suiteSetup(async function () {
		this.timeout(10_000);
		await waitForExtension();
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
		// The command catches what stopping and starting the server throws, so only what the server does afterwards tells
		// whether it restarted.
		test('should execute without throwing error', async function () {
			this.timeout(60_000);

			const doc = await openDuplicateId();
			await waitForDuplication(doc);

			await vscode.commands.executeCommand('markuplint.restartServer');

			// Stopping the client removes its diagnostics, so these are of the new server, which reads the document that
			// was open. The line break moves what it reports.
			await waitForDuplication(doc);
			const edit = new vscode.WorkspaceEdit();
			edit.insert(doc.uri, new vscode.Position(0, 0), '\n');
			assert.ok(await vscode.workspace.applyEdit(edit), 'The document should be edited');
			await waitForDuplication(doc, 1);

			await vscode.commands.executeCommand('workbench.action.closeActiveEditor');
		});

		test('should work after restart', async function () {
			this.timeout(60_000);

			const before = await openDuplicateId();
			await waitForDuplication(before);

			await vscode.commands.executeCommand('markuplint.restartServer');

			const after = await openDuplicateId();
			await waitForDuplication(after);

			await vscode.commands.executeCommand('workbench.action.closeAllEditors');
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

			await vscode.commands.executeCommand('workbench.action.closeActiveEditor');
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
