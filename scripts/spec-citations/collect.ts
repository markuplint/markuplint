import type { Citation, CollectResult, Quote, TextDirective } from './types.ts';

import type { CommentRange, Node, SourceFile } from 'typescript/ast';
import { SyntaxKind, getLeadingCommentRanges } from 'typescript/ast';

import { CSSTREE_SYNTAX_PAGE, isCsstreeSyntaxPath } from './csstree.ts';
import { parseSource, RAW_SOURCE_HOST } from './extract-source.ts';
import { normalizeSpecText } from './normalize.ts';

type ParsedUrl = Pick<Citation, 'fragment' | 'page' | 'textDirective' | 'url'>;

export type MarkdownOptions = {
	/** Report blockquotes with no spec link beside them. Off for prose that is not a rule README. */
	readonly orphanQuotes?: boolean;
};

const BARE_URL = /https?:\/\/[^\s<>"'`{}]+/g;
const SECTION_SIGN = /§\s*(\d+(?:\.\d+)*)/;
/** A bare section number in the text of a link to the HTML Living Standard, e.g. `HTML Living Standard 13.1.2.3 Attributes`. */
const BARE_SECNO = /(?:^|\s)(\d+(?:\.\d+)+)(?=\s|$)/;
const INLINE_QUOTE_MIN_WORDS = 6;
/** A code span of Markdown: between a run of backticks and the next run of the same length, which a longer run may hold a single backtick in. */
const CODE_SPAN = /(`+)(?:(?!\1)[\s\S])*?\1/g;
/** What GitHub makes of a line selection (`#L11`, `#L11-L52`, `#L11C3-L12C5`): a range of a file, not the name of a declaration. */
const LINE_ANCHOR = /^L\d+(?:C\d+)?(?:-L\d+(?:C\d+)?)?$/;

/**
 * The repositories (`owner/repo`) whose source files the declarations of how a framework renders a literal
 * cite. A list rather than every repository: `github.com` is also where markuplint's own files and the
 * projects that a README only recommends (`rviscomi/capo.js`) are linked, and those say nothing that a table
 * was read from. Names are in lower case, and a link is matched regardless of case.
 *
 * Add the repository of a framework here, and its documentation site to `FRAMEWORK_DOCS`, when a spec package
 * or a parser starts to cite it: a framework that is not listed is not monitored, and nothing fails.
 */
const SOURCE_REPOS: ReadonlySet<string> = new Set([
	'alpinejs/alpine',
	'babel/babel',
	'bigskysoftware/htmx',
	'facebook/react',
	'pugjs/pug',
	'sveltejs/svelte',
	'vuejs/core',
	'withastro/astro',
]);

/** The documentation sites of the frameworks that the same declarations cite (see `SOURCE_REPOS` for adding one). */
const FRAMEWORK_DOCS: ReadonlySet<string> = new Set([
	'alpinejs.dev',
	'docs.astro.build',
	'ejs.co',
	'htmx.org',
	'pugjs.org',
	'react.dev',
	'svelte.dev',
	'vuejs.org',
]);

/**
 * The specification hosts, besides WHATWG's (`*.spec.whatwg.org`), W3C's (`www.w3.org/TR/`, `w3c.github.io`) and
 * the HTML translation, that the packages cite: the CSS working group, the Microformats wiki that
 * keeps the registry of link types, the IETF and the RFC Editor, ECMAScript, the Web Incubator CG, the Immersive Web
 * CG and the IANA registries. A section of such a page is addressed by an id when it has one; a page that has none (a registry, a
 * wiki page) is cited whole.
 *
 * `svgwg.org` is not cited any more: its copies of SVG 2 and SVG Animations stopped being updated (they name
 * themselves the Editor's Draft of 14 September 2025, read on 2026-12-05; #5056), and the drafts that are maintained
 * are at `w3c.github.io/svgwg/`. It stays listed so that a citation of it is still read, and `citations-policy.spec.ts`
 * fails on it, rather than letting it go unwatched without a word. The lock holds the sections of SVG 2 and SVG
 * Animations under the new host now (#5067). A citation that moves to another host adds an entry to
 * `MOVED_PREFIXES` in `check.ts`, which compares the sections at the new host with the lock's old keys, or the edits
 * made since go into the lock unreported.
 */
const SPEC_HOSTS: ReadonlySet<string> = new Set([
	'datatracker.ietf.org',
	'drafts.csswg.org',
	'immersive-web.github.io',
	'microformats.org',
	'privacycg.github.io',
	'svgwg.org',
	'tc39.es',
	'wicg.github.io',
	'www.iana.org',
	'www.rfc-editor.org',
]);

/**
 * The part after the host of the raw file that `https://github.com/<owner>/<repo>/blob/<ref>/<path>` shows
 * (`<owner>/<repo>/<ref>/<path>`), or `null` when the URL is not a link to a file of a listed repository.
 * The `<ref>` is one segment: the declarations cite the default branch of each repository.
 */
function rawPathOf(url: URL): string | null {
	if (url.hostname !== 'github.com') {
		return null;
	}
	const [, owner = '', repo = '', blob, ref = '', ...path] = url.pathname.split('/');
	if (
		blob !== 'blob' ||
		!SOURCE_REPOS.has(`${owner}/${repo}`.toLowerCase()) ||
		ref === '' ||
		path.every(s => s === '')
	) {
		return null;
	}
	// The owner and the repository are in lower case, which is how the list has them, so that a link written in
	// another case is the same file and the same entry of the lock.
	return [owner.toLowerCase(), repo.toLowerCase(), ref, ...path].join('/');
}

/**
 * Whether the monitor watches a URL: the specification hosts (the WHATWG standards, the W3C and IETF
 * specifications and the others of `SPEC_HOSTS`), the documentation sites of the frameworks, and a link to a
 * file of a listed repository. A host that serves more than a specification is limited to the path of the
 * specification: the translation at `momdo.github.io/html`, `www.w3.org/TR`, the JSX specification at
 * `react.github.io/jsx`, the explainers of Open UI at `open-ui.org/components/` and the previews of the pull requests to
 * the HTML Standard at `whatpr.org/html/`; `www.w3.org` also to `/standards/types/`, the page of the kinds of W3C
 * documents that the data cites for the status of a Community Group report. The csstree documentation is watched for its syntax reference only, which
 * `@markuplint/types` cites for the grammar of a CSS type; the page is drawn by script, so it is read from the
 * installed css-tree rather than fetched (`csstree.ts`). Anything else is informative, and not worth a report when
 * it changes.
 */
function isWatched(url: URL): boolean {
	if (FRAMEWORK_DOCS.has(url.hostname) || SPEC_HOSTS.has(url.hostname)) {
		return true;
	}
	// Every WHATWG standard has a host of its own under `spec.whatwg.org`: HTML, DOM, URL, Infra, Fetch, MIME Sniffing.
	if (url.hostname.endsWith('.spec.whatwg.org')) {
		return true;
	}
	switch (url.hostname) {
		case 'w3c.github.io': {
			return true;
		}
		// The JSX specification is published at `react.github.io/jsx/`. The host also serves other projects of the
		// organization, so only that path is watched.
		case 'react.github.io': {
			return url.pathname === '/jsx' || url.pathname.startsWith('/jsx/');
		}
		case 'momdo.github.io': {
			return url.pathname === '/html' || url.pathname.startsWith('/html/');
		}
		case 'csstree.github.io': {
			return isCsstreeSyntaxPath(url.pathname);
		}
		// The explainers of Open UI are the only definition of the markup of a proposal that no specification has taken
		// up yet (`toolbar`), so the first line of its source file cites one. The host also serves the meetings, the
		// guides and the charter of the group, which are not definitions. Its research pages are under `/components/` too,
		// so one that is cited is read as an explainer is; one that nothing cites is not fetched.
		case 'open-ui.org': {
			return url.pathname.startsWith('/components/');
		}
		// The preview of a pull request to the HTML Standard, built from its head (`whatpr.org/html/<n>/`): the only text
		// that defines the markup a pull request proposes (`poster`) until it merges, so the first line of its source file
		// cites one. The host serves the previews of the other WHATWG standards under other paths, which are not watched.
		// A preview is not stable: once the pull request merges, the citations move to the HTML Standard itself (and the
		// entries of `UPSTREAM_TRACKING` that name the preview go); if it is closed, the data written from it goes.
		case 'whatpr.org': {
			return url.pathname.startsWith('/html/');
		}
		// The specifications, and the page that defines the kinds of W3C documents, which the data cites for the
		// status of a Community Group report whose draft does not state it in a stable passage (`model`).
		case 'www.w3.org': {
			return url.pathname.startsWith('/TR/') || url.pathname.startsWith('/standards/types/');
		}
		default: {
			return rawPathOf(url) !== null;
		}
	}
}

/**
 * A malformed percent-escape (`URIError`) is kept as written. The `catch` has no `isFatalError()` guard on purpose:
 * the only thing in the `try` is the runtime's decoder, so nothing of ours can be mistaken for the failure.
 */
function safeDecode(text: string): string {
	try {
		return decodeURIComponent(text);
	} catch {
		return text;
	}
}

function parseDirective(raw: string): TextDirective | null {
	const part = raw.split('&').find(p => p.startsWith('text='));
	if (part === undefined) {
		return null;
	}
	const segments = part.slice('text='.length).split(',');
	let prefix: string | undefined;
	let suffix: string | undefined;
	if (segments.length > 1 && segments[0]?.endsWith('-')) {
		prefix = safeDecode((segments.shift() ?? '').slice(0, -1));
	}
	if (segments.length > 1 && segments.at(-1)?.startsWith('-')) {
		suffix = safeDecode((segments.pop() ?? '').slice(1));
	}
	const start = safeDecode(segments[0] ?? '');
	if (start === '') {
		return null;
	}
	const end = segments[1] === undefined ? undefined : safeDecode(segments[1]);
	return {
		...(prefix === undefined ? {} : { prefix }),
		start,
		...(end === undefined ? {} : { end }),
		...(suffix === undefined ? {} : { suffix }),
	};
}

/**
 * Parses a URL written in a document. Returns `null` for a host the monitor
 * does not watch (MDN, the pages of open-ui.org outside `/components/`, translations on waic.jp, `www.w3.org/WAI`…),
 * which are informative and are not worth a report when they change.
 *
 * A link to a source file of a framework (`github.com/<owner>/<repo>/blob/…#<name>`) is parsed as the raw
 * file, which is what is fetched, and its fragment is the name of a declaration in it, not an element id
 * (`extractDeclaration`). A line range (`#L11-L52`) names no declaration and is read as a link to the whole file,
 * which, like a whole-page link of a specification, is collected and not checked: it has no section to hash.
 * A quote beside such a link is reported as `no-fragment`, as it is beside a whole-page link. The text fragment
 * of a source link is dropped, as it names no passage of a file.
 *
 * Returns `null` too for a `github.com` URL that is not a link to a file of a listed repository (the root of
 * a repository, an Issue, a directory, or an unlisted repository).
 */
export function parseSpecUrl(raw: string): ParsedUrl | null {
	let url: URL;
	try {
		url = new URL(raw);
	} catch {
		// The runtime reports an unparsable URL as a `TypeError`, which `isFatalError()` would treat as our own bug;
		// the `try` holds only that constructor call, so the guard is left out.
		return null;
	}
	if (!isWatched(url)) {
		return null;
	}
	const hash = raw.indexOf('#');
	const page = hash === -1 ? raw : raw.slice(0, hash);
	const rest = hash === -1 ? '' : raw.slice(hash + 1);
	const directiveAt = rest.indexOf(':~:');
	const fragmentRaw = directiveAt === -1 ? rest : rest.slice(0, directiveAt);
	const rawPath = rawPathOf(url);
	if (rawPath !== null) {
		const declaration = fragmentRaw === '' ? null : safeDecode(fragmentRaw);
		return {
			url: raw,
			page: `https://${RAW_SOURCE_HOST}/${rawPath}`,
			fragment: declaration !== null && LINE_ANCHOR.test(declaration) ? null : declaration,
			textDirective: null,
		};
	}
	return {
		url: raw,
		// The syntax reference is one page, with or without the slash, and it is read once.
		page: url.hostname === 'csstree.github.io' ? CSSTREE_SYNTAX_PAGE : page,
		fragment: fragmentRaw === '' ? null : safeDecode(fragmentRaw),
		textDirective: directiveAt === -1 ? null : parseDirective(rest.slice(directiveAt + 3)),
	};
}

/**
 * Whether a URL found anywhere (code, a comment, data, prose), on any host, is only the start of one that a template expression completes:
 * it ends where `${` begins (the `ref` that `css-syntax.ts` of `@markuplint/types` builds from the name of a CSS type),
 * and names no section that can be checked. A `{` alone after a URL, and the `}` of a `{@link url}`, leave it a
 * citation.
 */
function completedByTemplate(text: string, match: RegExpExecArray): boolean {
	return match[0].endsWith('$') && text[match.index + match[0].length] === '{';
}

/** Trims what ends a sentence, and a `)` or `}` the URL does not open, off a URL found in running text. */
function trimBareUrl(raw: string): string {
	let url = raw;
	for (;;) {
		const last = url.at(-1) ?? '';
		const unbalancedParen = last === ')' && url.split('(').length < url.split(')').length;
		if (/[.,;:!?*]/.test(last) || unbalancedParen) {
			url = url.slice(0, -1);
		} else {
			return url;
		}
	}
}

function lineStartsOf(text: string): number[] {
	const starts = [0];
	for (let i = 0; i < text.length; i++) {
		if (text[i] === '\n') {
			starts.push(i + 1);
		}
	}
	return starts;
}

function lineOf(starts: readonly number[], offset: number): number {
	let low = 0;
	let high = starts.length - 1;
	while (low < high) {
		const mid = Math.ceil((low + high) / 2);
		if ((starts[mid] ?? 0) <= offset) {
			low = mid;
		} else {
			high = mid - 1;
		}
	}
	return low + 1;
}

function toCitation(
	parsed: ParsedUrl,
	file: string,
	line: number,
	secno: string | null,
	quotes: readonly Quote[],
): Citation {
	return { file, line, secno, quotes, ...parsed };
}

type Link = {
	readonly parsed: ParsedUrl;
	readonly line: number;
	readonly text: string;
};

type Paragraph = {
	readonly start: number;
	readonly lines: readonly string[];
	readonly links: readonly Link[];
	readonly isQuote: boolean;
};

/** Blanks fenced code and inline code with spaces so offsets and line numbers still line up. */
function maskCode(text: string): string {
	let fence: string | null = null;
	return text
		.split('\n')
		.map(line => {
			const marker = /^\s*(```|~~~)/.exec(line)?.[1];
			if (fence !== null) {
				if (marker === fence) {
					fence = null;
				}
				return ' '.repeat(line.length);
			}
			if (marker !== undefined) {
				fence = marker;
				return ' '.repeat(line.length);
			}
			return line.replaceAll(/`[^`\n]+`/g, m => ' '.repeat(m.length));
		})
		.join('\n');
}

function parseDestination(masked: string, from: number): { dest: string; end: number } | null {
	let i = from;
	while (masked[i] === ' ') {
		i++;
	}
	if (masked[i] === '<') {
		const close = masked.indexOf('>', i);
		return close === -1 ? null : { dest: masked.slice(i + 1, close), end: close + 1 };
	}
	const start = i;
	let depth = 0;
	for (; i < masked.length; i++) {
		const c = masked[i];
		if (c === '(') {
			depth++;
		} else if (c === ')') {
			if (depth === 0) {
				break;
			}
			depth--;
		} else if (c === ' ' || c === '\n') {
			break;
		}
	}
	return { dest: masked.slice(start, i), end: i };
}

function linkText(original: string, masked: string, closeBracket: number): string {
	let depth = 1;
	let i = closeBracket - 1;
	for (; i >= 0; i--) {
		if (masked[i] === ']') {
			depth++;
		} else if (masked[i] === '[') {
			depth--;
			if (depth === 0) {
				break;
			}
		}
	}
	return i < 0 ? '' : original.slice(i + 1, closeBracket);
}

function secnoOfLinkText(text: string, parsed: ParsedUrl): string | null {
	const sign = SECTION_SIGN.exec(text)?.[1];
	if (sign !== undefined) {
		return sign;
	}
	const host = new URL(parsed.page).hostname;
	if (host === 'html.spec.whatwg.org' || host === 'momdo.github.io') {
		return BARE_SECNO.exec(text)?.[1] ?? null;
	}
	return null;
}

function linksOf(original: string, masked: string, startLine: number): Link[] {
	const links: Link[] = [];
	const taken: [number, number][] = [];
	const lineAt = (offset: number) => startLine + (masked.slice(0, offset).match(/\n/g)?.length ?? 0);

	for (const match of masked.matchAll(/\]\(/g)) {
		const parsedDest = parseDestination(masked, match.index + 2);
		// A destination that a template expression completes (`#${name}`) shows how a link is built, as in a bare URL.
		if (parsedDest === null || parsedDest.dest.includes('${')) {
			continue;
		}
		const parsed = parseSpecUrl(parsedDest.dest);
		if (parsed === null) {
			continue;
		}
		const text = linkText(original, masked, match.index);
		// The link's visible text is taken too: it may itself be the URL, which is not a second citation.
		taken.push([match.index - text.length - 1, parsedDest.end]);
		links.push({ parsed, line: lineAt(match.index + 2), text });
	}
	for (const match of masked.matchAll(BARE_URL)) {
		if (taken.some(([from, to]) => match.index >= from && match.index < to) || completedByTemplate(masked, match)) {
			continue;
		}
		const parsed = parseSpecUrl(trimBareUrl(match[0]));
		if (parsed !== null) {
			links.push({ parsed, line: lineAt(match.index), text: '' });
		}
	}
	return links.toSorted((a, b) => a.line - b.line);
}

function paragraphsOf(text: string): Paragraph[] {
	const masked = maskCode(text);
	const originalLines = text.split('\n');
	const maskedLines = masked.split('\n');
	const paragraphs: Paragraph[] = [];
	let from = -1;
	const flush = (to: number) => {
		if (from === -1) {
			return;
		}
		const lines = originalLines.slice(from, to);
		const maskedBlock = maskedLines.slice(from, to).join('\n');
		paragraphs.push({
			start: from + 1,
			lines,
			links: linksOf(lines.join('\n'), maskedBlock, from + 1),
			isQuote: maskedLines.slice(from, to).every(l => l.trimStart().startsWith('>')),
		});
		from = -1;
	};
	for (const [i, line] of maskedLines.entries()) {
		if (line.trim() === '') {
			flush(i);
		} else if (from === -1) {
			from = i;
		}
	}
	flush(maskedLines.length);
	return paragraphs;
}

/** A list marker is Markdown structure, not text of the spec the list item came from. */
function stripListMarker(line: string): string {
	return line.replace(/^(?:[-*]|\d+\.)\s+/, '');
}

function quoteTextOf(lines: readonly string[]): string {
	return normalizeSpecText(lines.map(l => stripListMarker(l.replace(/^\s*>\s?/, ''))).join(' '));
}

/** `> [!NOTE]`, `> **Note:**`: a callout, not a passage of a specification. */
function isCallout(lines: readonly string[]): boolean {
	const first = (lines[0] ?? '').replace(/^\s*>\s?/, '');
	return /^\[!\w+\]/.test(first) || /^\*\*[^*]+\*\*/.test(first);
}

/**
 * Collects the spec URLs of a Markdown file and the passages quoted from them.
 *
 * A rule README quotes a spec in a blockquote and names the source on a line
 * beside it: `Cite: [..](url)` / `[..](url)より引用` after the quote, or a link in
 * the paragraph before it. The line after wins because that is the convention
 * the READMEs follow; a link that merely introduces the quote is the fallback.
 */
export function collectFromMarkdown(text: string, file: string, options: MarkdownOptions = {}): CollectResult {
	const paragraphs = paragraphsOf(text);
	const quotesByLink = new Map<Link, Quote[]>();
	const orphanQuotes: Quote[] = [];

	for (const [i, paragraph] of paragraphs.entries()) {
		if (!paragraph.isQuote || isCallout(paragraph.lines)) {
			continue;
		}
		const quote: Quote = {
			text: quoteTextOf(paragraph.lines),
			file,
			line: paragraph.start,
			group: `${file}:${paragraph.start}`,
		};
		const next = paragraphs[i + 1];
		const previous = paragraphs[i - 1];
		const target =
			next !== undefined && !next.isQuote && next.links.length > 0
				? next.links[0]
				: previous !== undefined && !previous.isQuote && previous.links.length > 0
					? previous.links.at(-1)
					: undefined;
		if (target === undefined) {
			orphanQuotes.push(quote);
		} else {
			quotesByLink.set(target, [...(quotesByLink.get(target) ?? []), quote]);
		}
	}

	const citations = paragraphs.flatMap(p =>
		p.links.map(link =>
			toCitation(
				link.parsed,
				file,
				link.line,
				secnoOfLinkText(link.text, link.parsed),
				quotesByLink.get(link) ?? [],
			),
		),
	);
	return { citations, orphanQuotes: options.orphanQuotes === false ? [] : orphanQuotes, inlineQuotes: [] };
}

type CommentBlock = {
	readonly pos: number;
	readonly lines: readonly { readonly text: string; readonly offset: number }[];
};

function commentRanges(source: SourceFile, text: string): CommentRange[] {
	const ranges = new Map<number, CommentRange>();
	const visit = (node: Node) => {
		for (const range of getLeadingCommentRanges(text, node.pos) ?? []) {
			ranges.set(range.pos, range);
		}
		for (const child of node.getChildren(source)) {
			visit(child);
		}
	};
	visit(source);
	return [...ranges.values()].toSorted((a, b) => a.pos - b.pos);
}

function blocksOf(ranges: readonly CommentRange[], text: string): CommentBlock[] {
	const blocks: CommentBlock[] = [];
	let run: { range: CommentRange; text: string; offset: number }[] = [];
	const flushRun = () => {
		if (run.length > 0) {
			blocks.push({ pos: run[0]?.range.pos ?? 0, lines: run.map(r => ({ text: r.text, offset: r.offset })) });
			run = [];
		}
	};
	for (const range of ranges) {
		if (range.kind === SyntaxKind.SingleLineCommentTrivia) {
			const raw = text.slice(range.pos, range.end);
			const lead = /^\/\/\s?/.exec(raw)?.[0].length ?? 2;
			const previous = run.at(-1);
			if (previous !== undefined && !/\S/.test(text.slice(previous.range.end, range.pos).replaceAll('\n', ' '))) {
				run.push({ range, text: raw.slice(lead), offset: range.pos + lead });
			} else {
				flushRun();
				run.push({ range, text: raw.slice(lead), offset: range.pos + lead });
			}
			continue;
		}
		flushRun();
		const raw = text.slice(range.pos, range.end);
		const lines: { text: string; offset: number }[] = [];
		let offset = range.pos;
		for (const line of raw.split('\n')) {
			const lead = /^\s*(?:\/\*\*?|\*(?!\/))?\s?/.exec(line)?.[0].length ?? 0;
			const content = line.slice(lead).replace(/\s*\*\/\s*$/, '');
			lines.push({ text: content, offset: offset + lead });
			offset += line.length + 1;
		}
		blocks.push({ pos: range.pos, lines });
	}
	flushRun();
	return blocks;
}

/**
 * Collects spec citations from a TypeScript file.
 *
 * Comments are located through the TypeScript scanner rather than a regular
 * expression because `'https://…'` in a string literal contains `//`. Quotes
 * are read only from comments: `>` lines, in the same shape a README uses.
 * A `>` is read only at the start of a comment line, so one that follows a list
 * marker (`- > quote`) is not a quote: write the quote in a paragraph of its own.
 * A `§` number belongs to the URL that follows it, except one that comes after a URL on the same line
 * (`@see <url> — Name §4.3.2`), which is that URL's: without the exception the number of one `@see` line
 * is compared with the section of the next.
 * A spec sentence written inline in double quotes is reported separately, so
 * that every quote has the one shape the monitor can check; a double quote in
 * a code span is a value, not a quotation mark, and is not counted.
 */
export async function collectFromSource(text: string, file: string): Promise<CollectResult> {
	const starts = lineStartsOf(text);
	const source = await parseSource('source.ts', text);
	const ranges = commentRanges(source, text);
	const citations: Citation[] = [];
	const inlineQuotes: Quote[] = [];

	for (const block of blocksOf(ranges, text)) {
		const found: { parsed: ParsedUrl; offset: number }[] = [];
		const secnos: { value: string; offset: number; link?: number }[] = [];
		const quoteLines: { text: string; line: number }[][] = [];
		let quoteRun: { text: string; line: number }[] = [];
		const prose: string[] = [];

		for (const line of block.lines) {
			const firstOfLine = found.length;
			for (const match of line.text.matchAll(BARE_URL)) {
				const parsed = completedByTemplate(line.text, match) ? null : parseSpecUrl(trimBareUrl(match[0]));
				if (parsed !== null) {
					found.push({ parsed, offset: line.offset + match.index });
				}
			}
			const sign = SECTION_SIGN.exec(line.text);
			if (sign?.[1] !== undefined) {
				const offset = line.offset + sign.index;
				// `@see <url> — Name §4.3.2`: a section sign that follows a URL on its own line is that URL's.
				const link = found.findLastIndex((f, i) => i >= firstOfLine && f.offset < offset);
				secnos.push({ value: sign[1], offset, ...(link === -1 ? {} : { link }) });
			}
			if (line.text.startsWith('>')) {
				quoteRun.push({
					text: stripListMarker(line.text.replace(/^>\s?/, '')),
					line: lineOf(starts, line.offset),
				});
			} else {
				if (quoteRun.length > 0) {
					quoteLines.push(quoteRun);
					quoteRun = [];
				}
				prose.push(line.text);
			}
		}
		if (quoteRun.length > 0) {
			quoteLines.push(quoteRun);
		}
		if (found.length === 0) {
			continue;
		}

		const quotes = quoteLines.map((run): Quote => {
			const line = run[0]?.line ?? 1;
			return { text: normalizeSpecText(run.map(r => r.text).join(' ')), file, line, group: `${file}:${line}` };
		});
		// A code span is not prose: `""` or `"false"` in one is a value, and counted as a quotation mark it pairs
		// the marks of the wrong sentences, so that it reports a sentence that is not one and misses one that is.
		// Only the marks in it are changed, so that its words still count in a sentence that holds it.
		// A paragraph at a time: a backtick left unclosed must not run on into the next one.
		const sentences = prose
			.join('\n')
			.split(/\n\s*\n/)
			.map(paragraph => paragraph.replaceAll(CODE_SPAN, span => span.replaceAll(/["“”]/g, "'")))
			.join(' ');
		for (const match of sentences.matchAll(/["“]([^"”]+)["”]/g)) {
			const sentence = normalizeSpecText(match[1] ?? '');
			if (sentence.split(' ').length >= INLINE_QUOTE_MIN_WORDS) {
				const line = lineOf(starts, block.pos);
				inlineQuotes.push({ text: sentence, file, line, group: `${file}:${line}` });
			}
		}

		const secnoOf = new Map<number, string>();
		for (const secno of secnos) {
			const following = found.findIndex(f => f.offset > secno.offset);
			const target = secno.link ?? (following === -1 ? found.length - 1 : following);
			if (!secnoOf.has(target)) {
				secnoOf.set(target, secno.value);
			}
		}
		for (const [i, entry] of found.entries()) {
			citations.push(
				toCitation(entry.parsed, file, lineOf(starts, entry.offset), secnoOf.get(i) ?? null, quotes),
			);
		}
	}

	const inComment = (offset: number) => ranges.some(r => offset >= r.pos && offset < r.end);
	for (const match of text.matchAll(BARE_URL)) {
		if (inComment(match.index) || completedByTemplate(text, match)) {
			continue;
		}
		const parsed = parseSpecUrl(trimBareUrl(match[0]));
		if (parsed !== null) {
			citations.push(toCitation(parsed, file, lineOf(starts, match.index), null, []));
		}
	}
	return { citations: citations.toSorted((a, b) => a.line - b.line), orphanQuotes: [], inlineQuotes };
}

/** Collects the URLs of a data file (`schema.json`): no quotes, only places to check. */
export function collectFromText(text: string, file: string): CollectResult {
	const starts = lineStartsOf(text);
	const citations: Citation[] = [];
	for (const match of text.matchAll(BARE_URL)) {
		if (completedByTemplate(text, match)) {
			continue;
		}
		const parsed = parseSpecUrl(trimBareUrl(match[0]));
		if (parsed !== null) {
			citations.push(toCitation(parsed, file, lineOf(starts, match.index), null, []));
		}
	}
	return { citations, orphanQuotes: [], inlineQuotes: [] };
}
