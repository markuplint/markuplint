import type { SendDiagnostics } from './document-events.js';
import type { Config, Log } from '../types.js';
import type { ConfigSet } from '@markuplint/file-resolver';
import type { ARIAVersion } from '@markuplint/ml-spec';
import type { MLEngine as _MLEngine } from 'markuplint';
import type { Position, TextDocumentIdentifier } from 'vscode-languageserver';
import type { TextDocument } from 'vscode-languageserver-textdocument';

import { searchNodeAtLocation } from '@markuplint/ml-core';

import { getFilePath } from '../utils/get-file-path.js';

import { convertDiagnostics } from './convert-diagnostics.js';
import { DocumentLint } from './document-lint.js';

const lints = new Map<string, DocumentLint>();

export async function onDidOpen(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	document: TextDocument,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	MLEngine: typeof _MLEngine,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	config: Config,
	locale: string,
	log: Log,
	diagnosticsLog: Log,
	sendDiagnostics: SendDiagnostics,
	notFoundParserError: (e: unknown) => void,
	workspace: string,
) {
	const key = document.uri;
	log(`Opened: ${key}`, 'debug');
	if (lints.has(key)) {
		return;
	}

	const filePath = getFilePath(document.uri, document.languageId);
	log(`${filePath.dirname}/${filePath.basename}`, 'debug');

	const absoluteFilePath = `${filePath.dirname}/${filePath.basename}`;

	const lint = await DocumentLint.open(document, absoluteFilePath, workspace, MLEngine, {
		locale,
		debug: config.debug,
		defaultConfig: config.defaultConfig,
		watch: true,
	});

	if (!lint) {
		log(`File not found: ${filePath.basename}`, 'warn');
		return;
	}

	lints.set(key, lint);
	const { engine } = lint;

	let configSet: ConfigSet | null = null;

	engine.on('config', (_, _configSet) => {
		// @ts-ignore
		configSet = _configSet;
	});

	engine.on('log', (phase, message) => {
		log(`[${phase}]: ${message}`, 'trace');
	});

	engine.on('lint-error', (_filePath, _sourceCode, error) => {
		diagnosticsLog(error.message, 'error');
	});

	engine.on('config-errors', (_filePath, errors) => {
		for (const error of errors) {
			diagnosticsLog('ConfigError: ' + error.message, 'error');
			log('ConfigError: ' + error.message, 'warn');
		}
	});

	engine.on('lint', (filePath, sourceCode, violations, fixedCode, debug) => {
		if (lint.isResultOutdated) {
			return;
		}
		diagnosticsLog('', 'clear');

		lint.publish(() => {
			diagnosticsLog(`Lint: ${document.uri}`);
			if (debug) {
				diagnosticsLog('  Tracing AST Mapping:\n' + debug.map(line => `  ${line}`).join('\n'), 'trace');
			}
			if (configSet) {
				if (configSet.files.size > 0) {
					diagnosticsLog('  Used configs:');
					for (const files of configSet.files.values()) {
						diagnosticsLog(`    ${files}`);
					}
				} else {
					diagnosticsLog('  No use configs');
				}
				if (configSet.plugins.length > 0) {
					diagnosticsLog('  Used plugins:');
					for (const plugin of configSet.plugins.values()) {
						diagnosticsLog(`    ${plugin.name}`);
					}
				} else {
					diagnosticsLog('  No use plugins');
				}
			}

			const diagnostics = convertDiagnostics({
				filePath,
				sourceCode,
				violations,
				fixedCode,
				status: 'processed',
			});
			sendDiagnostics({
				uri: document.uri,
				diagnostics,
			});

			if (diagnostics.length > 0) {
				diagnosticsLog(`  Violations(${diagnostics.length}):`);
				for (const d of diagnostics) {
					diagnosticsLog(`    [${d.line}:${d.col}] ${d.code}`);
				}
			} else {
				diagnosticsLog('  ✔ No violations');
			}
		});
	});

	log('Run `engine.exec()` in `onDidOpen`', 'debug');

	lint.start(log, notFoundParserError);
}

export function onDidChangeContent(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	document: TextDocument,
	log: Log,
	notFoundParserError: (e: unknown) => void,
) {
	lints.get(document.uri)?.lintLater(log, notFoundParserError);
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

export function getNodeWithAccessibilityProps(
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	textDocument: TextDocumentIdentifier,
	// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
	position: Position,
	ariaVersion: ARIAVersion,
): {
	nodeName: string;
	exposed: boolean;
	aria: Record<string, string>;
} | null {
	const key = textDocument.uri;
	const engine = lints.get(key)?.engine;

	if (!engine || !engine.document) {
		return null;
	}

	// LSP counts the character from 0, the node list the column from 1. The engine is the user's
	// markuplint v3, whose `searchNodeByLocation` takes the end of a range in and compares the line
	// and the column apart, so the node list is searched by the rule of this version.
	const node = searchNodeAtLocation(engine.document.nodeList, position.line + 1, position.character + 1);

	if (!node || !node.is(node.ELEMENT_NODE)) {
		return null;
	}

	const aria: Record<string, string> = {};

	// const exposed = isExposed(node, node.ownerMLDocument.specs, ariaVersion);

	// if (!exposed) {
	// 	return {
	// 		nodeName: node.localName,
	// 		exposed: false,
	// 		aria: {},
	// 	};
	// }

	// const role = getComputedRole(node.ownerMLDocument.specs, node, ariaVersion);
	// const name = getAccname(node).trim();
	// const focusable = mayBeFocusable(node, node.ownerMLDocument.specs);

	// const nameRequired = role.role?.accessibleNameRequired ?? false;
	// const nameProhibited = role.role?.accessibleNameProhibited ?? false;

	// const requiredLabel = `\u26A0\uFE0F**${t('Required')}**`;

	// aria.role = role.role?.name ? `\`${role.role.name}\`` : t('No corresponding role');
	// aria.name = nameProhibited
	// 	? `**${t('Prohibited')}**`
	// 	: name
	// 	? `\`"${name}"\``
	// 	: `${t('None')}${nameRequired ? ` ${requiredLabel}` : ''}`;
	// aria.focusable = `\`${focusable}\``;

	// Object.values(getComputedAriaProps(node.ownerMLDocument.specs, node, ariaVersion)).forEach(prop => {
	// 	if (!prop.required) {
	// 		if (prop.from === 'default') {
	// 			return;
	// 		}
	// 	}
	// 	aria[prop.name.replace('aria-', '')] =
	// 		prop.value === undefined
	// 			? t('Undefined') + (prop.required ? ` ${requiredLabel}` : '')
	// 			: `\`${prop.value}\``;
	// });

	return {
		nodeName: node.localName,
		exposed: true,
		aria,
	};
}
