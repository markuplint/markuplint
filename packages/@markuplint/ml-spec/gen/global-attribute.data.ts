export const globalAttrs: Record<
	`#${string}Attrs`,
	{
		description: string;
		attrs: string[];
	}
> = {
	'#HTMLGlobalAttrs': {
		description: '[Global attributes]( https://html.spec.whatwg.org/multipage/dom.html#global-attributes )',
		attrs: [
			'accesskey',
			'autocapitalize',
			'autocorrect',
			'autofocus',
			'contenteditable',
			'contextmenu',
			'customelementregistry',
			'dir',
			'draggable',
			'dropzone',
			'enterkeyhint',
			'hidden',
			'inert',
			'inputmode',
			'is',
			'itemid',
			'itemprop',
			'itemref',
			'itemscope',
			'itemtype',
			'lang',
			'nonce',
			'popover',
			'spellcheck',
			'style',
			'tabindex',
			'title',
			'translate',
			'writingsuggestions',
			'focusgroup',
			'focusgroupstart',
			'headingoffset',
			'headingreset',
			'class',
			'id',
			'slot',
			// "data-*" // No apply
			'xmlns',
			'xml:lang',
			'xml:space',
			'part',
			'exportparts',
			'virtualkeyboardpolicy',

			/**
			 * Experimental
			 */
			'elementtiming', // @see https://w3c.github.io/element-timing/#sec-elements-exposed https://developer.mozilla.org/en-US/docs/Web/HTML/Attributes/elementtiming
			'containertiming', // Container Timing @see https://w3c.github.io/container-timing/#dom-htmlelement-containertiming
			'containertimingignore', // @see https://w3c.github.io/container-timing/#dom-htmlelement-containertimingignore
			'drawable', // HTML-in-Canvas, a proposal (#5173) @see https://github.com/WICG/html-in-canvas#2-the-drawable-attribute
			'msg', // DOM Localization, a proposal (#5161) @see https://github.com/whatwg/proposal-dom-localization#outline-of-a-proposed-solution
			'msg-*', // the arguments of a message of DOM Localization @see https://github.com/whatwg/proposal-dom-localization#examples-and-sample-code
			'overscrollarea', // Declarative Overscroll Actions, a proposal (#5162) @see https://open-ui.org/components/overscroll-actions.explainer/
			'overscrollcontainer', // Declarative Overscroll Actions, a proposal (#5162) @see https://open-ui.org/components/overscroll-actions.explainer/
		],
	},
	'#GlobalEventAttrs': {
		description:
			'[GlobalEventHandlers]( https://html.spec.whatwg.org/multipage/webappapis.html#globaleventhandlers ), [UIEvent]( https://w3c.github.io/uievents/#event-types-list ), [CSS Animation Events]( https://drafts.csswg.org/css-animations/#event-handlers-on-elements-document-objects-and-window-objects ), [CSS Transition Events]( https://drafts.csswg.org/css-transitions/#event-handlers-on-elements-document-objects-and-window-objects ), and [Fenced Frame]( https://wicg.github.io/fenced-frame/#onfencedtreeclick-header )',
		attrs: [
			'onabort',
			'onauxclick',
			'onbeforeinput', // UI Events
			'onbeforematch',
			'onbeforetoggle',
			'onblur',
			'oncancel',
			'oncanplay',
			'oncanplaythrough',
			'onchange',
			'onclick',
			'onclose',
			'oncommand',
			'oncompositionend', // UI Events
			'oncompositionstart', // UI Events
			'oncompositionupdate', // UI Events
			'oncontextlost',
			'oncontextmenu',
			'oncontextrestored',
			'oncopy',
			'oncuechange',
			'oncut',
			'ondblclick',
			'ondrag',
			'ondragend',
			'ondragenter',
			'ondragleave',
			'ondragover',
			'ondragstart',
			'ondrop',
			'ondurationchange',
			'onemptied',
			'onended',
			'onerror',
			'onfencedtreeclick', // Fenced Frame
			'onfocus',
			'onfocusin', // UI Events
			'onfocusout', // UI Events
			'onformdata',
			'oninput',
			'oninvalid',
			'onkeydown',
			'onkeypress',
			'onkeyup',
			'onload',
			'onloadeddata',
			'onloadedmetadata',
			'onloadstart',
			'onmousedown',
			'onmouseenter',
			'onmouseleave',
			'onmousemove',
			'onmouseout',
			'onmouseover',
			'onmouseup',
			'onpaste',
			'onpause',
			'onplay',
			'onplaying',
			'onprogress',
			'onratechange',
			'onreset',
			'onresize',
			'onscroll',
			'onscrollend',
			'onsecuritypolicyviolation',
			'onseeked',
			'onseeking',
			'onselect',
			'onshow',
			'onslotchange',
			'onstalled',
			'onsubmit',
			'onsuspend',
			'ontimeupdate',
			'ontoggle',
			'onunload', // UI Events
			'onvolumechange',
			'onwaiting',
			'onwebkitanimationend',
			'onwebkitanimationiteration',
			'onwebkitanimationstart',
			'onwebkittransitionend',
			'onwheel',
			'ontouchstart', // Touch Events
			'ontouchend', // Touch Events
			'ontouchmove', // Touch Events
			'ontouchcancel', // Touch Events
			'onanimationstart', // CSS Animation Events
			'onanimationiteration', // CSS Animation Events
			'onanimationend', // CSS Animation Events
			'onanimationcancel', // CSS Animation Events
			'ontransitionrun', // CSS Transition Events
			'ontransitionstart', // CSS Transition Events
			'ontransitionend', // CSS Transition Events
			'ontransitioncancel', // CSS Transition Events
		],
	},
	'#HTMLLinkAndFetchingAttrs': {
		description: 'Link and fetching',
		attrs: [
			'crossorigin',
			'download',
			'href',
			'hreflang',
			'integrity',
			'loading',
			'media',
			'ping',
			'referrerpolicy',
			'rel',
			'target',
			'type',
			'fetchpriority',
		],
	},
	'#HTMLEmbededAndMediaContentAttrs': {
		description: 'Embeded and media contents',
		attrs: ['autoplay', 'controls', 'height', 'loop', 'muted', 'preload', 'sizes', 'src', 'srcset', 'width'],
	},
	'#HTMLFormControlElementAttrs': {
		description: 'Form controls',
		attrs: [
			'autocomplete',
			'dirname',
			'disabled',
			'form',
			'formaction',
			'formenctype',
			'formmethod',
			'formnovalidate',
			'formtarget',
			'maxlength',
			'minlength',
			'name',
			'readonly',
			'required',
		],
	},
	'#HTMLTableCellElementAttrs': {
		description: 'Table cell',
		attrs: ['colspan', 'headers', 'rowspan'],
	},
	'#ARIAAttrs': {
		description:
			'[The ARIA role and aria-* attributes]( https://html.spec.whatwg.org/multipage/dom.html#global-attributes:attr-aria-role )',
		attrs: [
			'role',
			// "aria-*" // No apply
		],
	},
	'#SVGAnimationAdditionAttrs': {
		description:
			'[Attributes that control whether animations are additive]( https://w3c.github.io/svgwg/specs/animations/#AdditionAttributes )',
		attrs: ['additive', 'accumulate'],
	},
	'#SVGAnimationAttributeTargetAttrs': {
		description:
			'[The target attribute]( https://www.w3.org/TR/2001/REC-smil-animation-20010904/#SpecifyingTargetAttribute )',
		attrs: [
			'attributeName',
			'attributeType', // No supported on SVG
		],
	},
	'#SVGAnimationEventAttrs': {
		description:
			'[animation event attribute]( https://w3c.github.io/svgwg/specs/animations/#TermAnimationEventAttribute )',
		attrs: ['onbegin', 'onend', 'onrepeat'],
	},
	'#SVGAnimationTargetElementAttrs': {
		description:
			'[Attributes to identify the target element for an animation]( https://w3c.github.io/svgwg/specs/animations/#TargetElement )',
		attrs: [
			'href',
			'xlink:href', // Deprecated
		],
	},
	'#SVGAnimationTimingAttrs': {
		description:
			'[Attributes to control the timing of the animation]( https://w3c.github.io/svgwg/specs/animations/#TimingAttributes )',
		attrs: ['begin', 'dur', 'end', 'min', 'max', 'restart', 'repeatCount', 'repeatDur', 'fill'],
	},
	'#SVGAnimationValueAttrs': {
		description:
			'- [Attributes that define animation values over time]( https://w3c.github.io/svgwg/specs/animations/#ValueAttributes )\nAND\n- [SMIL 3.0 Time Manipulations]( https://www.w3.org/TR/REC-smil/smil-timemanip.html )',
		attrs: [
			// SVG2
			'calcMode',
			'values',
			'keyTimes',
			'keySplines',
			'from',
			'to',
			'by',
			// SMIL
			'accelerate',
			'decelerate',
			'autoReverse',
			'speed',
		],
	},
	'#SVGConditionalProcessingAttrs': {
		description:
			'[conditional processing attribute]( https://w3c.github.io/svgwg/svg2-draft/struct.html#TermConditionalProcessingAttribute )',
		attrs: [
			'requiredExtensions',
			'systemLanguage',
			'requiredFeatures', // Deprecated
		],
	},
	'#SVGCoreAttrs': {
		description: '[core attributes]( https://w3c.github.io/svgwg/svg2-draft/struct.html#TermCoreAttribute )',
		attrs: [
			'id',
			'tabindex',
			'autofocus',
			'lang',
			'xml:space',
			'class',
			'style',
			'xmlns',
			// "data-*" // No apply
			'xml:lang', // Obsoleted
			'xml:base', // Obsoleted
			// CSS Shadow Module: any element in a shadow tree
			'part',
			'exportparts',
			// Attributes of any element that the HTML Standard and the Element Timing API define
			'slot',
			'nonce',
			'elementtiming',
		],
	},
	'#SVGFilterPrimitiveAttrs': {
		description:
			'[Common filter primitive attributes]( https://drafts.csswg.org/filter-effects-1/#CommonAttributes )',
		attrs: ['x', 'y', 'width', 'height', 'result', 'in'],
	},
	'#SVGPresentationAttrs': {
		description:
			'[Presentation attributes]( https://w3c.github.io/svgwg/svg2-draft/styling.html#PresentationAttributes )',
		attrs: [
			// 	‘circle’ and ‘ellipse’
			'cx',
			'cy',
			// ‘foreignObject’, ‘image’, ‘rect’, ‘svg’, ‘symbol’, and ‘use’
			'height',
			'width',
			'x',
			'y',
			// 	‘circle’
			'r',
			// ‘ellipse’ and ‘rect’
			'rx',
			'ry',
			// ‘path’
			'd',
			// Any element in the SVG namespace except for animation elements, which have a different ‘fill’ attribute.
			'fill',
			// Any element in the SVG namespace with the exception of the ‘pattern’, ‘linearGradient’ and ‘radialGradient’ elements.
			'transform',
			// ‘pattern’. ‘patternTransform’ gets mapped to the transform CSS property [css-transforms-1].
			'patternTransform',
			// ‘linearGradient’ and ‘radialGradient’ elements. ‘gradientTransform’ gets mapped to the transform CSS property [css-transforms-1].
			'gradientTransform',
			// Any element in the SVG namespace.
			'alignment-baseline',
			'baseline-shift',
			'clip-path',
			'clip-rule',
			'color',
			'color-interpolation',
			'color-interpolation-filters',
			'cursor',
			'direction',
			'display',
			'dominant-baseline',
			'fill-opacity',
			'fill-rule',
			'filter',
			'flood-color',
			'flood-opacity',
			'font', // Shorthand
			'font-family',
			'font-size',
			'font-size-adjust',
			'font-stretch',
			'font-style',
			'font-variant',
			'font-weight',
			'glyph-orientation-horizontal',
			'glyph-orientation-vertical',
			'image-rendering',
			'isolation',
			'letter-spacing',
			'lighting-color',
			'marker', // Shorthand
			'marker-end',
			'marker-mid',
			'marker-start',
			'mask',
			'mask-type',
			'opacity',
			'overflow',
			'paint-order',
			'pointer-events',
			'shape-rendering',
			'stop-color',
			'stop-opacity',
			'stroke',
			'stroke-dasharray',
			'stroke-dashoffset',
			'stroke-linecap',
			'stroke-linejoin',
			'stroke-miterlimit',
			'stroke-opacity',
			'stroke-width',
			'text-anchor',
			'text-decoration',
			'text-overflow',
			'text-rendering',
			'transform-origin',
			'unicode-bidi',
			'vector-effect',
			'visibility',
			'white-space',
			'word-spacing',
			'writing-mode',
			'clip', // Deprecated
			'color-profile', // Deprecated
			'color-rendering', // Deprecated
			'enable-background', // Deprecated
			'kerning', // Deprecated
		],
	},
	'#SVGTransferFunctionAttrs': {
		description:
			'[transfer function element attributes,]( https://drafts.csswg.org/filter-effects-1/#transfer-function-element-attributes )',
		attrs: ['type', 'tableValues', 'slope', 'intercept', 'amplitude', 'exponent', 'offset'],
	},
	'#MathMLGlobalAttrs': {
		description:
			'[attributes common to HTML and MathML elements]( https://www.w3.org/TR/mathml-core/#attributes-common-to-html-and-mathml-elements )',
		attrs: [
			'autofocus',
			'class',
			'data-*',
			'dir',
			'displaystyle',
			'id',
			'mathbackground',
			'mathcolor',
			'mathsize',
			'nonce',
			'scriptlevel',
			'style',
			'tabindex',
			// CSS Shadow Module: any element in a shadow tree
			'part',
			'exportparts',
			// Attributes of any element that the HTML Standard and the Element Timing API define
			'slot',
			'elementtiming',
		],
	},
	'#XLinkAttrs': {
		description:
			'[Deprecated XLink URL reference attributes]( https://w3c.github.io/svgwg/svg2-draft/linking.html#XLinkRefAttrs )',
		attrs: [
			// Deprecated
			'xlink:href',
			'xlink:title',
			// Obsoleted
			'xlink:actuate',
			'xlink:arcrole',
			'xlink:role',
			'xlink:show',
			'xlink:type',
		],
	},
};
