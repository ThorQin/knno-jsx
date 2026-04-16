/* eslint-disable @typescript-eslint/no-explicit-any */

import { getContext, noWindowFound } from '@context';
import { Component } from './component.js';
import type {
	BaseElement,
	ChildType,
	CSSStyle,
	ElementProps,
	EventHandler,
	EventMap,
	JSXClass,
	ObjectProps,
} from './types.js';

let objProps: WeakMap<object, Map<string, boolean>> | undefined;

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

function isPropertyReadOnly(obj: object, prop: string): boolean {
	let propMap = objProps?.get(obj);
	let readonly = propMap?.get(prop);
	if (readonly === undefined) {
		const descriptor = getPropertyDescriptor(obj, prop);
		readonly = descriptor
			? descriptor.writable === false || (!!descriptor.get && !descriptor.set)
			: false;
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

function expect(what: string, found: string): never {
	throw new Error(`invalid css token: expect ${what}, but found: ${found}'`);
}

function camelToKebabCase(str: string): string {
	return str.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
}

function isIterable(obj: any): obj is Iterable<unknown> {
	return obj && typeof obj[Symbol.iterator] === 'function';
}

export function setCSS(element: BaseElement, object: CSSStyle | string) {
	const style = element.style;
	if (typeof object === 'string') {
		object = parseCss(object);
		return;
	}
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

export function parseCss(str: string): CSSStyle {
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
					key = word.replace(/-([a-z])/g, (_s, c) => c.toUpperCase());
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

export function appendAll(parent: ParentNode, children: ChildType | ChildType[] | undefined) {
	const ctx = getContext();
	if (children === undefined || children === null || typeof children === 'boolean') return;
	if (typeof children === 'string' || children instanceof ctx.Node) {
		parent.append(children as string | Node);
	} else if (isIterable(children)) {
		for (const child of children) {
			appendAll(parent, child);
		}
	} else {
		parent.append(children + '');
	}
}

export function setAttr(element: BaseElement, key: string, value: unknown) {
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

export function setAttrs(element: BaseElement, attrs: Record<string, unknown>) {
	Object.entries(attrs).forEach(([k, v]) => {
		setAttr(element, k, v);
	});
}

export function jsxGen<T extends BaseElement>(elem: T, props: ElementProps<T>) {
	Object.keys(props).forEach((k) => {
		const v = props[k];
		if (k.startsWith('on')) {
			let capture = false;
			if (k.endsWith('Capture') && k !== 'onGotPointerCapture' && k !== 'onLostPointerCapture') {
				capture = true;
				k = k.substring(0, k.length - 7);
			}
			if (typeof v === 'function') {
				elem.addEventListener(k.substring(2).toLowerCase(), v as EventHandler<keyof EventMap, T>, {
					capture,
				});
			} else if (typeof v === 'string') {
				elem.setAttribute(k.toLowerCase(), v);
			}
		} else if (k === 'style') {
			if (v && typeof v === 'string') {
				setCSS(elem, parseCss(v));
			} else if (v && v instanceof Object) {
				setCSS(elem, v);
			}
		} else if (k === 'class') {
			if (typeof v === 'string') {
				elem.classList.add(...v.split(/\s+/).filter((s) => !!s));
			} else if (Array.isArray(v)) {
				elem.classList.add(...v.map((s) => s.trim()).filter((s) => !!s));
			}
		} else if (k === 'ref' || k === 'children') {
			//
		} else if (v !== undefined) {
			if (k in elem) {
				if (isPropertyReadOnly(elem, k)) {
					setAttr(elem, k, v);
				} else {
					(elem as unknown as Record<string, unknown>)[k] = v;
				}
			} else {
				setAttr(elem, k, v);
			}
		}
	});
	appendAll(elem, props.children);
}

export function isComponentClass<T>(
	func: object,
): func is new (
	props: ObjectProps<T>,
	children: ChildType,
) => JSXClass<T> {
	return Object.prototype.isPrototypeOf.call(Component, func);
}

export function isHTMLElementClass<T extends HTMLElement>(func: object): func is new () => T {
	return Object.prototype.isPrototypeOf.call(getContext().HTMLElement, func);
}

export function isSVGElementClass<T extends HTMLElement>(func: object): func is new () => T {
	return Object.prototype.isPrototypeOf.call(getContext().SVGElement, func);
}

export function isMathMLElementClass<T extends HTMLElement>(func: object): func is new () => T {
	const ctx = getContext();
	if (typeof ctx.MathMLElement !== 'object' && !ctx.MathMLElement) return false;
	return Object.prototype.isPrototypeOf.call(ctx.MathMLElement, func);
}

export function unsafe(html: string): DocumentFragment {
	const ctx = getContext();
	if (!ctx) {
		noWindowFound();
	}
	const template = ctx.document.createElement('template');
	template.innerHTML = html;
	return template.content;
}

export function cls(cls?: string[] | string, ...extra: (string | undefined)[]): string[] {
	const extraList = extra.filter((v): v is string => !!v).flatMap((v) => v.trim().split(/\s+/));
	const clsList =
		cls === undefined
			? []
			: typeof cls === 'string'
				? cls.split(/\s+/).filter((v): v is string => !!v)
				: cls.filter((v): v is string => !!v).flatMap((v) => v.trim().split(/\s+/));
	return clsList.concat(extraList);
}

export function render(renderFunc: () => Node): void;
export function render(renderFunc: () => Node, selector: string): void;
export function render(renderFunc: () => Node, parentElement: HTMLElement): void;
export function render(renderFunc: () => Node, selectorOrElement?: string | HTMLElement) {
	const ctx = getContext();
	if (!ctx) {
		throw new Error('no window found');
	}
	try {
		objProps = new WeakMap();
		const result = renderFunc();
		if (typeof selectorOrElement === 'string') {
			ctx.document.querySelector(selectorOrElement)?.replaceChildren(result);
		} else if (selectorOrElement !== undefined && selectorOrElement instanceof ctx.HTMLElement) {
			selectorOrElement.replaceChildren(result);
		} else {
			ctx.document.body.replaceChildren(result);
		}
	} finally {
		objProps = undefined;
	}
}

export async function renderAsync(renderFunc: () => Promise<Node>): Promise<void>;
export async function renderAsync(renderFunc: () => Promise<Node>, selector: string): Promise<void>;
export async function renderAsync(
	renderFunc: () => Promise<Node>,
	parentElement: HTMLElement,
): Promise<void>;
export async function renderAsync(
	renderFunc: () => Promise<Node>,
	selectorOrElement?: string | HTMLElement,
) {
	const ctx = getContext();
	if (!ctx) {
		throw new Error('no window found');
	}
	try {
		objProps = new WeakMap();
		const result = await renderFunc();
		if (typeof selectorOrElement === 'string') {
			ctx.document.querySelector(selectorOrElement)?.replaceChildren(result);
		} else if (selectorOrElement !== undefined && selectorOrElement instanceof ctx.HTMLElement) {
			selectorOrElement.replaceChildren(result);
		} else {
			ctx.document.body.replaceChildren(result);
		}
	} finally {
		objProps = undefined;
	}
}
