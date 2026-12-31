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
export type { LabelOfControl } from './helper/labels.js';
export { getDOMValue, getReferenceForwardingHosts } from './helper/tree-scope.js';
export { getRenderedChildNodes } from './helper/accname.js';
export { getNodesInPlace, isRenderedByAnotherPart, rendersSomething } from './helper/child-nodes.js';
export { hasUnknownContent, rendersUnknownNode, tellsChildren } from './helper/unknown-content.js';
export {
	getPretenderDeclaredElements,
	isPretenderDeclaredElement,
	withPretenderDeclaredElements,
} from './helper/declared-elements.js';
export {
	areRenderedTogether,
	expandConditionalBlocks,
	isConditionalBlock,
	mayBeAbsentWith,
	mayBeLeftOut,
	mayBeRenderedTogether,
	mayBeRepeatedWith,
	mayRepeat,
	isConditionInExpression,
} from './helper/conditional-block.js';

export type { FlatBranch, FlatPart } from './helper/flat-branches.js';
export {
	areWrittenInOtherFlatBranches,
	endsInAnotherFlatBranch,
	getFlatBranchesIn,
	groupByFlatStatement,
	rendersOneOf,
} from './helper/flat-branches.js';
export { closeByEndTag } from './helper/open-elements.js';
export { findPossiblePrecedingElements, getPossiblePrecedingElements } from './helper/preceding-elements.js';
export { getMarkupPiece } from './helper/markup-piece.js';
export type { ValueOfExpression } from './helper/values-of-expression.js';
export { readValuesOfExpression } from './helper/values-of-expression.js';
export { isUnknownWrapper } from './helper/slot-content.js';
export type { RenderedChoice, RenderedPart } from './helper/rendered-children.js';
export {
	getRenderedChildren,
	getRenderedChildrenOfEveryBranch,
	getRenderedParts,
	wrapGivenChildren,
} from './helper/rendered-children.js';

export { MLDocument as Document } from './node/document.js';
export { keepsLastDuplicateAttr } from './node/named-node-map.js';
