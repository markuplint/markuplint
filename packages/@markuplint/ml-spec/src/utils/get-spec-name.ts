import { getNS } from './get-ns.js';

/**
 * The name that the spec data has for an element (`div`, `svg:circle`, `mml:mi`): the local name, qualified by the
 * namespace. The namespace is that of the element alone. A `:` in the name tells nothing of it: the HTML parser has no
 * prefixes, so `<svg:rect>` outside an `<svg>` is an element of HTML that is named `svg:rect`, which no specification has.
 *
 * It is not {@link resolveNamespace}, which splits a name that is written with a prefix on purpose.
 *
 * @see https://html.spec.whatwg.org/multipage/parsing.html#create-an-element-for-the-token
 *
 * @param localName - The local name of the element
 * @param namespaceURI - The namespace URI of the element, or `null` for HTML
 * @returns The name in the spec data, or `null` if the data cannot have the element
 */
export function getSpecName(localName: string, namespaceURI: string | null): string | null {
	const namespace = getNS(namespaceURI);
	if (namespace !== 'html') {
		return `${namespace}:${localName}`;
	}
	return /^(?:svg|mml):/.test(localName) ? null : localName;
}
