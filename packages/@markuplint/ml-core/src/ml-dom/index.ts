export type { MLAttr as Attr } from './node/attr.js';
export type { MLBlock as Block } from './node/block.js';
export type { MLComment as Comment } from './node/comment.js';
export type { MLDocumentFragment as DocumentFragment } from './node/document-fragment.js';
export type { MLDocumentType as DocumentType } from './node/document-type.js';
export type { MLElement as Element } from './node/element.js';
export type { MLText as Text } from './node/text.js';
export type { MLChildNode as ChildNode } from './node/child-node.js';

export type { MLShadowRoot as ShadowRoot } from './node/shadow-root.js';
export type { DeclarativeShadowRootAttachment } from './helper/tree-scope.js';
export { getDOMValue, getReferenceForwardingHosts } from './helper/tree-scope.js';
export { getLabels, getRenderedChildNodes } from './helper/accname.js';
export { getChildNodesWithUnknownOutput, rendersSomething } from './helper/child-nodes.js';
export { hasUnknownContent, rendersUnknownNode, tellsChildren } from './helper/unknown-content.js';
export {
	getPretenderDeclaredElements,
	isPretenderDeclaredElement,
	withPretenderDeclaredElements,
} from './helper/declared-elements.js';
export {
	expandConditionalBlocks,
	isConditionalBlock,
	mayBeAbsentWith,
	mayBeLeftOut,
	mayBeRepeatedWith,
} from './helper/conditional-block.js';

export { getMarkupPiece } from './helper/markup-piece.js';
export { isUnknownWrapper } from './helper/slot-content.js';
export type { RenderedChoice, RenderedPart } from './helper/rendered-children.js';
export {
	getRenderedChildren,
	getRenderedChildrenOfEveryBranch,
	getRenderedParts,
	wrapGivenChildren,
} from './helper/rendered-children.js';

export { MLDocument as Document } from './node/document.js';
