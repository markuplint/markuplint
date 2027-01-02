/**
 * The local names of the attributes that the attribute selectors of a selector read, in the order they are written:
 * `input[type='checkbox' i]` reads `type`, `a:not([href])` reads `href`, and `[xlink|href]` and `[*|href]` read
 * `href` (the namespace prefix is not a part of the name). `:ml-blank-attr(alt)` reads the attribute that it names
 * too. A rule or an algorithm that asks whether the markup tells an attribute that a selector reads goes through it.
 *
 * @param selector - A selector
 * @returns The names
 * @see https://drafts.csswg.org/selectors/#attribute-selectors
 */
export function selectorAttrNames(selector: string): string[] {
	const pattern =
		/\[\s*(?:[^\s|\]=]*\|)?([^\s~|^$*=\]]+)|:ml-blank-attr\(\s*(?:\/\*.*?\*\/\s*)*(?:[^\s|()]*\|)?([^\s|()/]+)/gi;
	return [...selector.matchAll(pattern)].flatMap(([, inBrackets, inPseudoClass]) => {
		const name = inBrackets ?? inPseudoClass;
		return name ? [name] : [];
	});
}
