/* eslint-disable @typescript-eslint/no-explicit-any */
import { Properties as CSSProperties } from 'csstype';
import type { Component } from './component';
export type CSSStyle = CSSProperties | CSSStyleDeclaration;
export type EventMap = ElementEventMap & GlobalEventHandlersEventMap;
export type EventKey = keyof EventMap;
export type EventHandler<T extends EventKey, O extends Element> = (this: O, event: EventMap[T]) => void;

export interface BaseElement extends Element, ElementCSSInlineStyle {}

export type ChildType =
	| string
	| number
	| boolean
	| Date
	| Node
	| DocumentFragment
	| ChildType[]
	| Component<any>
	| undefined;

export type BaseProps = Record<string, any> & {
	children?: ChildType;
};

export type ObjectProps<T> = BaseProps & {
	ref?: (elem: T) => void;
};

export type StyledProps<T> = ObjectProps<T> & {
	style?: string | CSSStyle;
	class?: string | string[];
};

export type ElementProps<T> = StyledProps<T> & {
	[key in keyof EventMap as `on${key}`]?: ((this: T, event: EventMap[key]) => void) | string | null;
} & {
	name?: string;
};

export type FragmentFunc = (props: Record<string, any> & { children?: ChildType }) => DocumentFragment;
export type ElementFunc = (props: Record<string, any> & { children?: ChildType }) => BaseElement;
export type JSXFunction = ElementFunc | FragmentFunc;

export interface JSXClass<T> {
	new (props: ObjectProps<T>): this;
	get el(): BaseElement;
}

type ExcludeMethods<T> = {
	// eslint-disable-next-line @typescript-eslint/no-unsafe-function-type
	[K in keyof T as T[K] extends Function ? never : K]: T[K] | string;
};

type EventKeys = {
	[key in keyof EventMap as `on${key}`]: unknown;
};

export type JSXElement<T extends BaseElement> = ElementProps<T> &
	Omit<
		{
			[K in keyof ExcludeMethods<T>]?: T[K] | string;
		},
		'children' | 'style' | keyof EventKeys
	>;

// type CommonProperties<T, U> = Pick<T & U, keyof T & keyof U>;

declare global {
	// eslint-disable-next-line @typescript-eslint/no-namespace
	namespace JSX {
		interface HTMLIntrinsicElements {
			a: JSXElement<HTMLAnchorElement>;
			abbr: JSXElement<HTMLElement>;
			address: JSXElement<HTMLElement>;
			area: JSXElement<HTMLAreaElement>;
			article: JSXElement<HTMLElement>;
			aside: JSXElement<HTMLElement>;
			audio: JSXElement<HTMLAudioElement>;
			b: JSXElement<HTMLElement>;
			base: JSXElement<HTMLBaseElement>;
			bdi: JSXElement<HTMLElement>;
			bdo: JSXElement<HTMLElement>;
			blockquote: JSXElement<HTMLQuoteElement>;
			body: JSXElement<HTMLBodyElement>;
			br: JSXElement<HTMLBRElement>;
			button: JSXElement<HTMLButtonElement>;
			canvas: JSXElement<HTMLCanvasElement>;
			caption: JSXElement<HTMLTableCaptionElement>;
			cite: JSXElement<HTMLElement>;
			code: JSXElement<HTMLElement>;
			col: JSXElement<HTMLTableColElement>;
			colgroup: JSXElement<HTMLTableColElement>;
			data: JSXElement<HTMLDataElement>;
			datalist: JSXElement<HTMLDataListElement>;
			dd: JSXElement<HTMLElement>;
			del: JSXElement<HTMLModElement>;
			details: JSXElement<HTMLDetailsElement>;
			dfn: JSXElement<HTMLElement>;
			dialog: JSXElement<HTMLDialogElement>;
			div: JSXElement<HTMLDivElement>;
			dl: JSXElement<HTMLDListElement>;
			dt: JSXElement<HTMLElement>;
			em: JSXElement<HTMLElement>;
			embed: JSXElement<HTMLEmbedElement>;
			fieldset: JSXElement<HTMLFieldSetElement>;
			figcaption: JSXElement<HTMLElement>;
			figure: JSXElement<HTMLElement>;
			footer: JSXElement<HTMLElement>;
			form: JSXElement<HTMLFormElement>;
			h1: JSXElement<HTMLHeadingElement>;
			h2: JSXElement<HTMLHeadingElement>;
			h3: JSXElement<HTMLHeadingElement>;
			h4: JSXElement<HTMLHeadingElement>;
			h5: JSXElement<HTMLHeadingElement>;
			h6: JSXElement<HTMLHeadingElement>;
			head: JSXElement<HTMLHeadElement>;
			header: JSXElement<HTMLElement>;
			hgroup: JSXElement<HTMLElement>;
			hr: JSXElement<HTMLHRElement>;
			html: JSXElement<HTMLHtmlElement>;
			i: JSXElement<HTMLElement>;
			iframe: JSXElement<HTMLIFrameElement>;
			img: JSXElement<HTMLImageElement>;
			input: JSXElement<HTMLInputElement>;
			ins: JSXElement<HTMLModElement>;
			kbd: JSXElement<HTMLElement>;
			label: JSXElement<HTMLLabelElement>;
			legend: JSXElement<HTMLLegendElement>;
			li: JSXElement<HTMLLIElement>;
			link: JSXElement<HTMLLinkElement>;
			main: JSXElement<HTMLElement>;
			map: JSXElement<HTMLMapElement>;
			mark: JSXElement<HTMLElement>;
			menu: JSXElement<HTMLMenuElement>;
			meta: JSXElement<HTMLMetaElement>;
			meter: JSXElement<HTMLMeterElement>;
			nav: JSXElement<HTMLElement>;
			noscript: JSXElement<HTMLElement>;
			object: JSXElement<HTMLObjectElement>;
			ol: JSXElement<HTMLOListElement>;
			optgroup: JSXElement<HTMLOptGroupElement>;
			option: JSXElement<HTMLOptionElement>;
			output: JSXElement<HTMLOutputElement>;
			p: JSXElement<HTMLParagraphElement>;
			picture: JSXElement<HTMLPictureElement>;
			pre: JSXElement<HTMLPreElement>;
			progress: JSXElement<HTMLProgressElement>;
			q: JSXElement<HTMLQuoteElement>;
			rp: JSXElement<HTMLElement>;
			rt: JSXElement<HTMLElement>;
			ruby: JSXElement<HTMLElement>;
			s: JSXElement<HTMLElement>;
			samp: JSXElement<HTMLElement>;
			script: JSXElement<HTMLScriptElement>;
			section: JSXElement<HTMLElement>;
			select: JSXElement<HTMLSelectElement>;
			slot: JSXElement<HTMLSlotElement>;
			small: JSXElement<HTMLElement>;
			source: JSXElement<HTMLSourceElement>;
			span: JSXElement<HTMLSpanElement>;
			strong: JSXElement<HTMLElement>;
			style: JSXElement<HTMLStyleElement>;
			sub: JSXElement<HTMLElement>;
			summary: JSXElement<HTMLElement>;
			sup: JSXElement<HTMLElement>;
			table: JSXElement<HTMLTableElement>;
			tbody: JSXElement<HTMLTableSectionElement>;
			td: JSXElement<HTMLTableCellElement>;
			template: JSXElement<HTMLTemplateElement>;
			textarea: JSXElement<HTMLTextAreaElement>;
			tfoot: JSXElement<HTMLTableSectionElement>;
			th: JSXElement<HTMLTableCellElement>;
			thead: JSXElement<HTMLTableSectionElement>;
			time: JSXElement<HTMLTimeElement>;
			title: JSXElement<HTMLTitleElement>;
			tr: JSXElement<HTMLTableRowElement>;
			track: JSXElement<HTMLTrackElement>;
			u: JSXElement<HTMLElement>;
			ul: JSXElement<HTMLUListElement>;
			var: JSXElement<HTMLElement>;
			video: JSXElement<HTMLVideoElement>;
			wbr: JSXElement<HTMLElement>;
		}
		interface SVGIntrinsicElements {
			'svg:a': JSXElement<SVGAElement>;
			animate: JSXElement<SVGAnimateElement>;
			animateMotion: JSXElement<SVGAnimateMotionElement>;
			animateTransform: JSXElement<SVGAnimateTransformElement>;
			circle: JSXElement<SVGCircleElement>;
			clipPath: JSXElement<SVGClipPathElement>;
			defs: JSXElement<SVGDefsElement>;
			desc: JSXElement<SVGDescElement>;
			ellipse: JSXElement<SVGEllipseElement>;
			feBlend: JSXElement<SVGFEBlendElement>;
			feColorMatrix: JSXElement<SVGFEColorMatrixElement>;
			feComponentTransfer: JSXElement<SVGFEComponentTransferElement>;
			feComposite: JSXElement<SVGFECompositeElement>;
			feConvolveMatrix: JSXElement<SVGFEConvolveMatrixElement>;
			feDiffuseLighting: JSXElement<SVGFEDiffuseLightingElement>;
			feDisplacementMap: JSXElement<SVGFEDisplacementMapElement>;
			feDistantLight: JSXElement<SVGFEDistantLightElement>;
			feDropShadow: JSXElement<SVGFEDropShadowElement>;
			feFlood: JSXElement<SVGFEFloodElement>;
			feFuncA: JSXElement<SVGFEFuncAElement>;
			feFuncB: JSXElement<SVGFEFuncBElement>;
			feFuncG: JSXElement<SVGFEFuncGElement>;
			feFuncR: JSXElement<SVGFEFuncRElement>;
			feGaussianBlur: JSXElement<SVGFEGaussianBlurElement>;
			feImage: JSXElement<SVGFEImageElement>;
			feMerge: JSXElement<SVGFEMergeElement>;
			feMergeNode: JSXElement<SVGFEMergeNodeElement>;
			feMorphology: JSXElement<SVGFEMorphologyElement>;
			feOffset: JSXElement<SVGFEOffsetElement>;
			fePointLight: JSXElement<SVGFEPointLightElement>;
			feSpecularLighting: JSXElement<SVGFESpecularLightingElement>;
			feSpotLight: JSXElement<SVGFESpotLightElement>;
			feTile: JSXElement<SVGFETileElement>;
			feTurbulence: JSXElement<SVGFETurbulenceElement>;
			filter: JSXElement<SVGFilterElement>;
			foreignObject: JSXElement<SVGForeignObjectElement>;
			g: JSXElement<SVGGElement>;
			image: JSXElement<SVGImageElement>;
			line: JSXElement<SVGLineElement>;
			linearGradient: JSXElement<SVGLinearGradientElement>;
			marker: JSXElement<SVGMarkerElement>;
			mask: JSXElement<SVGMaskElement>;
			metadata: JSXElement<SVGMetadataElement>;
			mpath: JSXElement<SVGMPathElement>;
			path: JSXElement<SVGPathElement>;
			pattern: JSXElement<SVGPatternElement>;
			polygon: JSXElement<SVGPolygonElement>;
			polyline: JSXElement<SVGPolylineElement>;
			radialGradient: JSXElement<SVGRadialGradientElement>;
			rect: JSXElement<SVGRectElement>;
			'svg:script': JSXElement<SVGScriptElement>;
			set: JSXElement<SVGSetElement>;
			stop: JSXElement<SVGStopElement>;
			'svg:style': JSXElement<SVGStyleElement>;
			svg: JSXElement<SVGSVGElement>;
			switch: JSXElement<SVGSwitchElement>;
			symbol: JSXElement<SVGSymbolElement>;
			text: JSXElement<SVGTextElement>;
			textPath: JSXElement<SVGTextPathElement>;
			'svg:title': JSXElement<SVGTitleElement>;
			tspan: JSXElement<SVGTSpanElement>;
			use: JSXElement<SVGUseElement>;
			view: JSXElement<SVGViewElement>;
		}
		interface MathMLIntrinsicElements {
			annotation: JSXElement<MathMLElement>;
			'annotation-xml': JSXElement<MathMLElement>;
			maction: JSXElement<MathMLElement>;
			math: JSXElement<MathMLElement>;
			merror: JSXElement<MathMLElement>;
			mfrac: JSXElement<MathMLElement>;
			mi: JSXElement<MathMLElement>;
			mmultiscripts: JSXElement<MathMLElement>;
			mn: JSXElement<MathMLElement>;
			mo: JSXElement<MathMLElement>;
			mover: JSXElement<MathMLElement>;
			mpadded: JSXElement<MathMLElement>;
			mphantom: JSXElement<MathMLElement>;
			mprescripts: JSXElement<MathMLElement>;
			mroot: JSXElement<MathMLElement>;
			mrow: JSXElement<MathMLElement>;
			ms: JSXElement<MathMLElement>;
			mspace: JSXElement<MathMLElement>;
			msqrt: JSXElement<MathMLElement>;
			mstyle: JSXElement<MathMLElement>;
			msub: JSXElement<MathMLElement>;
			msubsup: JSXElement<MathMLElement>;
			msup: JSXElement<MathMLElement>;
			mtable: JSXElement<MathMLElement>;
			mtd: JSXElement<MathMLElement>;
			mtext: JSXElement<MathMLElement>;
			mtr: JSXElement<MathMLElement>;
			munder: JSXElement<MathMLElement>;
			munderover: JSXElement<MathMLElement>;
			semantics: JSXElement<MathMLElement>;
		}

		type AllKnownTags = keyof HTMLIntrinsicElements | keyof SVGIntrinsicElements | keyof MathMLIntrinsicElements;

		type IsKnownTag<T extends string> = T extends AllKnownTags ? true : false;

		type IntrinsicElements = {
			[K in AllKnownTags]: K extends keyof HTMLIntrinsicElements
				? HTMLIntrinsicElements[K]
				: K extends keyof SVGIntrinsicElements
					? SVGIntrinsicElements[K]
					: K extends keyof MathMLIntrinsicElements
						? MathMLIntrinsicElements[K]
						: never;
		} & {
			[K in string as IsKnownTag<K> extends false ? K : never]: JSXElement<HTMLElement>;
		};

		type ElementClass = JSXFunction | Component<any>;
		type Element = Node;
	}
}
