import type { SendDiagnostics } from './document-events.js';
import type { Config, Log } from '../types.js';
import type { MLEngine as _MLEngine } from 'markuplint';
import type { TextDocument } from 'vscode-languageserver-textdocument';

import { getFilePath } from '../utils/get-file-path.js';

import { convertDiagnostics } from './convert-diagnostics.js';
import { DocumentLint } from './document-lint.js';

const lints = new Map<string, DocumentLint>();

function consoleLog(message: string) {
	console.log(message);
}

export async function onDidOpen(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	document: TextDocument,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	MLEngine: typeof _MLEngine,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	config: Config,
	locale: string,
	sendDiagnostics: SendDiagnostics,
	notFoundParserError: (e: unknown) => void,
	workspace: string,
	log?: Log,
) {
	const key = document.uri;
	console.log(`Opened: ${key}`);
	if (lints.has(key)) {
		return;
	}

	const filePath = getFilePath(document.uri, document.languageId);
	if (config.debug) {
		console.log(filePath);
	}

	const absoluteFilePath = `${filePath.dirname}/${filePath.basename}`;

	const lint = await DocumentLint.open(document, absoluteFilePath, workspace, MLEngine, {
		locale,
		debug: config.debug,
		defaultConfig: config.defaultConfig,
		watch: true,
	});

	if (!lint) {
		console.warn(`File not found: ${filePath.basename}`);
		return;
	}

	lints.set(key, lint);
	const { engine } = lint;

	engine.on('config', (filePath, configSet) => {
		if (config.debug) {
			console.log(`get config: ${filePath}`, configSet);
		}
	});

	engine.on('log', (phase, message) => {
		if (config.debug) {
			console.log(phase, message);
		}
	});

	engine.on('lint-error', (_filePath, _sourceCode, error) => {
		if (config.debug) {
			console.log('❌', { error });
		}
	});

	engine.on('lint', (filePath, sourceCode, violations, fixedCode, debug) => {
		if (lint.isResultOutdated) {
			return;
		}

		if (config.debug && debug) {
			console.log(debug.join('\n'));
		}

		const date = new Date().toLocaleDateString();
		const time = new Date().toLocaleTimeString();

		console.log(`Linted(${date} ${time}): ${document.uri}`);

		const diagnostics = convertDiagnostics({ filePath, sourceCode, violations, fixedCode, status: 'processed' });
		sendDiagnostics({
			uri: document.uri,
			diagnostics,
		});

		console.log(`diagnostics: ${diagnostics.length}`);
	});

	console.log('exec (onDidOpen)');

	lint.start(consoleLog, notFoundParserError);
}

export function onDidChangeContent(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	document: TextDocument,
	notFoundParserError: (e: unknown) => void,
) {
	lints.get(document.uri)?.lintLater(consoleLog, notFoundParserError);
}

/**
 * Handles the `textDocument/didClose` event by releasing the engine of the document.
 *
 * @param uri - The URI of the closed document
 */
export async function onDidClose(uri: string) {
	const lint = lints.get(uri);
	lints.delete(uri);
	await lint?.close();
}
