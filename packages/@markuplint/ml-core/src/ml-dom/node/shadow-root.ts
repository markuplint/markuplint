import type { MLDocument } from './document.js';
import type { MLElement } from './element.js';
import type { MLASTNode } from '@markuplint/ml-ast';
import type { PlainData, RuleConfigValue } from '@markuplint/ml-config';

import { getDOMValue, getShadowHost } from '../helper/tree-scope.js';

import { MLDocumentFragment } from './document-fragment.js';

/**
 * A declarative shadow root: the content of a `template` element with a `shadowrootmode` attribute
 * that the HTML parser attaches to the parent of the `template` element as a shadow root. As the
 * parser sets the template contents of such a `template` element to the shadow root, a
 * shadow root is the `content` of its `template` element, and it is a tree of its own.
 *
 * @template T - The rule configuration value type
 * @template O - The rule options type
 * @see https://html.spec.whatwg.org/multipage/parsing.html#parsing-main-inhead
 */
export class MLShadowRoot<T extends RuleConfigValue, O extends PlainData = undefined> extends MLDocumentFragment<T, O> {
	readonly #template: MLElement<T, O>;

	/**
	 * @param astNode - A copy of the AST node of the `template` element that has a uuid of its own
	 * @param document - The owning document
	 * @param template - The `template` element whose content it is
	 */
	constructor(
		astNode: MLASTNode,
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		document: MLDocument<T, O>,
		// eslint-disable-next-line @typescript-eslint/prefer-readonly-parameter-types
		template: MLElement<T, O>,
	) {
		super(astNode, document);
		this.#template = template;
	}

	/**
	 * The element that the shadow root is attached to.
	 *
	 * @see https://dom.spec.whatwg.org/#dom-shadowroot-host
	 */
	get host(): MLElement<T, O> {
		const host = getShadowHost(this.#template);
		if (!host) {
			throw new TypeError('A shadow root is attached to an element');
		}
		return host;
	}

	/**
	 * A shadow root is attached to its host: what is above it is the host and its ancestors.
	 *
	 * @implements `@markuplint/ml-core` API: `MLDocumentFragment`
	 */
	override get isTemplateContent(): boolean {
		return false;
	}

	/**
	 * The `shadowrootmode` attribute of the `template` element.
	 *
	 * @see https://dom.spec.whatwg.org/#dom-shadowroot-mode
	 */
	get mode(): 'open' | 'closed' {
		return this.#template.declarativeShadowRootMode ?? 'open';
	}

	/**
	 * Whether the `template` element has the `shadowrootdelegatesfocus` attribute.
	 *
	 * @see https://dom.spec.whatwg.org/#dom-shadowroot-delegatesfocus
	 */
	get delegatesFocus(): boolean {
		return this.#template.hasAttr('shadowrootdelegatesfocus');
	}

	/**
	 * Whether the `template` element has the `shadowrootclonable` attribute.
	 *
	 * @see https://dom.spec.whatwg.org/#dom-shadowroot-clonable
	 */
	get clonable(): boolean {
		return this.#template.hasAttr('shadowrootclonable');
	}

	/**
	 * Whether the `template` element has the `shadowrootserializable` attribute.
	 *
	 * @see https://dom.spec.whatwg.org/#dom-shadowroot-serializable
	 */
	get serializable(): boolean {
		return this.#template.hasAttr('shadowrootserializable');
	}

	/**
	 * The value of the `shadowrootreferencetarget` attribute of the `template` element: the ID of the element in the
	 * shadow root that a reference to the host is forwarded to. `null` when the template does not have the attribute, and
	 * when its value is not known until it is rendered (a dynamic value; see {@link MLShadowRoot.mayHaveReferenceTarget}).
	 * The content attribute is a proposal that the HTML Standard does not have yet; the property that the DOM would give
	 * (`ShadowRoot.referenceTarget`, whatwg/dom#1353) is script's and is not in the markup.
	 *
	 * @experimental
	 * @see https://github.com/whatwg/html/pull/10995
	 * @see https://github.com/whatwg/html/issues/10707
	 */
	get referenceTarget(): string | null {
		return getDOMValue(this.#template.getAttrNode('shadowrootreferencetarget'));
	}

	/**
	 * Whether a reference to the host may be forwarded into this shadow root: the `template` element has a
	 * `shadowrootreferencetarget` whose value is not empty (an empty ID finds no element, so the reference target is
	 * null) or is not known until it is rendered.
	 *
	 * @experimental
	 * @see https://github.com/whatwg/html/pull/10995
	 */
	get mayHaveReferenceTarget(): boolean {
		const attr = this.#template.getAttrNode('shadowrootreferencetarget');
		if (!attr) {
			return false;
		}
		const value = getDOMValue(attr);
		return value === null || value !== '';
	}

	/**
	 * `manual` when the `shadowrootslotassignment` attribute of the `template` element says so,
	 * `named` otherwise.
	 *
	 * @see https://dom.spec.whatwg.org/#dom-shadowroot-slotassignment
	 */
	get slotAssignment(): 'named' | 'manual' {
		return this.#template.getAttrValue('shadowrootslotassignment')?.toLowerCase() === 'manual' ? 'manual' : 'named';
	}
}
