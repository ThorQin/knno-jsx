/* eslint-disable @typescript-eslint/no-explicit-any */
import { Properties as CSSProperties } from 'csstype';
export type CSSStyle = CSSProperties | CSSStyleDeclaration;
type EventMap = ElementEventMap & GlobalEventHandlersEventMap;
type EventKey = keyof EventMap;
type EventHandler<T extends EventKey, O extends Element> = (this: O, event: EventMap[T]) => void;

export const MATH_NS = 'http://www.w3.org/1998/Math/MathML';
export const HTML_NS = 'http://www.w3.org/1999/xhtml';
export const SVG_NS = 'http://www.w3.org/2000/svg';

export type BaseElement = Element & ElementCSSInlineStyle;
export type Props<T> = Record<string, any> & {
	ref?: (elem: T) => void;
};

export type ElementProps<T> = Props<T> & {
	[key in keyof EventMap as `on${key}`]?: ((this: T, event: EventMap[key]) => void) | string | null;
} & {
	style?: string | CSSStyle;
	class?: string | string[];
	name?: string;
};

type ChildType = string | number | boolean | Date | Node;
export type Child = ChildType | Iterable<ChildType>;

type WindowContext = {
	document: Document;
	HTMLElement: typeof HTMLElement;
	customElements: CustomElementRegistry;
};

let context: WindowContext | undefined = typeof window !== 'undefined' ? window : undefined;

let ns = HTML_NS;

function noWindowFound(): never {
	throw new Error('no window found');
}

export function useContext<R>(ctx: WindowContext, proc: () => R) {
	const previousContext = context;
	context = ctx;
	try {
		return proc();
	} finally {
		context = previousContext;
	}
}

function useNamespace<R>(namespace: string) {
	return function (proc: () => R) {
		const previousNs = ns;
		ns = namespace;
		try {
			return proc();
		} finally {
			ns = previousNs;
		}
	};
}

export const NS = {
	HTML: HTML_NS,
	SVG: SVG_NS,
	MATH: MATH_NS,
	html: useNamespace(HTML_NS),
	svg: useNamespace(SVG_NS),
	math: useNamespace(MATH_NS),
};

let objProps: WeakMap<object, Map<string, boolean>> | undefined;

export function render(renderFunc: () => BaseElement | DocumentFragment, selector?: string) {
	if (!context) {
		throw new Error('no window found');
	}
	try {
		objProps = new WeakMap();
		const result = renderFunc();
		if (selector) {
			context.document.querySelector(selector)?.replaceWith(result);
		} else {
			context.document.body.replaceChildren(result);
		}
	} finally {
		objProps = undefined;
	}
}

function expect(what: string, found: string): never {
	throw new Error(`invalid css token: expect ${what}, but found: ${found}'`);
}

function camelToKebabCase(str: string): string {
	return str.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
}

function setCSS(element: BaseElement, object: CSSStyle) {
	const style = element.style;
	Object.entries(object).forEach(([key, value]) => {
		const k = key.startsWith('--') ? key : camelToKebabCase(key);
		if (value !== null || value !== undefined) {
			const v = (value + '').trim();
			if (v.endsWith('!important')) {
				style?.setProperty(k, v.slice(0, -10).trim(), 'important');
			} else {
				style?.setProperty(k, v + '');
			}
		} else {
			style?.removeProperty(k);
		}
	});
}

function parseCss(str: string): CSSStyle {
	const properties: Record<string, string> = {};
	const regex =
		/((?<=(?:^|;)\s*)(?:--[^:]+|[a-z]+(?:-[a-z]+)*)(?=\s*:))|(\s*:\s*)|(\s*;\s*)|((?<=:\s*)(?:'[^']*(?<!')'|"[^"]*(?<!")"|[^;:'"]+)+)|([^:]+)/g;
	let m: RegExpExecArray | null = null;
	let key: string | undefined;
	let value: string | undefined;
	let state = 0;
	while ((m = regex.exec(str))) {
		// key - 1
		// : - 2
		// ; - 3
		// value - 4
		const word = m[0];
		const type = m.indexOf(word, 1);
		if (state === 0) {
			if (type === 1) {
				if (word.startsWith('--')) {
					key = word;
				} else {
					key = word.replace(/-([a-z])/g, (s, c) => c.toUpperCase());
				}
				state = 1;
			} else if (type === 3) {
				// do nothing
			} else expect('property name', word);
		} else if (state === 1) {
			if (type !== 2) expect('":"', word);
			state = 2;
		} else if (state === 2) {
			if (type === 4) {
				value = word;
				if (key) {
					properties[key] = value;
				}
			} else if (type === 3) {
				// do nothing
			} else {
				expect('css value', word);
			}
			state = 0;
		}
	}
	return properties;
}

function appendAll(parent: ParentNode, children: Child[]) {
	for (let i = 0; i < children.length; i++) {
		const child = children[i];
		if (typeof child === 'string') {
			parent.append(child);
		} else if (child instanceof Array) {
			for (const obj of child as ChildType[]) {
				parent.append(obj as Node | string);
			}
		} else if (child && isIterable(child)) {
			for (const obj of Array.from(child)) {
				parent.append(obj as Node | string);
			}
		} else {
			parent.append(child as Node | string);
		}
	}
}

function getPropertyDescriptor(obj: object, prop: string) {
	let currentObj = obj;
	while (currentObj) {
		const descriptor = Object.getOwnPropertyDescriptor(currentObj, prop);
		if (descriptor) {
			return descriptor;
		}
		currentObj = Object.getPrototypeOf(currentObj);
	}
	return undefined;
}

function isIterable(obj: unknown): obj is Iterable<unknown> {
	if (obj === null || obj === undefined) {
		return false;
	}
	let currentObj = obj;
	while (currentObj) {
		const symbols = Object.getOwnPropertySymbols(currentObj);
		if (symbols.length > 0) {
			return symbols.some((symbol) => symbol === Symbol.iterator);
		}
		currentObj = Object.getPrototypeOf(currentObj);
	}
	return false;
}

function isPropertyReadOnly(obj: object, prop: string): boolean {
	let propMap = objProps?.get(obj);
	let readonly = propMap?.get(prop);
	if (readonly === undefined) {
		const descriptor = getPropertyDescriptor(obj, prop);
		readonly = descriptor ? descriptor.writable === false || (!!descriptor.get && !descriptor.set) : false;
		if (objProps && !propMap) {
			propMap = new Map();
			objProps.set(obj, propMap);
		}
		if (propMap) {
			propMap.set(prop, readonly);
		}
		return readonly;
	} else {
		return readonly;
	}
}

function setAttr(element: BaseElement, key: string, value: unknown) {
	if (value === null || value === undefined) {
		element.removeAttribute(key);
	} else if (typeof value === 'boolean') {
		if (value) {
			element.setAttribute(key, key);
		} else {
			element.removeAttribute(key);
		}
	} else {
		element.setAttribute(key, value + '');
	}
}

function jsxGen<T extends BaseElement>(elem: T, props: ElementProps<T>, children: Child[]) {
	Object.keys(props).forEach((k) => {
		const v = props[k];
		if (k.startsWith('on')) {
			if (typeof v === 'function') {
				elem.addEventListener(k.substring(2), v as EventHandler<keyof EventMap, T>);
			} else if (typeof v === 'string') {
				elem.setAttribute(k, v);
			}
		} else if (k.startsWith('once')) {
			if (typeof v === 'function') {
				elem.addEventListener(k.substring(4), v as EventHandler<keyof EventMap, T>, { once: true });
			}
		} else if (k === 'style') {
			if (v && typeof v === 'string') {
				setCSS(elem, parseCss(v));
			} else if (v && v instanceof Object) {
				setCSS(elem, v);
			}
		} else if (k === 'class') {
			if (typeof v === 'string') {
				elem.classList.add(...v.split(' '));
			} else if (v instanceof Array) {
				elem.classList.add(...v);
			}
		} else if (k === 'ref') {
			//
		} else if (k in elem) {
			if (isPropertyReadOnly(elem, k)) {
				setAttr(elem, k, v);
			} else {
				(elem as unknown as Record<string, unknown>)[k] = v;
			}
		} else {
			setAttr(elem, k, v);
		}
	});
	if (children.length > 0) {
		appendAll(elem, children);
	}
}

type JSXFunction<T extends BaseElement> = (props: Record<string, any>, children: Child[]) => T;

interface JSXClass<T> {
	new (props: Props<T>, children: Child[]): this;
	get el(): BaseElement;
}

function isComponentClass<T>(func: object): func is new (props: Props<T>, children: Child[]) => JSXClass<T> {
	return Object.prototype.isPrototypeOf.call(Component, func);
}

function isHTMLElementClass<T extends HTMLElement>(func: object): func is new () => T {
	return Object.prototype.isPrototypeOf.call(context?.HTMLElement, func);
}

export function h<T extends HTMLElement>(
	tag: JSXFunction<BaseElement> | JSXClass<any> | (new () => T) | string,
	props: Props<any> | null,
	...children: Child[]
): BaseElement {
	props = props || {};
	let elm: BaseElement;
	if (typeof tag === 'function') {
		if (isComponentClass(tag)) {
			const obj = new tag(props, children.flat(1));
			elm = obj.el;
			props.ref?.(obj);
		} else if (isHTMLElementClass<T>(tag)) {
			elm = new tag();
			jsxGen(elm, props, children.flat(1));
			props.ref?.(elm);
		} else {
			elm = tag(props, children.flat(1));
		}
	} else {
		if (!context) {
			noWindowFound();
		}
		const doc = context.document;
		if (tag.startsWith('math:')) {
			elm = doc.createElementNS(MATH_NS, tag.substring(5));
		} else if (tag.startsWith('svg:')) {
			elm = doc.createElementNS(SVG_NS, tag.substring(4));
		} else if (tag.startsWith('html:')) {
			elm = doc.createElementNS(HTML_NS, tag.substring(5));
		} else if (ns === HTML_NS) {
			elm = doc.createElement(tag) as BaseElement;
		} else {
			elm = doc.createElementNS(ns, tag) as BaseElement;
		}
		jsxGen(elm, props, children.flat(1));
		props.ref?.(elm);
	}
	return elm;
}

export function fragment(_: ElementProps<never>, children: Child[]): DocumentFragment {
	if (!context) {
		noWindowFound();
	}
	const fragment = context.document.createDocumentFragment();
	appendAll(fragment, children);
	return fragment;
}

export function unsafe(html: string): DocumentFragment {
	if (!context) {
		noWindowFound();
	}
	const template = context.document.createElement('template');
	template.innerHTML = html;
	return template.content;
}

const EL = Symbol();
/**
 * Base class of custom component
 */
export abstract class Component<T extends Props<Component<T>>> {
	private [EL]?: BaseElement;
	get el(): BaseElement {
		if (!this[EL]) {
			this[EL] = this.render();
		}
		return this[EL];
	}
	/**
	 * Update element, rerender and replace element.
	 */
	protected update() {
		const el = this.render();
		if (this[EL] && this[EL].parentElement) {
			this[EL].parentElement.replaceChild(el, this[EL]);
		}
		this[EL] = el;
	}
	constructor(
		protected readonly props: T,
		protected readonly children: Child[]
	) {}
	/**
	 * Render and return root element of the component.
	 */
	abstract render(): BaseElement;
}

type ElementConstructor<T extends HTMLElement> = new () => T;

export const WebComponents = {
	register<T extends HTMLElement>(constructor: ElementConstructor<T>, name: `${string}-${string}`) {
		const tag = name.startsWith('-') ? name.slice(1) : name;
		context?.customElements.define(tag, constructor);
		return function (props: ElementProps<T>, children: Child[]) {
			return h(tag, props, ...children);
		};
	},
};

type ExcludeMethods<T> = {
	// eslint-disable-next-line @typescript-eslint/no-unsafe-function-type
	[K in keyof T as T[K] extends Function ? never : K]: T[K] | string;
};
type JSXElement<T extends BaseElement> = ElementProps<T> &
	Omit<
		{
			[K in keyof ExcludeMethods<T>]?: T[K] | string;
		},
		'children' | 'style'
	>;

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

		type ElementClass = JSXFunction<BaseElement> | Component<any>;
	}
}
