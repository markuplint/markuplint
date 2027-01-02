/**
 * What `release:check-provenance` does with the answers of the registry. A question that was not answered is never a
 * passed check.
 */
import { exec } from 'node:child_process';

/** How many versions are asked for at a time: each question is a process of npm */
const AT_A_TIME = 8;

/** How a command ended, and what it printed */
export interface Run {
	/** The exit code, or the signal that killed the command */
	readonly status: number | string;
	readonly stdout: string;
	readonly stderr: string;
}

/**
 * What the registry says of one version: it has a provenance attestation, it has none, or it is not there. `unchecked`:
 * it did not say.
 */
type Answer =
	| { readonly provenance: 'attested' | 'unattested' | 'missing' }
	| { readonly provenance: 'unchecked'; readonly reason: string };

interface View {
	readonly dist?: { readonly attestations?: { readonly provenance?: unknown } };
	readonly error?: { readonly code?: string; readonly summary?: string };
}

/**
 * @param command - A command line. Not a list of arguments: on Windows, `npm` is a `.cmd` file, which only a shell runs
 * @returns How it ended, also when it failed
 */
export function run(command: string): Promise<Run> {
	return new Promise(resolve => {
		exec(command, { timeout: 60_000 }, (error, stdout, stderr) => {
			resolve({ status: error ? (error.code ?? error.signal ?? 1) : 0, stdout, stderr });
		});
	});
}

/** `undefined` for what is not JSON, such as an answer that was cut off */
function parse(text: string): View | undefined {
	try {
		return JSON.parse(text) as View;
	} catch (error) {
		if (error instanceof SyntaxError) {
			return undefined;
		}
		throw error;
	}
}

/**
 * Reads what `npm view <name>@<version> version dist --json` did.
 *
 * @param result - How the command ended. It prints the version and its `dist`, or the error
 * @returns What the registry says of the version. A failed request does not throw, so that the other versions are still
 * reported
 */
export function readView({ status, stdout, stderr }: Run): Answer {
	const view = parse(stdout);
	if (status === 0 && view?.dist) {
		return { provenance: view.dist.attestations?.provenance ? 'attested' : 'unattested' };
	}
	if (view?.error?.code === 'E404') {
		return { provenance: 'missing' };
	}
	const said = (stderr.trim() || stdout.trim()).split(/\r?\n/)[0];
	const ended = typeof status === 'number' ? `exit code ${status}` : `killed by ${status}`;
	return { provenance: 'unchecked', reason: view?.error?.summary ?? view?.error?.code ?? (said || ended) };
}

const HEADINGS = [
	['unattested', 'Published without provenance:'],
	['missing', 'Not on the registry (a published version can take minutes to appear):'],
	['unchecked', 'Could not be checked (run the command again):'],
] as const;

/**
 * Asks the registry for each version, and says what is wrong with them.
 *
 * @param version - The version in `lerna.json`, which the report names, so that a check of another tree than the released
 * one shows
 * @param specs - The `<name>@<version>` of every published package
 * @param view - Runs `npm view` for one of them
 * @returns Whether every version has its attestation, and what to print
 */
export async function checkProvenance(
	version: string,
	specs: readonly string[],
	view: (spec: string) => Promise<Run>,
): Promise<{ readonly passed: boolean; readonly report: string }> {
	const results: ({ readonly spec: string } & Answer)[] = [];
	for (let start = 0; start < specs.length; start += AT_A_TIME) {
		results.push(
			...(await Promise.all(
				specs.slice(start, start + AT_A_TIME).map(async spec => ({ spec, ...readView(await view(spec)) })),
			)),
		);
	}
	const problems = HEADINGS.flatMap(([provenance, heading]) => {
		const lines = results
			.filter(result => result.provenance === provenance)
			.map(result => `  ${result.spec}${result.provenance === 'unchecked' ? `: ${result.reason}` : ''}`);
		return lines.length > 0 ? [heading, ...lines] : [];
	});
	if (specs.length === 0) {
		problems.push('No published package was found.');
	}
	const passed = problems.length === 0;
	return {
		passed,
		report: [
			`lerna.json is at ${version}.`,
			...(passed ? [`All ${results.length} versions have a provenance attestation.`] : problems),
		].join('\n'),
	};
}
