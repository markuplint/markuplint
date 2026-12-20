import type { FormattedPrimitiveTypeCreator } from '../types.js';

import type { LanguageSchema } from 'bcp-47';

import { parse } from 'bcp-47';
import extlangIndex from 'language-subtag-registry/data/json/extlang.json' with { type: 'json' };
import languageIndex from 'language-subtag-registry/data/json/language.json' with { type: 'json' };
import regionIndex from 'language-subtag-registry/data/json/region.json' with { type: 'json' };
import scriptIndex from 'language-subtag-registry/data/json/script.json' with { type: 'json' };
import variantIndex from 'language-subtag-registry/data/json/variant.json' with { type: 'json' };

/**
 * Membership test against one subtag type of the IANA Language Subtag
 * Registry (vendored as the `language-subtag-registry` npm package, which
 * tracks the official registry; updating the dependency refreshes the data).
 *
 * The index files key every registered subtag in lowercase. Private-use
 * allocations are recorded as ranged keys (`qaa..qtz` for languages,
 * `qaaa..qabx` for scripts, `qm..qz` / `xa..xz` for regions) and are
 * expanded here by lexicographic comparison. RFC 5646 §2.2.1 reserves the
 * language subtags `qaa` through `qtz` for private use.
 *
 * @see https://www.rfc-editor.org/rfc/rfc5646.html#section-2.2.1
 */
function createSubtagLookup(index: Readonly<Record<string, number>>): (subtag: string) => boolean {
	const ranges = Object.keys(index)
		.filter(key => key.includes('..'))
		.map(key => key.split('..') as [string, string]);
	return subtag => {
		const lowered = subtag.toLowerCase();
		if (Object.hasOwn(index, lowered)) {
			return true;
		}
		return ranges.some(([start, end]) => lowered.length === start.length && start <= lowered && lowered <= end);
	};
}

const isRegisteredLanguage = createSubtagLookup(languageIndex);
const isRegisteredExtlang = createSubtagLookup(extlangIndex);
const isRegisteredScript = createSubtagLookup(scriptIndex);
const isRegisteredRegion = createSubtagLookup(regionIndex);
const isRegisteredVariant = createSubtagLookup(variantIndex);

/**
 * Checks **validity**, not just well-formedness, per RFC 5646 §2.2.9:
 *
 * > Either the tag is in the list of grandfathered tags or all of its primary language, extended language, script, region, and variant subtags appear in the IANA Language Subtag Registry as of the particular registry date.
 *
 * > There are no duplicate variant subtags.
 *
 * > There are no duplicate singleton (extension) subtags.
 *
 * Extension subtags themselves
 * are not registry-checked — §2.2.9 defines that as validity *for a given
 * extension* (governed by the extension's own RFC), a stricter class than
 * plain validity.
 *
 * Deprecated subtags (e.g. `mo`) remain registered, so they stay valid —
 * §2.2.9 draws no distinction; deprecation is advisory only.
 *
 * The `bcp-47` parser (with its default normalization) resolves the 26
 * grandfathered tags: those with a modern replacement (e.g. `i-klingon` →
 * `tlh`) come back as ordinary subtags that pass the registry test, and
 * those without one (e.g. `i-default`) come back as the `irregular` /
 * `regular` kind and are accepted via the grandfathered branch of §2.2.9.
 * The parser returns nothing for a tag that is not well-formed.
 *
 * The duplicate checks are ours: the parser reports a duplicate variant or
 * singleton only as a non-fatal message and still returns the tag with the
 * duplicate in it. The checks lowercase the subtags themselves rather than
 * rely on the casing that the parser returns.
 *
 * Accepts privateuse-only tags (e.g. `x-default`, common in `hreflang`)
 * in addition to ordinary language tags, because BCP 47's `Language-Tag`
 * production is `langtag / privateuse / grandfathered` — the parser returns
 * such a tag as the `privateuse` kind, which is valid as it stands.
 *
 * @see https://www.rfc-editor.org/rfc/rfc5646.html#section-2.2.9
 * @see https://www.rfc-editor.org/rfc/rfc5646.html#page-20
 */
export const isBCP47: FormattedPrimitiveTypeCreator = () => {
	return value => {
		const tag = parse(value);
		if (tag == null) {
			return false;
		}
		switch (tag.type) {
			case 'irregular':
			case 'regular':
			case 'privateuse': {
				return true;
			}
			case 'language': {
				return isValidLangtag(tag);
			}
			default: {
				// A new kind of tag in a later release fails the compile here.
				tag satisfies never;
				return false;
			}
		}
	};
};

/**
 * The `langtag` branch of {@link isBCP47}: the registry and duplicate
 * checks of RFC 5646 §2.2.9, described there.
 */
function isValidLangtag({
	language,
	extendedLanguageSubtags,
	script,
	region,
	variants,
	extensions,
}: LanguageSchema): boolean {
	if (!isRegisteredLanguage(language)) {
		return false;
	}
	if (!extendedLanguageSubtags.every(subtag => isRegisteredExtlang(subtag))) {
		return false;
	}
	if (script != null && !isRegisteredScript(script)) {
		return false;
	}
	if (region != null && !isRegisteredRegion(region)) {
		return false;
	}
	if (!variants.every(subtag => isRegisteredVariant(subtag))) {
		return false;
	}
	const loweredVariants = variants.map(subtag => subtag.toLowerCase());
	if (new Set(loweredVariants).size !== loweredVariants.length) {
		return false;
	}
	const singletons = extensions.map(extension => extension.singleton.toLowerCase());
	return new Set(singletons).size === singletons.length;
}
