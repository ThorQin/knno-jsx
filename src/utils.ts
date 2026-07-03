/* eslint-disable @typescript-eslint/no-explicit-any */

import { getWindowContext, noWindowFound } from '@context';
import { Component } from './component.js';
import {
	destroySubscriptions,
	REF_CLEANUP,
	type RenderCtx,
	startRootCollection,
	stopRootCollection,
	track,
	updateDOM,
} from './signal/signal.js';

import type {
	BaseElement,
	ChildType,
	CSSStyle,
	ElementProps,
	EventHandler,
	EventMap,
	JSXClass,
	JSXNode,
	ObjectProps,
} from './types.js';
import { VNODE } from './vnode.js';

export function isHTMLElement(obj: any): obj is HTMLElement {
	return obj?.nodeType === 1;
}

export function isNode(obj: any): obj is Node {
	return typeof obj?.nodeType === 'number' && obj.nodeName;
}

export function isIterable(obj: any): obj is Iterable<unknown> {
	return typeof obj === 'object' && typeof obj?.[Symbol.iterator] === 'function';
}

function camelToKebabCase(str: string): string {
	return str.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
}

/** Tracks the CSS property keys last set by setCSS() on each element.
 * Used to clean up stale properties without clearing cssText (which breaks transitions).
 * WeakMap ensures entries are GC'd when the element is removed from DOM. */
const _prevStyleKeys = new WeakMap<Element, Set<string>>();

export function setCSS(element: BaseElement, object: CSSStyle | string) {
	const style = element.style;
	if (typeof object === 'string') {
		// String mode: replace all, clear tracked keys
		style.cssText = object;
		_prevStyleKeys.delete(element);
		return;
	}
	// Build new key set and compute which old keys to clean up
	const newKeys = new Set<string>();
	for (const [key] of Object.entries(object)) {
		newKeys.add(key.startsWith('--') ? key : camelToKebabCase(key));
	}
	// Remove stale properties: keys set last time but not in this update
	const prevKeys = _prevStyleKeys.get(element);
	if (prevKeys) {
		for (const k of prevKeys) {
			if (!newKeys.has(k)) style.removeProperty(k);
		}
	}
	// Cache new keys for next diff
	_prevStyleKeys.set(element, newKeys);
	function setCSSProperty(k: string, value: unknown) {
		if (value !== null && value !== undefined) {
			const v = `${value}`.trim();
			if (v.endsWith('!important')) {
				style.setProperty(k, v.slice(0, -10).trim(), 'important');
			} else {
				style.setProperty(k, `${v}`);
			}
		} else {
			style.removeProperty(k);
		}
	}
	Object.entries(object).forEach(([key, value]) => {
		const k = key.startsWith('--') ? key : camelToKebabCase(key);
		if (typeof value === 'function') {
			// 处理响应式更新局部样式：为每个响应式样式属性创建属性订阅
			track(element, () => {
				setCSSProperty(k, (value as () => unknown)());
			});
		} else {
			setCSSProperty(k, value);
		}
	});
}

export function appendAll(parent: ParentNode, children: JSXNode | undefined, realOwner?: Element | null) {
	if (children === undefined || children === null || typeof children === 'boolean') return;
	if (typeof children === 'function') {
		const key = (children as any)._key as string | undefined;
		const owner = realOwner ?? (parent as Element);
		const [sub, result, skipUpdateDOM] = track(
			owner,
			children as (ctx?: RenderCtx) => unknown,
			key,
		);
		if (!skipUpdateDOM) {
			updateDOM(sub, result, parent);
		} else {
			if (Array.isArray(result)) {
				sub._domNodes = result;
			} else if (isNode(result)) {
				sub._domNodes = [result];
			} else {
				sub._domNodes = [];
			}
		}
	} else if (typeof children === 'string' || isNode(children)) {
		parent.append(children as string | Node);
	} else if (typeof children === 'object' && VNODE in children) {
		// ... skip
	} else if (Array.isArray(children)) {
		const len = children.length;
		for (let i = 0; i < len; i++) {
			appendAll(parent, children[i], realOwner);
		}
	} else if (isIterable(children)) {
		for (const child of children) {
			appendAll(parent, child, realOwner);
		}
	} else {
		parent.append(`${children}`);
	}
}

export function setAttr(element: BaseElement, key: string, value: unknown) {
	if (key.startsWith('prop:')) {
		const propKey = key.slice(5);
		if (value === null || value === undefined) {
			(element as any)[propKey] = '';
		} else {
			(element as any)[propKey] = value;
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
				track(elem, () => {
					setCSS(elem, v());
				});
			} else if (v && (typeof v === 'string' || typeof v === 'object')) {
				setCSS(elem, v);
			}
		} else if (rawKey === 'className') {
			if (typeof v === 'function') {
				track(elem, () => setAttr(elem, 'class', v()));
			} else {
				setAttr(elem, 'class', v);
			}
		} else if (rawKey === 'ref' || rawKey === 'children') {
			//
		} else if (typeof v === 'function') {
			track(elem, () => setAttr(elem, rawKey, (v as () => unknown)()));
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
	return Object.prototype.isPrototypeOf.call(getWindowContext().HTMLElement, func);
}

export function isSVGElementClass<T extends HTMLElement>(func: object): func is new () => T {
	return Object.prototype.isPrototypeOf.call(getWindowContext().SVGElement, func);
}

export function isMathMLElementClass<T extends HTMLElement>(func: object): func is new () => T {
	const ctx = getWindowContext();
	if (!ctx.MathMLElement) return false;
	return Object.prototype.isPrototypeOf.call(ctx.MathMLElement, func);
}

export function unsafe(html: string): DocumentFragment {
	const ctx = getWindowContext();
	if (!ctx) {
		noWindowFound();
	}
	const template = ctx.document.createElement('template');
	template.innerHTML = html;
	return template.content;
}

export function cls(
	...args: (
		| string
		| number
		| null
		| undefined
		| boolean
		| string[]
		| Record<string, boolean | null | undefined>
	)[]
): string {
	const classes: string[] = [];
	for (const arg of args) {
		if (!arg) continue;
		if (typeof arg === 'string') {
			classes.push(arg);
		} else if (typeof arg === 'number') {
			classes.push(String(arg));
		} else if (Array.isArray(arg)) {
			for (const item of arg) {
				if (item && typeof item === 'string') {
					classes.push(item);
				}
			}
		} else if (typeof arg === 'object') {
			for (const key in arg) {
				if (arg[key]) classes.push(key);
			}
		}
	}
	return classes.join(' ');
}

/**
 * Resolve the target element from a selector string, HTMLElement, or default to body.
 */
function resolveTarget(selectorOrElement?: string | HTMLElement): HTMLElement | null {
	const ctx = getWindowContext();
	if (!ctx) {
		throw new Error('no window found');
	}
	if (typeof selectorOrElement === 'string') {
		const el = ctx.document.querySelector(selectorOrElement);
		return isHTMLElement(el) ? el : ctx.document.body;
	}
	if (selectorOrElement?.nodeType === 1) {
		return selectorOrElement;
	}
	return ctx.document.body;
}

export function render(renderFunc: () => JSXNode): () => void;
export function render(renderFunc: () => JSXNode, selector: string): () => void;
export function render(renderFunc: () => JSXNode, parentElement: HTMLElement): () => void;
export function render(renderFunc: () => JSXNode, selectorOrElement?: string | HTMLElement) {
	const target = resolveTarget(selectorOrElement);
	if (!target) return () => {};

	const rootSubs = startRootCollection();
	target.innerHTML = '';
	appendAll(target, renderFunc());
	stopRootCollection();

	const destroyFn = () => {
		destroySubscriptions(rootSubs);
		cleanupRefInSubtree(target);
		target.innerHTML = '';
	};

	return destroyFn;
}

/** Walk the subtree and call REF_CLEANUP on any remaining nodes (static content without subscriptions). */
function cleanupRefInSubtree(root: Node): void {
	const walker = root.ownerDocument?.createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
	if (!walker) return;
	let node: Node | null;
	while ((node = walker.nextNode())) {
		const c = (node as any)[REF_CLEANUP];
		if (c) {
			c();
			(node as any)[REF_CLEANUP] = undefined;
		}
	}
}

export async function renderAsync(renderFunc: () => Promise<JSXNode>): Promise<() => void>;
export async function renderAsync(
	renderFunc: () => Promise<JSXNode>,
	selector: string,
): Promise<() => void>;
export async function renderAsync(
	renderFunc: () => Promise<JSXNode>,
	parentElement: HTMLElement,
): Promise<() => void>;
export async function renderAsync(
	renderFunc: () => Promise<JSXNode>,
	selectorOrElement?: string | HTMLElement,
) {
	const target = resolveTarget(selectorOrElement);
	if (!target) return () => {};

	const rootSubs = startRootCollection();
	target.innerHTML = '';
	const result = await renderFunc();
	appendAll(target, result);
	stopRootCollection();

	const destroyFn = () => {
		destroySubscriptions(rootSubs);
		cleanupRefInSubtree(target);
		target.innerHTML = '';
	};

	return destroyFn;
}
