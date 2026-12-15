import type { PageResult } from './types.ts';

import { parsePage } from './extract.ts';

export type FetchLike = (
	url: string,
	init: { headers: Record<string, string>; signal?: AbortSignal },
) => Promise<{ ok: boolean; status: number; text: () => Promise<string> }>;

export type FetchOptions = {
	readonly fetchImpl?: FetchLike;
	readonly sleep?: (ms: number) => Promise<void>;
	/** Attempts, the first included. */
	readonly retries?: number;
	/** Delay before the second attempt; it doubles for each one after. */
	readonly delayMs?: number;
	readonly timeoutMs?: number;
	readonly concurrency?: number;
	/**
	 * A GitHub token, sent to `https://api.github.com/` and to no other host (`headersFor`). Left out, the API is read
	 * without authentication.
	 */
	readonly token?: string | undefined;
};

const USER_AGENT = 'markuplint-spec-citations (https://github.com/markuplint/markuplint)';

const GITHUB_API = 'https://api.github.com/';

/**
 * The headers of one request. The token is the credential of the workflow's run, so it goes by the host of the URL:
 * a specification, a framework's documentation or a raw source file never receives it, and neither does a host that
 * only starts with the API's name (`https://api.github.com.example/`: the prefix ends at the slash).
 */
function headersFor(url: string, token: string | undefined): Record<string, string> {
	if (!url.startsWith(GITHUB_API)) {
		return { 'User-Agent': USER_AGENT };
	}
	return {
		'User-Agent': USER_AGENT,
		Accept: 'application/vnd.github+json',
		...(token === undefined || token === '' ? {} : { Authorization: `Bearer ${token}` }),
	};
}

/** A page that is gone. 403, 429 and the 5xx may pass; these will not. */
const PERMANENT = new Set([404, 410]);

const defaultFetch: FetchLike = (url, init) => globalThis.fetch(url, init);
const defaultSleep = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

function describe(error: unknown): string {
	if (!(error instanceof Error)) {
		return String(error);
	}
	return error.cause instanceof Error ? `${error.message} (${error.cause.message})` : error.message;
}

/**
 * The W3C service that renders a ReSpec source as ReSpec does in a browser.
 * @see https://www.w3.org/publications/spec-generator/
 */
const SPEC_GENERATOR = 'https://www.w3.org/publications/spec-generator/?type=respec&url=';

/** A script of ReSpec, which the whole parse of `Page.unprocessed` is run only for: most pages are large and have none. */
const RESPEC_SCRIPT = /<script\s[^>]*\bsrc\s*=\s*["']?[^"'\s>]*respec/i;

/** An answer that a retry will not change: the page is gone, or the request is refused (a 4xx but 403 and 429). */
const refused = (result: Extract<PageResult, { status: 'failed' }>) =>
	result.permanent === true || /^HTTP 4(?!03|29)\d\d$/.test(result.message);

/**
 * Whether the generator's answer is a rendered specification: ReSpec numbers the sections it renders, and an error
 * or a notice that the generator answers with has no numbered section and would stand for the page otherwise.
 */
const isRenderedReSpec = (html: string) => {
	const page = parsePage(html);
	return !page.unprocessed && page.$('.secno').length > 0;
};

/** Whether a page is a ReSpec source that a browser would still render (`Page.unprocessed`). */
const isUnrenderedReSpec = (html: string) => RESPEC_SCRIPT.test(html) && parsePage(html).unprocessed;

/**
 * Fetches one page and, when it is a ReSpec source that is not rendered, the page that the W3C spec generator renders
 * from it, returned as the page of the URL: some documents are served only as such a source (Media Capture and
 * Streams Extensions), whose anchors, section numbers and text exist only once ReSpec has run. A failure to reach the
 * generator (a network failure, a 5xx, a rate limit) is a failure to fetch the page, which the workflow retries as any
 * other; a generator that refuses the page or answers with anything but a rendered specification leaves the source,
 * which the check reports as `unprocessed-source`.
 */
export async function fetchPage(url: string, options: FetchOptions = {}): Promise<PageResult> {
	const result = await fetchOnce(url, options);
	if (result.status !== 'ok' || !isUnrenderedReSpec(result.html)) {
		return result;
	}
	const rendered = await fetchOnce(`${SPEC_GENERATOR}${encodeURIComponent(url)}`, options);
	if (rendered.status !== 'ok') {
		// A refusal of the generator (a 4xx but a rate limit) does not pass: the source stays, and is reported
		return refused(rendered)
			? result
			: { status: 'failed', message: `the W3C spec generator: ${rendered.message}` };
	}
	return isRenderedReSpec(rendered.html) ? rendered : result;
}

/**
 * Fetches one page, retrying a failure that may pass (a 5xx, a throttled
 * request, a dropped connection) and giving up at once on a page that is gone (404, 410), which is reported
 * as such rather than as a failure to fetch. A body that is cut off
 * part-way is a dropped connection too, and is retried.
 *
 * The `catch` below does not guard with `isFatalError()`, deliberately: Node's
 * `fetch` reports a network failure as a `TypeError` ("fetch failed"), which
 * that guard classifies as an invariant of our own code being broken. The `try`
 * holds the network call and nothing else, so a bug of ours cannot be taken
 * for a network failure.
 */
async function fetchOnce(url: string, options: FetchOptions): Promise<PageResult> {
	const {
		fetchImpl = defaultFetch,
		sleep = defaultSleep,
		retries = 3,
		delayMs = 1000,
		timeoutMs = 60_000,
		token,
	} = options;
	let message = 'no attempt was made';
	for (let attempt = 1; attempt <= retries; attempt++) {
		if (attempt > 1) {
			await sleep(delayMs * 2 ** (attempt - 2));
		}
		try {
			const response = await fetchImpl(url, {
				headers: headersFor(url, token),
				signal: AbortSignal.timeout(timeoutMs),
			});
			if (response.ok) {
				return { status: 'ok', html: await response.text() };
			}
			message = `HTTP ${response.status}`;
			if (PERMANENT.has(response.status)) {
				return { status: 'failed', message, permanent: true };
			}
		} catch (error) {
			message = describe(error);
		}
	}
	return { status: 'failed', message };
}

/** Fetches every distinct URL once, a few at a time. */
export async function fetchPages(urls: Iterable<string>, options: FetchOptions = {}): Promise<Map<string, PageResult>> {
	const queue = [...new Set(urls)];
	const results = new Map<string, PageResult>();
	const worker = async () => {
		for (let url = queue.shift(); url !== undefined; url = queue.shift()) {
			results.set(url, await fetchPage(url, options));
		}
	};
	await Promise.all(Array.from({ length: Math.min(options.concurrency ?? 4, queue.length) }, worker));
	return results;
}
