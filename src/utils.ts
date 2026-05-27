/* eslint-disable @typescript-eslint/no-explicit-any */

import { getContext, noWindowFound } from '@context';
import { Component } from './component.js';
import type { SignalGetter } from './signal.js';
import {
	_signalSubscribers,
	createBind,
	getCurrentBind,
	isIterable,
	mountBind,
	popTracking,
	pushTracking,
	subscribeSignal,
} from './signal.js';
import { isReactiveList, mountReactiveList } from './signal-array.js';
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

export function setCSS(element: BaseElement, object: CSSStyle | string) {
	const style = element.style;
	if (typeof object === 'string') {
		object = parseCss(object);
	}
	Object.entries(object).forEach(([key, value]) => {
		const k = key.startsWith('--') ? key : camelToKebabCase(key);
		if (value !== null && value !== undefined) {
			const v = `${value}`.trim();
			if (v.endsWith('!important')) {
				style?.setProperty(k, v.slice(0, -10).trim(), 'important');
			} else {
				style?.setProperty(k, `${v}`);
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
	// 很多分支用不到 ctx，所以放到后面判断的地方直接使用 getContext().Node 了
	// const ctx = getContext();
	if (children === undefined || children === null || typeof children === 'boolean') return;
	if (typeof children === 'function') {
		// SignalGetter or plain function: create dynamic subscription
		const bind = createBind(children as () => unknown);
		mountBind(bind, parent);
	} else if (children instanceof DocumentFragment) {
		const storedChildren = (children as any)._knnoChildren;
		if (storedChildren !== undefined) {
			if (isIterable(storedChildren)) {
				for (const c of storedChildren) {
					appendAll(parent, c as ChildType);
				}
			} else {
				appendAll(parent, storedChildren as ChildType);
			}
		} else {
			for (const c of Array.from((children as DocumentFragment).childNodes)) {
				appendAll(parent, c as ChildType);
			}
		}
	} else if (isReactiveList(children)) {
		mountReactiveList(parent, children);
	} else if (isIterable(children)) {
		for (const child of children) {
			appendAll(parent, child);
		}
	} else if (typeof children === 'string' || children instanceof getContext().Node) {
		parent.append(children as string | Node);
	} else {
		parent.append(`${children}`);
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
		element.setAttribute(key, `${value}`);
	}
}

export function setAttrs(element: BaseElement, attrs: Record<string, unknown>) {
	Object.entries(attrs).forEach(([k, v]) => {
		setAttr(element, k, v);
	});
}

/**
 * Generic reactive attribute tracker.
 *
 * Tracks signal dependencies of `fn()`, subscribes to changes, and applies
 * values via the provided `apply` callback. When the element is GC'd,
 * subscriptions are automatically cleaned up.
 */
function trackReactive(
	elem: BaseElement,
	fn: () => unknown,
	apply: (elem: BaseElement, value: unknown) => void,
) {
	const signals = new Set<SignalGetter<any>>();
	const weakRef = new WeakRef(elem);
	const currentBind = getCurrentBind();

	pushTracking({ _signals: signals } as any);
	const value = fn();
	popTracking();

	apply(elem, value);

	const callbacks: (() => void)[] = [];
	for (const signal of signals) {
		const callback = () => {
			const node = weakRef.deref();
			if (!node) {
				signal[_signalSubscribers].delete(callback);
				return;
			}
			apply(node as BaseElement, fn());
		};
		callbacks.push(callback);
		subscribeSignal(signal, callback);
	}

	if (currentBind) {
		currentBind.cleanups.add(() => {
			const signalArray = [...signals];
			for (let i = 0; i < signalArray.length; i++) {
				signalArray[i][_signalSubscribers].delete(callbacks[i]);
			}
		});
	}
}

export function jsxGen<T extends BaseElement>(elem: T, props: ElementProps<T>) {
	Object.keys(props).forEach((rawKey) => {
		const v = props[rawKey];
		if (rawKey.startsWith('on')) {
			let capture = false;
			let eventName = rawKey;
			if (
				rawKey.endsWith('Capture') &&
				rawKey !== 'onGotPointerCapture' &&
				rawKey !== 'onLostPointerCapture'
			) {
				capture = true;
				eventName = rawKey.substring(0, rawKey.length - 7);
			}
			if (typeof v === 'function') {
				elem.addEventListener(
					eventName.substring(2).toLowerCase(),
					v as EventHandler<keyof EventMap, T>,
					{
						capture,
					},
				);
			} else if (typeof v === 'string') {
				elem.setAttribute(eventName.toLowerCase(), v);
			}
		} else if (rawKey === 'style') {
			if (typeof v === 'function') {
				trackReactive(elem, v, (el, value) => {
					el.removeAttribute('style');
					if (value) setCSS(el, value as CSSStyle);
				});
			} else if (v && typeof v === 'string') {
				setCSS(elem, parseCss(v));
			} else if (v && v instanceof Object) {
				setCSS(elem, v);
			}
		} else if (rawKey === 'class') {
			if (typeof v === 'function') {
				trackReactive(elem, v, (el, value) => {
					el.className = '';
					applyClass(el, value);
				});
			} else {
				applyClass(elem, v);
			}
		} else if (rawKey === 'ref' || rawKey === 'children') {
			//
		} else if (typeof v === 'function') {
			trackReactive(elem, v, (el, value) => applyAttr(el, rawKey, value));
		} else if (v !== undefined) {
			applyAttr(elem, rawKey, v);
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
	if (!ctx.MathMLElement) return false;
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

/**
 * Resolve the target element from a selector string, HTMLElement, or default to body.
 */
function resolveTarget(selectorOrElement?: string | HTMLElement): ParentNode | null {
	const ctx = getContext();
	if (!ctx) {
		throw new Error('no window found');
	}
	if (typeof selectorOrElement === 'string') {
		const el = ctx.document.querySelector(selectorOrElement);
		return el ?? ctx.document.body;
	}
	if (selectorOrElement !== undefined && selectorOrElement instanceof ctx.HTMLElement) {
		return selectorOrElement;
	}
	return ctx.document.body;
}

export function render(renderFunc: () => Node | (() => unknown)): void;
export function render(renderFunc: () => Node | (() => unknown), selector: string): void;
export function render(renderFunc: () => Node | (() => unknown), parentElement: HTMLElement): void;
export function render(
	renderFunc: () => Node | (() => unknown),
	selectorOrElement?: string | HTMLElement,
) {
	const target = resolveTarget(selectorOrElement);
	if (!target) return;
	(target as Element).replaceChildren();
	appendAll(target, renderFunc());
}

export async function renderAsync(renderFunc: () => Promise<Node | (() => unknown)>): Promise<void>;
export async function renderAsync(
	renderFunc: () => Promise<Node | (() => unknown)>,
	selector: string,
): Promise<void>;
export async function renderAsync(
	renderFunc: () => Promise<Node | (() => unknown)>,
	parentElement: HTMLElement,
): Promise<void>;
export async function renderAsync(
	renderFunc: () => Promise<Node | (() => unknown)>,
	selectorOrElement?: string | HTMLElement,
) {
	const target = resolveTarget(selectorOrElement);
	if (!target) return;
	const result = await renderFunc();
	(target as Element).replaceChildren();
	appendAll(target, result);
}
