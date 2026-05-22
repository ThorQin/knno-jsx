/* eslint-disable @typescript-eslint/no-explicit-any */

import { getContext, noWindowFound } from '@context';
import { Component } from './component.js';
import {
	isBind,
	isBindInternal,
	isSignalGetter,
	mountBind,
	subscribeSignal,
	getCurrentBind,
	_signalSubscribers,
	pushTracking,
	popTracking,
} from './signal.js';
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
	const descriptor = getPropertyDescriptor(obj, prop);
	return descriptor
		? descriptor.writable === false || (!!descriptor.get && !descriptor.set)
		: false;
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
	pushTracking(null);  // 压栈 null，表示轻量级订阅上下文
	_appendAllInternal(parent, children);
	popTracking();
}

function _appendAllInternal(parent: ParentNode, children: ChildType | ChildType[] | undefined) {
	const ctx = getContext();
	if (children === undefined || children === null || typeof children === 'boolean') return;
	if (isSignalGetter(children)) {
		const text = ctx.document.createTextNode(String(children()));
		parent.append(text);
		const current = getCurrentBind();
		if (current) {
			const cleanup = subscribeSignal(children, () => {
				text.data = String(children());
			});
			current.cleanups.add(cleanup);
		} else {
			const weakRef = new WeakRef(text);
			const callback = () => {
				const node = weakRef.deref();
				if (!node) {
					children[_signalSubscribers]?.delete(callback);
					return;
				}
				node.data = String(children());
			};
			subscribeSignal(children, callback);
		}
	} else if (isBindInternal(children)) {
		mountBind(children, parent);
	} else if (children instanceof DocumentFragment) {
		// Check if fragment has stored children from Fragment function
		const storedChildren = (children as any)._knnoChildren;
		if (storedChildren !== undefined) {
			if (isIterable(storedChildren)) {
				for (const c of storedChildren) {
					_appendAllInternal(parent, c as ChildType);
				}
			} else {
				_appendAllInternal(parent, storedChildren as ChildType);
			}
		} else {
			// Fallback: process actual DOM children (for unsafe() etc.)
			for (const c of Array.from((children as DocumentFragment).childNodes)) {
				_appendAllInternal(parent, c as ChildType);
			}
		}
	} else if (typeof children === 'string' || children instanceof ctx.Node) {
		parent.append(children as string | Node);
	} else if (isIterable(children)) {
		for (const child of children) {
			_appendAllInternal(parent, child);
		}
	} else {
		parent.append(children + '');
	}
}

export function setAttr(element: BaseElement, key: string, value: unknown) {
	if (value === null || value === undefined) {
		if (key === 'value' || key === 'checked') {
			(element as any)[key] = '';
		} else {
			element.removeAttribute(key);
		}
	} else if (typeof value === 'boolean') {
		if (value) {
			if (key === 'checked') {
				(element as any).checked = true;
			} else {
				element.setAttribute(key, key);
			}
		} else {
			if (key === 'checked') {
				(element as any).checked = false;
			} else {
				element.removeAttribute(key);
			}
		}
	} else if (key === 'value' || key === 'checked') {
		(element as any)[key] = value;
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
	pushTracking(null);  // 压栈 null，表示轻量级订阅上下文
	_jsxGenInternal(elem, props);
	popTracking();
}

function _jsxGenInternal<T extends BaseElement>(elem: T, props: ElementProps<T>) {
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
			if (isBind(v)) {
				const value = v.getValue();
				if (value) setCSS(elem, value as CSSStyle);
				const cleanup = v.subscribe((newValue) => {
					elem.removeAttribute('style');
					if (newValue) setCSS(elem, newValue as CSSStyle);
				});
				const current = getCurrentBind();
				if (current) {
					current.cleanups.add(cleanup);
				}
			} else if (isSignalGetter(v)) {
				const value = v();
				if (value) setCSS(elem, value as CSSStyle);
				const current = getCurrentBind();
				if (current) {
					const cleanup = subscribeSignal(v, () => {
						elem.removeAttribute('style');
						const newValue = v();
						if (newValue) setCSS(elem, newValue as CSSStyle);
					});
					current.cleanups.add(cleanup);
				} else {
					const weakRef = new WeakRef(elem);
					const callback = () => {
						const node = weakRef.deref();
						if (!node) {
							v[_signalSubscribers]?.delete(callback);
							return;
						}
						node.removeAttribute('style');
						const newValue = v();
						if (newValue) setCSS(node as BaseElement, newValue as CSSStyle);
					};
					subscribeSignal(v, callback);
				}
			} else if (v && typeof v === 'string') {
				setCSS(elem, parseCss(v));
			} else if (v && v instanceof Object) {
				setCSS(elem, v);
			}
		} else if (k === 'class') {
			if (isBind(v)) {
				const value = v.getValue();
				applyClass(elem, value);
				const cleanup = v.subscribe((newValue) => {
					elem.className = '';
					applyClass(elem, newValue);
				});
				const current = getCurrentBind();
				if (current) {
					current.cleanups.add(cleanup);
				}
			} else if (isSignalGetter(v)) {
				applyClass(elem, v());
				const current = getCurrentBind();
				if (current) {
					const cleanup = subscribeSignal(v, () => applyClass(elem, v()));
					current.cleanups.add(cleanup);
				} else {
					const weakRef = new WeakRef(elem);
					const callback = () => {
						const node = weakRef.deref();
						if (!node) {
							v[_signalSubscribers]?.delete(callback);
							return;
						}
						node.className = '';
						applyClass(node as BaseElement, v());
					};
					subscribeSignal(v, callback);
				}
			} else {
				applyClass(elem, v);
			}
		} else if (k === 'ref' || k === 'children') {
			//
		} else if (isBind(v)) {
			const value = v.getValue();
			applyAttr(elem, k, value);
			const cleanup = v.subscribe((newValue) => applyAttr(elem, k, newValue));
			const current = getCurrentBind();
			if (current) {
				current.cleanups.add(cleanup);
			}
		} else if (isSignalGetter(v)) {
			applyAttr(elem, k, v());
			const current = getCurrentBind();
			if (current) {
				const cleanup = subscribeSignal(v, () => applyAttr(elem, k, v()));
				current.cleanups.add(cleanup);
			} else {
				const weakRef = new WeakRef(elem);
				const callback = () => {
					const node = weakRef.deref();
					if (!node) {
						v[_signalSubscribers]?.delete(callback);
						return;
					}
					applyAttr(node as BaseElement, k, v());
				};
				subscribeSignal(v, callback);
			}
		} else if (v !== undefined) {
			applyAttr(elem, k, v);
		}
	});
	appendAll(elem, props.children);
}

function applyAttr<T extends BaseElement>(elem: T, k: string, v: unknown) {
	if (v === undefined) return;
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

function applyClass<T extends BaseElement>(elem: T, v: unknown) {
	if (typeof v === 'string') {
		elem.classList.add(...v.split(/\s+/).filter((s) => !!s));
	} else if (Array.isArray(v)) {
		elem.classList.add(...v.map((s) => s.trim()).filter((s) => !!s));
	}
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
	let target: ParentNode;
	if (typeof selectorOrElement === 'string') {
		const el = ctx.document.querySelector(selectorOrElement);
		if (!el) return;
		target = el;
	} else if (selectorOrElement !== undefined && selectorOrElement instanceof ctx.HTMLElement) {
		target = selectorOrElement;
	} else {
		target = ctx.document.body;
	}
	(target as Element).replaceChildren();
	appendAll(target, renderFunc());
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
	let target: ParentNode;
	if (typeof selectorOrElement === 'string') {
		const el = ctx.document.querySelector(selectorOrElement);
		if (!el) return;
		target = el;
	} else if (selectorOrElement !== undefined && selectorOrElement instanceof ctx.HTMLElement) {
		target = selectorOrElement;
	} else {
		target = ctx.document.body;
	}
	const result = await renderFunc();
	(target as Element).replaceChildren();
	appendAll(target, result);
}
