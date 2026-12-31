import type { DefaultTreeAdapterMap, Parser, Tokenizer } from 'parse5';

/** What of the parser and the tokenizer of parse5 is used here and is `protected` in their types */
type ParserInternals = { readonly currentNotInHTML: boolean };
type TokenizerInternals = Pick<Tokenizer, 'inForeignNode' | 'preprocessor'> & {
	_stateMarkupDeclarationOpen(cp: number): void;
};

/**
 * Makes the tokenizer read a CDATA section in every element that is not in the HTML namespace, as the Standard has it:
 *
 * > If there is an adjusted current node and its parser namespace is not the HTML namespace, then switch to the CDATA section state.
 *
 * parse5 makes a comment of a section in an integration point (`title`, `desc` and `foreignObject` of SVG; `mi`, `mo`,
 * `mn`, `ms`, `mtext` and an `annotation-xml` of HTML in MathML), and reports the parse error `cdata-in-html-content`.
 * Its tokenizer goes by `inForeignNode`, which is also what tells the tree construction to use the rules for foreign
 * content; those are not for the content of an integration point, so the flag is off there. It is on here only while the
 * start of a section is read, in which no token is emitted: the tree construction never sees it.
 *
 * The state is a `protected` method of parse5, which its semver does not cover; that is why `package.json` takes parse5
 * with a tilde range (see `findHtmlEndTagAfterFrameset`). Run `cdata-section.spec.ts` on every update of parse5. One of
 * its tests is of parse5 alone, and fails with a parse5 that reads the sections itself: this module is removed then.
 *
 * Not supported yet: the tokenizer reads the source from its start to its end, so a section that a branch of a template
 * language closes is closed for the branches after it as well. In `<![CDATA[a<?php if ($x): ?>b]]><?php else: ?><b>c</b>]]>`,
 * the `<b>` is an element. The characters of a text are right in each branch (`MLText#startsInCDATASection`).
 *
 * @param parser - The parser, which has read nothing yet and whose tokenizer is changed
 * @see https://html.spec.whatwg.org/multipage/parsing.html#markup-declaration-open-state
 * @see https://github.com/inikulin/parse5/pull/1913
 */
export function readCDATASectionsInIntegrationPoints(parser: Parser<DefaultTreeAdapterMap>) {
	const { tokenizer } = parser;
	const internals = tokenizer as unknown as TokenizerInternals;
	const readDeclaration = internals._stateMarkupDeclarationOpen.bind(tokenizer);
	internals._stateMarkupDeclarationOpen = cp => {
		if (
			internals.inForeignNode ||
			!(parser as unknown as ParserInternals).currentNotInHTML ||
			!internals.preprocessor.startsWith('[CDATA[', true)
		) {
			readDeclaration(cp);
			return;
		}
		internals.inForeignNode = true;
		readDeclaration(cp);
		internals.inForeignNode = false;
	};
}
