/* eslint-disable @typescript-eslint/no-explicit-any */

import { getContext, noWindowFound } from '@context';
import { isReactiveList, mountReactiveList } from './array-signal.js';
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

export function isNode(obj: any): obj is Node {
	return typeof obj?.nodeType === 'number' && obj.nodeName;
}

function camelToKebabCase(str: string): string {
	return str.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
}

export function setCSS(element: BaseElement, object: CSSStyle | string) {
	const style = element.style;
	if (typeof object === 'string') {
		style.cssText = object;
		return;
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

export function appendAll(parent: ParentNode, children: ChildType | ChildType[] | undefined) {
	// 很多分支用不到 ctx，所以放到后面判断的地方直接使用 getContext().Node 了
	// const ctx = getContext();
	if (children === undefined || children === null || typeof children === 'boolean') return;
	if (typeof children === 'function') {
		// SignalGetter or plain function: create dynamic subscription
		const bind = createBind(children as () => unknown);
		mountBind(bind, parent);
	} else if (typeof children === 'string' || isNode(children)) {
		parent.append(children as string | Node);
	} else if (isReactiveList(children)) {
		mountReactiveList(parent, children);
	} else if (isIterable(children)) {
		for (const child of children) {
			appendAll(parent, child);
		}
	} else {
		parent.append(`${children}`);
	}
}

const propertyKeys = [
	'value',
	'checked',
	'selected',
	'indeterminate',
	'innerHTML',
	'scrollTop',
	'scrollLeft',
	'muted',
	'currentTime',
	'volume',
	'playbackRate',
	'srcObject',
];
export function setAttr(element: BaseElement, key: string, value: unknown) {
	if (propertyKeys.includes(key) && key in element) {
		if (value === null || value === undefined) {
			(element as any)[key] = '';
		} else {
			(element as any)[key] = value;
		}
		return;
	}
	if (value === null || value === undefined) {
		element.removeAttribute(key);
	} else if (typeof value === 'boolean') {
		if (value) {
			element.setAttribute(key, key);
		} else {
			element.removeAttribute(key);
		}
	} else {
		element.setAttribute(key, `${value}`);
	}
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
			let i = 0;
			for (const signal of signals) {
				signal[_signalSubscribers].delete(callbacks[i++]);
			}
		});
	}
}

export function jsxGen<T extends BaseElement>(elem: T, props: ElementProps<T>) {
	const keys = Object.keys(props);
	for (let i = 0; i < keys.length; i++) {
		const rawKey = keys[i];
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
					if (value) setCSS(el, value ? (value as any) : '');
				});
			} else if (v && (typeof v === 'string' || typeof v === 'object')) {
				setCSS(elem, v);
			}
		} else if (rawKey === 'className') {
			if (typeof v === 'function') {
				trackReactive(elem, v, (el, value) => setAttr(el, 'class', value));
			} else {
				setAttr(elem, 'class', v);
			}
		} else if (rawKey === 'ref' || rawKey === 'children') {
			//
		} else if (typeof v === 'function') {
			trackReactive(elem, v, (el, value) => setAttr(el, rawKey, value));
		} else if (v !== undefined) {
			setAttr(elem, rawKey, v);
		}
	}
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
	if (selectorOrElement?.nodeType === 1) {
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
	(target as Element).innerHTML = '';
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
