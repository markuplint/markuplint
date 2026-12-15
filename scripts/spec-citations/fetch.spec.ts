import { describe, expect, test } from 'vitest';

import type { FetchLike } from './fetch.ts';

import { fetchPage, fetchPages } from './fetch.ts';

const response = (status: number, body = ''): Awaited<ReturnType<FetchLike>> => ({
	ok: status >= 200 && status < 300,
	status,
	text: () => Promise.resolve(body),
});

const answer = (status: number, body = '') => Promise.resolve(response(status, body));

const noSleep = () => Promise.resolve();

describe('fetchPage', () => {
	test('[fetch-001] returns the body and identifies itself', async () => {
		const seen: Record<string, string>[] = [];
		const fetchImpl: FetchLike = (_url, init) => {
			seen.push(init.headers);
			return answer(200, '<p>ok</p>');
		};
		await expect(fetchPage('https://example.com/a', { fetchImpl, sleep: noSleep })).resolves.toStrictEqual({
			status: 'ok',
			html: '<p>ok</p>',
		});
		expect(seen[0]?.['User-Agent']).toMatch(/markuplint/);
	});

	test('[fetch-002] gives up on a 404 without retrying', async () => {
		let calls = 0;
		const fetchImpl: FetchLike = () => {
			calls++;
			return answer(404);
		};
		await expect(fetchPage('https://example.com/a', { fetchImpl, sleep: noSleep })).resolves.toStrictEqual({
			status: 'failed',
			message: 'HTTP 404',
			permanent: true,
		});
		expect(calls).toBe(1);
	});

	test('[fetch-008] treats 410 Gone like 404, and a 403 or a 429 as something that may pass', async () => {
		let calls = 0;
		const status = { current: 410 };
		const fetchImpl: FetchLike = () => {
			calls++;
			return answer(status.current);
		};
		await expect(fetchPage('https://example.com/a', { fetchImpl, sleep: noSleep })).resolves.toStrictEqual({
			status: 'failed',
			message: 'HTTP 410',
			permanent: true,
		});
		expect(calls).toBe(1);

		for (const code of [403, 429]) {
			calls = 0;
			status.current = code;
			await expect(fetchPage('https://example.com/a', { fetchImpl, sleep: noSleep })).resolves.toStrictEqual({
				status: 'failed',
				message: `HTTP ${code}`,
			});
			expect(calls).toBe(3);
		}
	});

	test('[fetch-003] retries a server error with a growing delay and then succeeds', async () => {
		const answers = [503, 502, 200];
		const delays: number[] = [];
		const fetchImpl: FetchLike = () => answer(answers.shift() ?? 500, 'fine');
		const result = await fetchPage('https://example.com/a', {
			fetchImpl,
			sleep: ms => {
				delays.push(ms);
				return Promise.resolve();
			},
			delayMs: 100,
		});
		expect(result).toStrictEqual({ status: 'ok', html: 'fine' });
		expect(delays).toStrictEqual([100, 200]);
	});

	test('[fetch-004] reports the last error once the retries are used up', async () => {
		let calls = 0;
		const fetchImpl: FetchLike = () => {
			calls++;
			return answer(503);
		};
		await expect(
			fetchPage('https://example.com/a', { fetchImpl, sleep: noSleep, retries: 3 }),
		).resolves.toStrictEqual({ status: 'failed', message: 'HTTP 503' });
		expect(calls).toBe(3);
	});

	test('[fetch-005] turns a network failure into a failed result', async () => {
		const fetchImpl: FetchLike = () =>
			Promise.reject(new TypeError('fetch failed', { cause: new Error('getaddrinfo ENOTFOUND example.com') }));
		await expect(
			fetchPage('https://example.com/a', { fetchImpl, sleep: noSleep, retries: 1 }),
		).resolves.toStrictEqual({
			status: 'failed',
			message: 'fetch failed (getaddrinfo ENOTFOUND example.com)',
		});
	});
});

describe('fetchPage with a token', () => {
	const headersSentTo = async (url: string, token?: string) => {
		const seen: Record<string, string>[] = [];
		const fetchImpl: FetchLike = (_url, init) => {
			seen.push(init.headers);
			return answer(200, '{}');
		};
		await fetchPage(url, { fetchImpl, sleep: noSleep, ...(token === undefined ? {} : { token }) });
		return seen[0] ?? {};
	};

	test('[fetch-009] sends the token to the API of GitHub, and asks for its JSON', async () => {
		const headers = await headersSentTo('https://api.github.com/repos/whatwg/html/issues/13224', 'secret');
		expect(headers['Authorization']).toBe('Bearer secret');
		expect(headers['Accept']).toBe('application/vnd.github+json');
	});

	test('[fetch-010] never sends the token to any other host', async () => {
		const urls = [
			'https://html.spec.whatwg.org/multipage/input.html',
			'https://github.com/whatwg/html/pull/13224',
			'https://raw.githubusercontent.com/vuejs/core/main/a.ts',
			'https://api.github.com.example/repos/a/b/issues/1',
		];
		const sent = await Promise.all(urls.map(url => headersSentTo(url, 'secret')));
		expect(sent.map(headers => Object.keys(headers))).toStrictEqual(urls.map(() => ['User-Agent']));
	});

	test('[fetch-011] reads the API without a token when there is none', async () => {
		const headers = await headersSentTo('https://api.github.com/repos/whatwg/html/issues/13224');
		expect(headers['Authorization']).toBeUndefined();
		expect(headers['Accept']).toBe('application/vnd.github+json');
	});

	test('[fetch-012] reports a 403 of the API, a rate limit, as a failure to fetch after the attempts, with the token on each', async () => {
		const seen: (string | undefined)[] = [];
		const fetchImpl: FetchLike = (_url, init) => {
			seen.push(init.headers['Authorization']);
			return answer(403, '{"message":"API rate limit exceeded"}');
		};
		await expect(
			fetchPage('https://api.github.com/repos/whatwg/html/issues/13224', {
				fetchImpl,
				sleep: noSleep,
				token: 'secret',
			}),
		).resolves.toStrictEqual({ status: 'failed', message: 'HTTP 403' });
		expect(seen).toStrictEqual(['Bearer secret', 'Bearer secret', 'Bearer secret']);
	});
});

describe('fetchPages', () => {
	test('[fetch-006] fetches each distinct URL once, keyed by URL', async () => {
		const urls: string[] = [];
		const fetchImpl: FetchLike = url => {
			urls.push(url);
			return answer(200, url);
		};
		const pages = await fetchPages(['https://example.com/a', 'https://example.com/b', 'https://example.com/a'], {
			fetchImpl,
			sleep: noSleep,
		});
		expect([...pages.keys()].toSorted()).toStrictEqual(['https://example.com/a', 'https://example.com/b']);
		expect(urls.toSorted()).toStrictEqual(['https://example.com/a', 'https://example.com/b']);
	});

	test('[fetch-007] never runs more requests at once than the concurrency allows', async () => {
		let running = 0;
		let peak = 0;
		const fetchImpl: FetchLike = async () => {
			running++;
			peak = Math.max(peak, running);
			await new Promise(resolve => setTimeout(resolve, 5));
			running--;
			return response(200);
		};
		const urls = Array.from({ length: 10 }, (_, i) => `https://example.com/${i}`);
		await fetchPages(urls, { fetchImpl, sleep: noSleep, concurrency: 3 });
		expect(peak).toBe(3);
	});
});

describe('fetchPage of a ReSpec source that is not rendered', () => {
	const SOURCE =
		'<html><head><script src="https://www.w3.org/Tools/respec/respec-w3c" class="remove"></script></head><body><section><h2>A</h2></section></body></html>';
	const RENDERED =
		'<html><body><section id="a"><h2 id="x1-a"><bdi class="secno">1. </bdi>A</h2></section></body></html>';
	const GENERATED =
		'https://www.w3.org/publications/spec-generator/?type=respec&url=https%3A%2F%2Fexample.com%2Fspec%2F';

	test('[fetch-013] returns the page that the W3C spec generator renders from it', async () => {
		const urls: string[] = [];
		const fetchImpl: FetchLike = url => {
			urls.push(url);
			return answer(200, url === GENERATED ? RENDERED : SOURCE);
		};
		await expect(fetchPage('https://example.com/spec/', { fetchImpl, sleep: noSleep })).resolves.toStrictEqual({
			status: 'ok',
			html: RENDERED,
		});
		expect(urls).toStrictEqual(['https://example.com/spec/', GENERATED]);
	});

	test('[fetch-014] fails to fetch the page when the generator cannot be reached, so that the run is retried', async () => {
		const urls: string[] = [];
		const fetchImpl: FetchLike = url => {
			urls.push(url);
			return url === GENERATED ? answer(500) : answer(200, SOURCE);
		};
		await expect(
			fetchPage('https://example.com/spec/', { fetchImpl, sleep: noSleep, retries: 1 }),
		).resolves.toStrictEqual({ status: 'failed', message: 'the W3C spec generator: HTTP 500' });
		expect(urls).toStrictEqual(['https://example.com/spec/', GENERATED]);
	});

	test('[fetch-015] returns the source when the generator answers with a page that is still not rendered', async () => {
		const urls: string[] = [];
		const fetchImpl: FetchLike = url => {
			urls.push(url);
			return answer(200, SOURCE);
		};
		await expect(fetchPage('https://example.com/spec/', { fetchImpl, sleep: noSleep })).resolves.toStrictEqual({
			status: 'ok',
			html: SOURCE,
		});
		expect(urls).toStrictEqual(['https://example.com/spec/', GENERATED]);
	});

	test('[fetch-016] does not send a rendered page to the generator', async () => {
		const urls: string[] = [];
		const fetchImpl: FetchLike = url => {
			urls.push(url);
			return answer(200, RENDERED);
		};
		await fetchPage('https://example.com/spec/', { fetchImpl, sleep: noSleep });
		expect(urls).toStrictEqual(['https://example.com/spec/']);
	});

	test('[fetch-019] returns the source when the generator refuses the page, so that the check reports it', async () => {
		const fetchImpl: FetchLike = url => (url === GENERATED ? answer(400) : answer(200, SOURCE));
		await expect(
			fetchPage('https://example.com/spec/', { fetchImpl, sleep: noSleep, retries: 1 }),
		).resolves.toStrictEqual({ status: 'ok', html: SOURCE });
		const gone: FetchLike = url => (url === GENERATED ? answer(404) : answer(200, SOURCE));
		await expect(
			fetchPage('https://example.com/spec/', { fetchImpl: gone, sleep: noSleep }),
		).resolves.toStrictEqual({ status: 'ok', html: SOURCE });
	});

	test('[fetch-018] returns the source when the generator answers with a page that is not a rendered specification', async () => {
		const fetchImpl: FetchLike = url =>
			answer(200, url === GENERATED ? '<html><body><p>Something went wrong</p></body></html>' : SOURCE);
		await expect(fetchPage('https://example.com/spec/', { fetchImpl, sleep: noSleep })).resolves.toStrictEqual({
			status: 'ok',
			html: SOURCE,
		});
	});

	test('[fetch-017] does not call the generator for a page that cannot be fetched', async () => {
		const urls: string[] = [];
		const fetchImpl: FetchLike = url => {
			urls.push(url);
			return answer(404);
		};
		await fetchPage('https://example.com/spec/', { fetchImpl, sleep: noSleep });
		expect(urls).toStrictEqual(['https://example.com/spec/']);
	});
});
