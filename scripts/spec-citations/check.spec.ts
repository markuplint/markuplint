import { describe, expect, test } from 'vitest';

import type { Citation, Lock, PageResult, Quote } from './types.ts';

import { check, checkMovedEntries } from './check.ts';
import { collectFromSource } from './collect.ts';
import { splitSentences } from './diff.ts';
import { EMPTY_LOCK } from './lockfile.ts';
import { hashText, normalizeSpecText } from './normalize.ts';

const PAGE = 'https://html.spec.whatwg.org/multipage/input.html';
const ARIA = 'https://w3c.github.io/aria/';
const OTHER = 'https://html.spec.whatwg.org/multipage/other.html';
const NOW = '2026-10-18T00:00:00.000Z';
const EARLIER = '2026-09-01T00:00:00.000Z';

const HTML = `<body>
<h4 id="sec"><span class="secno">4.10.5.1.17</span> File Upload state</h4>
<p>The element's value attribute must be omitted. A second sentence follows.</p>
<h4 id="next"><span class="secno">4.10.6</span> Next</h4>
<p>Next text.</p>
</body>`;
const SEC_UNIT = normalizeSpecText(
	"File Upload state The element's value attribute must be omitted. A second sentence follows.",
);

const quote = (text: string, group = `r/README.md:${text.length}`): Quote => ({
	text,
	file: 'r/README.md',
	line: 9,
	group,
});

const cite = (overrides: Partial<Citation> = {}): Citation => ({
	file: 'rules/src/r/README.md',
	line: 8,
	url: `${PAGE}#sec`,
	page: PAGE,
	fragment: 'sec',
	textDirective: null,
	secno: null,
	quotes: [],
	...overrides,
});

const ok = (html = HTML): PageResult => ({ status: 'ok', html });
const lockOf = (entries: Record<string, { text: string; updatedAt?: string }>): Lock => ({
	sections: Object.fromEntries(
		Object.entries(entries).map(([key, { text, updatedAt }]) => [
			key,
			{
				hash: hashText(normalizeSpecText(text)),
				text: splitSentences(normalizeSpecText(text)),
				updatedAt: updatedAt ?? EARLIER,
			},
		]),
	),
});

const run = async (
	citations: Citation[],
	pages: Record<string, PageResult>,
	lock: Lock = EMPTY_LOCK,
	extra: { orphanQuotes?: Quote[]; inlineQuotes?: Quote[] } = {},
) =>
	await check({
		citations,
		orphanQuotes: extra.orphanQuotes ?? [],
		inlineQuotes: extra.inlineQuotes ?? [],
		pages: new Map(Object.entries(pages)),
		lock,
		now: NOW,
	});

describe('check', () => {
	test('[check-001] reports nothing when the quote, the section number and the hash all hold', async () => {
		const lock = lockOf({ [`${PAGE}#sec`]: { text: SEC_UNIT } });
		const { problems } = await run(
			[cite({ secno: '4.10.5.1', quotes: [quote("The element's value attribute must be omitted.")] })],
			{ [PAGE]: ok() },
			lock,
		);
		expect(problems).toStrictEqual([]);
	});

	test('[check-002] reports an anchor that is not on the page', async () => {
		const { problems } = await run([cite({ fragment: 'gone' })], { [PAGE]: ok() });
		expect(problems.map(p => p.kind)).toStrictEqual(['anchor-missing']);
	});

	test('[check-003] reports a quote whose wording is not in the section', async () => {
		const { problems } = await run(
			[
				cite({
					quotes: [quote('The value attribute, if specified, must have a value that is the empty string.')],
				}),
			],
			{ [PAGE]: ok() },
		);
		expect(problems.map(p => p.kind)).toStrictEqual(['quote-mismatch']);
		expect(problems[0]?.quote?.text).toContain('if specified');
	});

	test('[check-004] passes a quote found in any section of its group', async () => {
		const shared = quote('Next text.', 'r/index.ts:3');
		const citations = [
			cite({ file: 'r/index.ts', quotes: [shared] }),
			cite({ file: 'r/index.ts', page: OTHER, url: `${OTHER}#next`, fragment: 'next', quotes: [shared] }),
		];
		const { problems } = await run(citations, { [PAGE]: ok(), [OTHER]: ok() });
		expect(problems).toStrictEqual([]);
	});

	test('[check-005] does not report a quote when every section of its group is missing', async () => {
		const { problems } = await run([cite({ fragment: 'gone', quotes: [quote('Anything.')] })], { [PAGE]: ok() });
		expect(problems.map(p => p.kind)).toStrictEqual(['anchor-missing']);
	});

	test('[check-006] checks a text directive against the whole page, ignoring case', async () => {
		const present = cite({ textDirective: { start: "THE ELEMENT'S VALUE", end: 'next text.' } });
		expect((await run([present], { [PAGE]: ok() })).problems).toStrictEqual([]);
		const absent = cite({ textDirective: { start: "The element's value", end: 'no such ending' } });
		expect((await run([absent], { [PAGE]: ok() })).problems.map(p => p.kind)).toStrictEqual(['directive-missing']);
	});

	test('[check-007] accepts a cited section number that is the section or an ancestor of it', async () => {
		for (const secno of ['4.10.5.1.17', '4.10.5.1', '4.10']) {
			expect((await run([cite({ secno })], { [PAGE]: ok() })).problems).toStrictEqual([]);
		}
	});

	test('[check-008] reports a section number the section no longer has', async () => {
		for (const secno of ['4.10.5.1.18', '4.10.5.1.17.1', '4.1']) {
			const { problems } = await run([cite({ secno })], { [PAGE]: ok() });
			expect(problems.map(p => p.kind)).toStrictEqual(['secno-stale']);
			expect(problems[0]?.message).toContain('4.10.5.1.17');
		}
	});

	test('[check-009] skips the section number when the page does not number its headings', async () => {
		const html = '<body><h4 id="sec">File Upload state</h4><p>Text.</p></body>';
		expect((await run([cite({ secno: '9.9' })], { [PAGE]: ok(html) })).problems).toStrictEqual([]);
	});

	test('[check-010] reports a changed section with a sentence diff and refreshes the lock entry', async () => {
		const lock = lockOf({
			[`${PAGE}#sec`]: {
				text: "File Upload state The element's value attribute may be omitted. A second sentence follows.",
			},
		});
		const { problems, lock: next } = await run([cite()], { [PAGE]: ok() }, lock);
		expect(problems.map(p => p.kind)).toStrictEqual(['section-changed']);
		expect(problems[0]?.diff).toContain("-File Upload state The element's value attribute may be omitted.");
		expect(problems[0]?.diff).toContain("+File Upload state The element's value attribute must be omitted.");
		expect(next.sections[`${PAGE}#sec`]).toStrictEqual({
			hash: hashText(SEC_UNIT),
			text: splitSentences(SEC_UNIT),
			updatedAt: NOW,
		});
	});

	test('[check-011] keeps the lock entry, and its date, when the section is unchanged', async () => {
		const lock = lockOf({ [`${PAGE}#sec`]: { text: SEC_UNIT, updatedAt: EARLIER } });
		const { lock: next } = await run([cite()], { [PAGE]: ok() }, lock);
		expect(next).toStrictEqual(lock);
	});

	test('[check-012] adds a section the lock has not seen without reporting it', async () => {
		const { problems, lock } = await run([cite()], { [PAGE]: ok() });
		expect(problems).toStrictEqual([]);
		expect(lock.sections[`${PAGE}#sec`]).toMatchObject({ hash: hashText(SEC_UNIT), updatedAt: NOW });
	});

	test('[check-013] drops a lock entry that no citation uses any more', async () => {
		const lock = lockOf({ [`${PAGE}#old`]: { text: 'x' }, [`${PAGE}#sec`]: { text: SEC_UNIT } });
		expect(Object.keys((await run([cite()], { [PAGE]: ok() }, lock)).lock.sections)).toStrictEqual([`${PAGE}#sec`]);
	});

	test('[check-014] reports a failed page once and keeps its lock entries', async () => {
		const lock = lockOf({ [`${PAGE}#sec`]: { text: SEC_UNIT } });
		const citations = [cite(), cite({ line: 20, fragment: 'next', url: `${PAGE}#next` })];
		const { problems, lock: next } = await run(
			citations,
			{ [PAGE]: { status: 'failed', message: 'HTTP 503' } },
			lock,
		);
		expect(problems.map(p => [p.kind, p.message])).toStrictEqual([['fetch-failed', `${PAGE}: HTTP 503`]]);
		expect(next).toStrictEqual(lock);
	});

	test('[check-020] reports a page that no longer exists as a finding, and keeps its lock entries', async () => {
		const lock = lockOf({ [`${PAGE}#sec`]: { text: SEC_UNIT } });
		const citations = [cite(), cite({ line: 20, fragment: 'next', url: `${PAGE}#next` })];
		const { problems, lock: next } = await run(
			citations,
			{ [PAGE]: { status: 'failed', message: 'HTTP 404', permanent: true } },
			lock,
		);
		expect(problems.map(p => [p.kind, p.citation?.line])).toStrictEqual([['page-missing', 8]]);
		expect(next).toStrictEqual(lock);
	});

	test('[check-015] reports an unprocessed ReSpec source once and does not check its anchors', async () => {
		const html =
			'<script class="remove" src="https://www.w3.org/Tools/respec/respec-w3c"></script><h2 id="other">x</h2>';
		const citations = [cite({ fragment: 'dfn-naming-prohibited' }), cite({ line: 30, fragment: 'docconformance' })];
		expect((await run(citations, { [PAGE]: ok(html) })).problems.map(p => p.kind)).toStrictEqual([
			'unprocessed-source',
		]);
	});

	test('[check-016] reports a whole-page link only when something about it needs a section', async () => {
		const bare = cite({ fragment: null, url: PAGE });
		expect((await run([bare], { [PAGE]: ok() })).problems).toStrictEqual([]);
		expect((await run([{ ...bare, secno: '7.6' }], { [PAGE]: ok() })).problems.map(p => p.kind)).toStrictEqual([
			'no-fragment',
		]);
		expect(
			(await run([{ ...bare, quotes: [quote('A quote.')] }], { [PAGE]: ok() })).problems.map(p => p.kind),
		).toStrictEqual(['no-fragment']);
	});

	test('[check-017] passes orphan and inline quotes through', async () => {
		const { problems } = await run(
			[],
			{},
			{ sections: {} },
			{ orphanQuotes: [quote('orphan')], inlineQuotes: [quote('inline')] },
		);
		expect(problems.map(p => p.kind)).toStrictEqual(['orphan-quote', 'inline-quote']);
	});

	test('[check-019] reports an anchor that has no text, which could never be seen to change', async () => {
		const html =
			'<body><div id="alias"></div><h4 id="sec"><span class="secno">4.1</span> Title</h4><p>Text.</p></body>';
		const { problems, lock } = await run([cite({ fragment: 'alias', url: `${PAGE}#alias` })], { [PAGE]: ok(html) });
		expect(problems.map(p => p.kind)).toStrictEqual(['anchor-empty']);
		expect(lock.sections).toStrictEqual({});
	});

	test('[check-018] orders problems by how directly they say the citation is wrong', async () => {
		const lock = lockOf({ [`${PAGE}#sec`]: { text: 'File Upload state something else entirely' } });
		const citations = [
			cite({
				line: 1,
				secno: '9.9',
				quotes: [quote('A quote that is not there.')],
				textDirective: { start: 'no such text' },
			}),
			cite({ line: 2, fragment: 'gone' }),
		];
		expect((await run(citations, { [PAGE]: ok() }, lock)).problems.map(p => p.kind)).toStrictEqual([
			'anchor-missing',
			'quote-mismatch',
			'directive-missing',
			'secno-stale',
			'section-changed',
		]);
	});

	test('[check-032] reports the definition of an element that is cited at the anchor of a term, whose few words could not show a change of the definition', async () => {
		const html = '<body><h4 id="sec"><span class="secno">4.1</span> a</h4><p>x</p></body>';
		const definition = cite({ file: 'packages/@markuplint/html-spec/src/spec.a.jsonc', line: 1 });
		const { problems, lock } = await run([definition], { [PAGE]: ok(html) });
		expect(problems.map(p => p.kind)).toStrictEqual(['anchor-thin']);
		expect(problems[0]?.message).toContain('`#sec`');
		expect(lock.sections).toStrictEqual({});
	});

	test('[check-033] reads a short section as a section when it is not the first line of the source file of an element', async () => {
		const html = '<body><h4 id="sec"><span class="secno">4.1</span> a</h4><p>x</p></body>';
		const accessibilityMapping = cite({ file: 'packages/@markuplint/html-spec/src/spec.a.jsonc', line: 2 });
		const elsewhere = cite({ file: 'packages/@markuplint/rules/src/r/README.md', line: 1 });
		expect((await run([accessibilityMapping, elsewhere], { [PAGE]: ok(html) })).problems).toStrictEqual([]);
	});

	test('[check-034] keeps a definition of an element that holds the text of a section', async () => {
		const html = `<body><h4 id="sec"><span class="secno">4.1</span> The a element</h4><p>${'It represents a hyperlink to another resource. '.repeat(3)}</p></body>`;
		const definition = cite({ file: 'packages/@markuplint/html-spec/src/spec.a.jsonc', line: 1 });
		const { problems, lock } = await run([definition], { [PAGE]: ok(html) });
		expect(problems).toStrictEqual([]);
		expect(Object.keys(lock.sections)).toStrictEqual([`${PAGE}#sec`]);
	});

	test('[check-035] still checks a quote of a definition whose anchor is too thin, so that the quote is not hidden behind the thin anchor', async () => {
		const html = '<body><h4 id="sec"><span class="secno">4.1</span> a</h4><p>x</p></body>';
		const definition = cite({
			file: 'packages/@markuplint/html-spec/src/spec.a.jsonc',
			line: 1,
			quotes: [quote('A quote that is not there.')],
		});
		const { problems, lock } = await run([definition], { [PAGE]: ok(html) });
		expect(problems.map(p => p.kind)).toStrictEqual(['anchor-thin', 'quote-mismatch']);
		expect(lock.sections).toStrictEqual({});
	});

	test('[check-036] reports the section of a role or a property, which the generated data cites, when its anchor is too thin', async () => {
		const html = '<body><h4 id="sec"><span class="secno">4.1</span> a</h4><p>x</p></body>';
		const derived = cite({
			file: 'packages/@markuplint/html-spec/index.json',
			line: 10,
			url: `${ARIA}#sec`,
			page: ARIA,
		});
		const { problems, lock } = await run([derived], { [ARIA]: ok(html) });
		expect(problems.map(p => p.kind)).toStrictEqual(['anchor-thin']);
		expect(problems[0]?.message).toContain('role or property');
		expect(lock.sections).toStrictEqual({});
	});

	test('[check-037] keeps the section of a role or a property that holds a sentence, shorter than the definition of an element has to be', async () => {
		const html = `<body><h4 id="sec"><span class="secno">4.1</span> tab</h4><p>A short description of the role in a sentence.</p></body>`;
		const derived = cite({
			file: 'packages/@markuplint/html-spec/index.json',
			line: 10,
			url: `${ARIA}#sec`,
			page: ARIA,
		});
		const { problems, lock } = await run([derived], { [ARIA]: ok(html) });
		expect(problems).toStrictEqual([]);
		expect(Object.keys(lock.sections)).toStrictEqual([`${ARIA}#sec`]);
	});

	test('[check-038] does not lock the section for a thin definition, and leaves the lock to another citation of the same section', async () => {
		const html = '<body><h4 id="sec"><span class="secno">4.1</span> a</h4><p>x</p></body>';
		const definition = cite({ file: 'packages/@markuplint/html-spec/src/spec.a.jsonc', line: 1 });
		const elsewhere = cite({ file: 'packages/@markuplint/rules/src/r/README.md', line: 4 });
		const { problems, lock } = await run([definition, elsewhere], { [PAGE]: ok(html) });
		expect(problems.map(p => p.kind)).toStrictEqual(['anchor-thin']);
		expect(Object.keys(lock.sections)).toStrictEqual([`${PAGE}#sec`]);
	});

	test('[check-039] reads the term of an obsolete element, which the generated data cites and which is a line long, as a section', async () => {
		const html = '<body><dl><dt><dfn id="xmp">xmp</dfn></dt><dd>Use pre instead.</dd></dl></body>';
		const derived = cite({
			file: 'packages/@markuplint/html-spec/index.json',
			line: 10,
			url: `${PAGE}#xmp`,
			fragment: 'xmp',
		});
		const { problems, lock } = await run([derived], { [PAGE]: ok(html) });
		expect(problems).toStrictEqual([]);
		expect(Object.keys(lock.sections)).toStrictEqual([`${PAGE}#xmp`]);
	});

	test('[check-040] leaves the lock entry of a section as it was while its definition is cited at an anchor that is too thin', async () => {
		const html = '<body><h4 id="sec"><span class="secno">4.1</span> a</h4><p>x</p></body>';
		const definition = cite({ file: 'packages/@markuplint/html-spec/src/spec.a.jsonc', line: 1 });
		const earlier = lockOf({ [`${PAGE}#sec`]: { text: 'The a element represents a hyperlink.' } });
		const { problems, lock } = await run([definition], { [PAGE]: ok(html) }, earlier);
		expect(problems.map(p => p.kind)).toStrictEqual(['anchor-thin']);
		expect(lock.sections).toStrictEqual(earlier.sections);
	});

	test('[check-044] does not report a quote of a group whose other page could not be read, as the quote may be on that page', async () => {
		const shared = quote('Text only the other page has.', 'r/index.ts:3');
		const citations = [
			cite({ file: 'r/index.ts', quotes: [shared] }),
			cite({ file: 'r/index.ts', page: OTHER, url: `${OTHER}#next`, fragment: 'next', quotes: [shared] }),
		];
		const { problems } = await run(citations, { [PAGE]: ok(), [OTHER]: { status: 'failed', message: 'HTTP 503' } });
		expect(problems.map(p => p.kind)).toStrictEqual(['fetch-failed']);
	});

	test('[check-045] does not report a quote of a group whose other anchor is gone, as the quote may be in its section', async () => {
		const shared = quote('Text only the gone section had.', 'r/index.ts:3');
		const citations = [
			cite({ file: 'r/index.ts', quotes: [shared] }),
			cite({ file: 'r/index.ts', page: OTHER, url: `${OTHER}#gone`, fragment: 'gone', quotes: [shared] }),
		];
		const { problems } = await run(citations, { [PAGE]: ok(), [OTHER]: ok() });
		expect(problems.map(p => p.kind)).toStrictEqual(['anchor-missing']);
	});
});

describe('check: a source file of a framework', () => {
	const RAW = 'https://raw.githubusercontent.com/withastro/astro/main/packages/astro/src/util.ts';
	const BLOB = 'https://github.com/withastro/astro/blob/main/packages/astro/src/util.ts';
	const KEY = `${RAW}#addAttribute`;
	const FILE = 'export function addAttribute(value, key) {\n\treturn value;\n}\n\nexport const other = 1;\n';
	const UNIT = 'export function addAttribute(value, key) {\n\treturn value;\n}';

	const cites = (overrides: Partial<Citation> = {}): Citation =>
		cite({ url: `${BLOB}#addAttribute`, page: RAW, fragment: 'addAttribute', ...overrides });
	const lockedAs = (text: string): Lock => ({
		sections: { [KEY]: { hash: hashText(text), text, updatedAt: EARLIER } },
	});

	test('[check-021] stores the declaration as its lines, and reports nothing while it holds', async () => {
		const first = await run([cites()], { [RAW]: ok(FILE) });
		expect(first.problems).toStrictEqual([]);
		expect(first.lock.sections[KEY]).toStrictEqual({ hash: hashText(UNIT), text: UNIT, updatedAt: NOW });
		expect((await run([cites()], { [RAW]: ok(FILE) }, lockedAs(UNIT))).problems).toStrictEqual([]);
	});

	test('[check-022] reports a changed declaration with the changed lines, and a change elsewhere in the file with nothing', async () => {
		const changed = FILE.replace('return value;', 'return String(value);');
		const { problems } = await run([cites()], { [RAW]: ok(changed) }, lockedAs(UNIT));
		expect(problems.map(p => p.kind)).toStrictEqual(['section-changed']);
		expect(problems[0]?.message).toBe('The cited declaration changed since 2026-09-01');
		expect(problems[0]?.diff).toContain('-\treturn value;');
		expect(problems[0]?.diff).toContain('+\treturn String(value);');

		const elsewhere = `${FILE}\nexport const added = 2;\n`;
		expect((await run([cites()], { [RAW]: ok(elsewhere) }, lockedAs(UNIT))).problems).toStrictEqual([]);
	});

	test('[check-023] reports a declaration that the file no longer has, and keeps its entry in the lock', async () => {
		const renamed = FILE.replace('addAttribute', 'renderAttribute');
		const { problems, lock } = await run([cites()], { [RAW]: ok(renamed) }, lockedAs(UNIT));
		expect(problems.map(p => p.kind)).toStrictEqual(['anchor-missing']);
		expect(problems[0]?.message).toBe(`\`addAttribute\` is not declared at the top level of ${BLOB}`);
		expect(lock.sections[KEY]?.hash).toBe(hashText(UNIT));
	});

	test('[check-024] reports a source file that is gone as a page that no longer exists', async () => {
		const { problems } = await run([cites()], {
			[RAW]: { status: 'failed', message: 'HTTP 404', permanent: true },
		});
		expect(problems.map(p => p.kind)).toStrictEqual(['page-missing']);
		expect(problems[0]?.citation?.url).toBe(`${BLOB}#addAttribute`);
	});

	test('[check-025] looks a quote up in the declaration, and reports one that it does not hold', async () => {
		expect((await run([cites({ quotes: [quote('return value;')] })], { [RAW]: ok(FILE) })).problems).toStrictEqual(
			[],
		);
		const { problems } = await run([cites({ quotes: [quote('return String(value);')] })], { [RAW]: ok(FILE) });
		expect(problems.map(p => p.kind)).toStrictEqual(['quote-mismatch']);
	});

	test('[check-026] needs the name of the declaration when it quotes the file', async () => {
		const { problems } = await run([cites({ fragment: null, url: BLOB, quotes: [quote('return value;')] })], {
			[RAW]: ok(FILE),
		});
		expect(problems.map(p => p.kind)).toStrictEqual(['no-fragment']);
	});

	test('[check-030] stores the lines of a declaration as they are, not split into sentences', async () => {
		const code = "function f(terse) {\n\treturn terse ? 'a' : 'b'; // end. Next\n}";
		const { lock } = await run([cites({ fragment: 'f', url: `${BLOB}#f` })], { [RAW]: ok(`${code}\n`) });
		expect(lock.sections[`${RAW}#f`]?.text).toBe(code);
	});

	test('[check-031] reads the page that collecting a link to a source file names', async () => {
		const comment = `/**\n * @see ${BLOB}#addAttribute\n */\nexport const TABLE = {};\n`;
		const [collected] = (await collectFromSource(comment, 'p/literal-values.ts')).citations;
		expect(collected).toBeDefined();
		const { problems, lock } = await run(collected === undefined ? [] : [collected], { [RAW]: ok(FILE) });
		expect(problems).toStrictEqual([]);
		expect(Object.keys(lock.sections)).toStrictEqual([KEY]);
	});
});

describe('check: a text fragment without a fragment', () => {
	const whole = (overrides: Partial<Citation> = {}) => cite({ fragment: null, url: PAGE, ...overrides });

	test('[check-027] finds the text fragment of a link to a whole page in the text of the page', async () => {
		const { problems, lock } = await run(
			[whole({ textDirective: { start: "The element's value attribute", end: 'must be omitted' } })],
			{ [PAGE]: ok() },
		);
		expect(problems).toStrictEqual([]);
		expect(lock.sections).toStrictEqual({});
	});

	test('[check-028] reports the text fragment of a link to a whole page that is no longer on the page', async () => {
		const { problems } = await run([whole({ textDirective: { start: 'a sentence that was reworded' } })], {
			[PAGE]: ok(),
		});
		expect(problems.map(p => p.kind)).toStrictEqual(['directive-missing']);
		expect(problems[0]?.message).toContain('a sentence that was reworded');
	});

	test('[check-029] reports nothing for a link to a whole page that quotes, numbers and points at nothing', async () => {
		expect((await run([whole()], { [PAGE]: ok() })).problems).toStrictEqual([]);
	});
});

describe('check: the csstree syntax reference', () => {
	const DOCS = 'https://csstree.github.io/docs/syntax/';
	const KEY = `${DOCS}#Type:length`;
	// A sentence break in the text shows that it is stored as it is, not split into sentences.
	const UNIT = 'length = <generic>. Matched by code.\nunits: px em';
	const syntax = (definitions: Record<string, string>): PageResult =>
		ok(JSON.stringify({ version: '9.9.9', definitions }));

	const cites = (overrides: Partial<Citation> = {}): Citation =>
		cite({ url: KEY, page: DOCS, fragment: 'Type:length', ...overrides });

	test('[check-041] stores the definition as its lines, and reports nothing while it holds', async () => {
		const first = await run([cites()], { [DOCS]: syntax({ 'Type:length': UNIT }) });
		expect(first.problems).toStrictEqual([]);
		expect(first.lock.sections[KEY]).toStrictEqual({ hash: hashText(UNIT), text: UNIT, updatedAt: NOW });
	});

	test('[check-042] reports a changed definition as a definition, with the changed lines', async () => {
		const lock: Lock = { sections: { [KEY]: { hash: hashText(UNIT), text: UNIT, updatedAt: EARLIER } } };
		const { problems } = await run(
			[cites()],
			{ [DOCS]: syntax({ 'Type:length': 'length = <generic>. Matched by code.\nunits: px em rem' }) },
			lock,
		);
		expect(problems.map(p => p.kind)).toStrictEqual(['section-changed']);
		expect(problems[0]?.message).toBe('The cited definition changed since 2026-09-01');
		expect(problems[0]?.diff).toContain('+units: px em rem');
	});

	test('[check-043] reports a type that css-tree does not define, with the version it read', async () => {
		const { problems } = await run([cites()], { [DOCS]: syntax({}) });
		expect(problems.map(p => p.kind)).toStrictEqual(['anchor-missing']);
		expect(problems[0]?.message).toBe('`Type:length` is not defined by css-tree 9.9.9');
	});
});

describe('check: a specification that moved to another host', () => {
	const OLD = 'https://old.example/spec/';
	const NEW = 'https://new.example/spec/';
	const MOVED = [{ from: OLD, to: NEW }];
	const PAGE_NEW = `${NEW}input.html`;
	const KEY_NEW = `${PAGE_NEW}#sec`;
	const KEY_OLD = `${OLD}input.html#sec`;
	const runMoved = async (lock: Lock, moved = MOVED) =>
		await check({
			citations: [cite({ url: KEY_NEW, page: PAGE_NEW })],
			orphanQuotes: [],
			inlineQuotes: [],
			pages: new Map([[PAGE_NEW, ok()]]),
			lock,
			now: NOW,
			moved,
		});

	test('[check-046] compares a section with the one that the lock holds under the old host, and reports a difference as a change', async () => {
		const lock = lockOf({
			[KEY_OLD]: {
				text: "File Upload state The element's value attribute may be omitted. A second sentence follows.",
			},
		});
		const { problems, lock: next } = await runMoved(lock);
		expect(problems.map(p => p.kind)).toStrictEqual(['section-changed']);
		expect(problems[0]?.message).toBe(`The cited section changed since 2026-09-01 (moved from ${KEY_OLD})`);
		expect(problems[0]?.diff).toContain("-File Upload state The element's value attribute may be omitted.");
		expect(Object.keys(next.sections)).toStrictEqual([KEY_NEW]);
	});

	test('[check-047] reports nothing for a section whose text is the same under the old host, and keeps the date it was accepted', async () => {
		const lock = lockOf({ [KEY_OLD]: { text: SEC_UNIT } });
		const { problems, lock: next } = await runMoved(lock);
		expect(problems).toStrictEqual([]);
		expect(next.sections[KEY_NEW]?.hash).toBe(hashText(SEC_UNIT));
		expect(next.sections[KEY_NEW]?.updatedAt).toBe(EARLIER);
	});

	test('[check-048] stores a section as new when the lock holds nothing under the old host, or the old host is not in the map', async () => {
		expect((await runMoved(EMPTY_LOCK)).problems).toStrictEqual([]);
		expect((await runMoved(lockOf({ [KEY_OLD]: { text: 'Another text.' } }), [])).problems).toStrictEqual([]);
	});

	test('[check-056] says both that a section moved and which issue tracks it', async () => {
		const open: PageResult = { status: 'ok', html: JSON.stringify({ state: 'open', state_reason: null }) };
		const { problems } = await check({
			citations: [cite({ url: KEY_NEW, page: PAGE_NEW })],
			orphanQuotes: [],
			inlineQuotes: [],
			pages: new Map([[PAGE_NEW, ok()]]),
			lock: lockOf({ [KEY_OLD]: { text: 'Another text.' } }),
			now: NOW,
			moved: MOVED,
			upstream: {
				entries: [{ kind: 'section', section: KEY_NEW, issue: 5014 }],
				results: new Map([['https://api.github.com/repos/markuplint/markuplint/issues/5014', open]]),
			},
		});
		expect(problems.map(p => p.message)).toStrictEqual([
			`The cited section changed since 2026-09-01 (moved from ${KEY_OLD}). Tracked by #5014.`,
		]);
	});

	test('[check-052] reports an entry of the map that the lock holds no section under, once the lock has been refreshed', () => {
		const refreshed = lockOf({ [KEY_NEW]: { text: SEC_UNIT } });
		expect(checkMovedEntries(refreshed, MOVED)).toStrictEqual([
			{
				kind: 'moved-entry-stale',
				citation: null,
				message: `MOVED_PREFIXES maps ${OLD} to ${NEW}, but the lock holds no section under ${OLD}. Remove the entry from scripts/spec-citations/check.ts.`,
			},
		]);
	});

	test('[check-053] reports no entry of the map while the lock still holds a section under the old host, or has no section at all', () => {
		expect(checkMovedEntries(lockOf({ [KEY_OLD]: { text: SEC_UNIT } }), MOVED)).toStrictEqual([]);
		expect(checkMovedEntries(EMPTY_LOCK, MOVED)).toStrictEqual([]);
	});
});

describe('check: the upstream state that tracking issues wait for', () => {
	const KEY = `${PAGE}#sec`;
	const OWN = 'https://api.github.com/repos/markuplint/markuplint/issues/5014';
	const PR_API = 'https://api.github.com/repos/whatwg/html/issues/13245';
	const open: PageResult = { status: 'ok', html: JSON.stringify({ state: 'open', state_reason: null }) };
	const merged: PageResult = {
		status: 'ok',
		html: JSON.stringify({ state: 'closed', pull_request: { merged_at: '2026-12-10T00:00:00Z' } }),
	};
	const runUpstream = async (results: Record<string, PageResult>, lock: Lock = EMPTY_LOCK) =>
		await check({
			citations: [cite()],
			orphanQuotes: [],
			inlineQuotes: [],
			pages: new Map([[PAGE, ok()]]),
			lock,
			now: NOW,
			upstream: {
				entries: [
					{ kind: 'section', section: KEY, issue: 5014 },
					{ kind: 'proposal', url: 'https://github.com/whatwg/html/pull/13245', issue: 5014 },
				],
				results: new Map(Object.entries(results)),
			},
		});

	test('[check-049] names the issue that tracks a section when the section changed', async () => {
		const lock = lockOf({ [KEY]: { text: 'File Upload state Another text.' } });
		const { problems } = await runUpstream({ [OWN]: open, [PR_API]: open }, lock);
		expect(problems.map(p => p.kind)).toStrictEqual(['section-changed']);
		expect(problems[0]?.message).toBe('The cited section changed since 2026-09-01. Tracked by #5014.');
	});

	test('[check-050] reports a settled proposal with the other findings', async () => {
		const { problems } = await runUpstream({ [OWN]: open, [PR_API]: merged });
		expect(problems).toStrictEqual([
			{
				kind: 'upstream-settled',
				citation: null,
				message:
					'#5014 tracks https://github.com/whatwg/html/pull/13245, which was merged. Review #5014 against what was merged.',
			},
		]);
	});

	test('[check-054] reports a closed tracking issue, and puts it before the diffs of the sections that changed', async () => {
		const closed: PageResult = {
			status: 'ok',
			html: JSON.stringify({ state: 'closed', state_reason: 'completed' }),
		};
		const lock = lockOf({ [KEY]: { text: 'File Upload state Another text.' } });
		const { problems } = await runUpstream({ [OWN]: closed, [PR_API]: open }, lock);
		expect(problems.map(p => p.kind)).toStrictEqual(['upstream-entry-stale', 'section-changed']);
		expect(problems[0]?.message).toBe(
			`#5014 is closed, but UPSTREAM_TRACKING still tracks ${KEY}, https://github.com/whatwg/html/pull/13245. Remove the entries from scripts/spec-citations/upstream.ts.`,
		);
	});

	test('[check-055] reports a tracked section that no file cites any more', async () => {
		const { problems } = await check({
			citations: [],
			orphanQuotes: [],
			inlineQuotes: [],
			pages: new Map(),
			lock: EMPTY_LOCK,
			now: NOW,
			upstream: { entries: [{ kind: 'section', section: KEY, issue: 5014 }], results: new Map([[OWN, open]]) },
		});
		expect(problems).toStrictEqual([
			{
				kind: 'upstream-entry-stale',
				citation: null,
				message: `#5014 is tracked at ${KEY} in UPSTREAM_TRACKING, but no file cites it any more. Remove the entry from scripts/spec-citations/upstream.ts.`,
			},
		]);
	});

	test('[check-051] compares nothing upstream when the input has none', async () => {
		const { problems } = await check({
			citations: [cite()],
			orphanQuotes: [],
			inlineQuotes: [],
			pages: new Map([[PAGE, ok()]]),
			lock: EMPTY_LOCK,
			now: NOW,
		});
		expect(problems).toStrictEqual([]);
	});

	test('[check-057] gives a changed section the subject of its current text, so that a second change is a finding of its own', async () => {
		const lock = lockOf({ [`${PAGE}#sec`]: { text: 'An older text.' } });
		const { problems } = await run([cite()], { [PAGE]: ok() }, lock);
		expect(problems[0]?.subject).toBe(`${PAGE}#sec ${hashText(SEC_UNIT)}`);
	});
});
