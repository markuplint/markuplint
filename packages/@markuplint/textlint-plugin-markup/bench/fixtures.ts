import { DICTIONARY, createProject } from '../test/project.ts';

/** The dictionary reports ウエブ, here once in one piece and once with a tag in it. */
const section = (id: number) => `<section>
	<h2>見出し ${id}</h2>
	<p>本文の<span>段落</span>には、ウエブと<b>ウ</b>エブを書く。</p>
	<p>ほかの<a href="/${id}">ページ</a>も見る。</p>
	<ul>
		<li>一つ目の項目</li>
		<li>二つ目の項目</li>
	</ul>
	<div>要素の中の段落。<div>その中の段落。</div>続きの段落。</div>
	<div>{value}の後の文。</div>
	<Text>部品の中の<Inline>段落</Inline>。</Text>
</section>
`;

/** How many diagnostics `prh` gives for a section. */
export const DIAGNOSTICS_OF_SECTION = 2;

/**
 * A component that has what a page has: headings, lists, links, components and expressions.
 *
 * @param sections - How many sections it has
 * @param id - What makes the source differ from that of another id
 * @returns The source, in TSX
 */
export function page(sections: number, id = 0): string {
	const body = Array.from({ length: sections }, (_, i) => section(id + i)).join('');
	return `export const Page = ({ value }) => (<main>\n${body}</main>);\n`;
}

const nested = (tag: string, depth: number, content = '文。') =>
	`<${tag}>${content}`.repeat(depth) + `</${tag}>`.repeat(depth);

/**
 * The sources that grow in one way each, in HTML. The time of a step that visits each node once grows as the size does.
 */
export const SHAPES = {
	/**
	 * It grows in depth. A recursive parser overflows the stack at some depth, so the deep part is repeated until the
	 * time can be measured. What the text in a `div` is depends on all that the `div` is in
	 */
	deeper: (size: number) => nested('div', 50 * size).repeat(20),
	siblings: (size: number) => '<p>一つの文。</p>'.repeat(2000 * size),
	/** One paragraph of many small pieces */
	fragmented: (size: number) => `<p>${'<span>字</span>'.repeat(2000 * size)}</p>`,
	/** One paragraph with a reference to a note after each sentence, which is read aside of it */
	notes: (size: number) => `<p>${'文。<sup>1</sup>'.repeat(1000 * size)}</p>`,
	/** Quotations in quotations. The marks of each are of the language around it, which no `lang` tells */
	quotations: (size: number) => nested('q', 50 * size).repeat(20),
	/** Emphases in emphases, with a link in each. The deeper a word is, the more elements say something of it */
	marks: (size: number) => `<p>${nested('em', 50 * size, '文<a href="/">字</a>。')}</p>`.repeat(20),
	/** Lists in the items of lists */
	lists: (size: number) => nested('ul', 50 * size, '<li>項目').repeat(20),
	/** Comments between which a filter rule ignores the diagnostic of every other paragraph */
	comments: (size: number) =>
		'<!-- textlint-disable --><p>ウエブ。</p><!-- textlint-enable --><p>ウエブ。</p>'.repeat(500 * size),
	/** One paragraph with a diagnostic in every few characters, each about two pieces */
	diagnostics: (size: number) => `<p>${'ウ<span>エブ</span>、'.repeat(500 * size)}</p>`,
} as const satisfies Record<string, (size: number) => string>;

/** The way that a source of {@link SHAPES} grows in. */
export type Shape = keyof typeof SHAPES;

/** How many diagnostics `prh` gives for a source of the size 1, for the shapes that have some. */
export const DIAGNOSTICS_OF_SHAPE: Readonly<Partial<Record<Shape, number>>> = { comments: 500, diagnostics: 500 };

const PRETENDERS = {
	none: undefined,
	/** Written in the configuration */
	data: [
		{ selector: 'Text', as: 'p' },
		{ selector: 'Inline', as: 'span' },
	],
	/** Found by reading the files of the project */
	scan: { scan: [{ files: './component-*.tsx' }] },
} as const;

/** Where the configuration of a project has its pretenders from. */
export type PretendersKind = keyof typeof PRETENDERS;

/**
 * @param pretenders - Which pretenders the configuration has
 * @returns The content of the configuration file of markuplint
 */
export function configOf(pretenders: PretendersKind): string {
	return JSON.stringify({
		parser: { '\\.[jt]sx$': '@markuplint/jsx-parser' },
		pretenders: PRETENDERS[pretenders],
	});
}

/**
 * @param pretenders - Which pretenders the configuration has
 * @param components - How many files of components the project has, for the pretenders that are found by reading them
 * @returns The path of a project with the configuration and the dictionary. The caller removes it
 */
export function createBenchProject(pretenders: PretendersKind, components = 0): Promise<string> {
	const files = Array.from({ length: components }, (_, i) => [
		`component-${i}.tsx`,
		`export const C${i} = ({ children }) => <p>{children}</p>;\n`,
	]);
	return createProject({
		'.markuplintrc.json': configOf(pretenders),
		'prh.yml': DICTIONARY,
		...Object.fromEntries(files),
	});
}
