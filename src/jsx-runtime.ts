/* eslint-disable @typescript-eslint/no-explicit-any */
import { getContext, noWindowFound } from '@context';
import { NS, ns } from './namespace.js';
import { popTracking, pushTracking } from './signal.js';
import type { BaseElement, ChildType, JSXClass, JSXFunction, ObjectProps } from './types.js';
import {
	isComponentClass,
	isHTMLElementClass,
	isMathMLElementClass,
	isSVGElementClass,
	jsxGen,
} from './utils.js';

function jx<T extends HTMLElement>(
	tag: JSXClass<any> | (new () => T) | string,
	props: ObjectProps<any> | null,
	key?: string,
): Node | (() => unknown);
function jx(tag: typeof Fragment, props: ObjectProps<any> | null): DocumentFragment;
function jx(tag: JSXFunction, props: ObjectProps<any> | null, key?: string): Node | (() => unknown);
function jx<T extends HTMLElement>(
	tag: JSXFunction | JSXClass<any> | (new () => T) | string,
	props: ObjectProps<any> | null,
	key?: string,
): HTMLElement;
function jx<T extends HTMLElement>(
	tag: JSXFunction | JSXClass<any> | (new () => T) | string,
	props: Record<string, any> | null,
	key?: string,
): Node | (() => unknown) {
	props = props ?? {};
	if (key !== undefined) {
		props.key = key;
	}
	let elm: Node | (() => unknown);
	if (typeof tag === 'function') {
		if (isComponentClass(tag)) {
			const obj = new tag(props);
			elm = obj.render();
			props.ref?.(obj);
		} else if (
			isHTMLElementClass<T>(tag) ||
			isSVGElementClass<T>(tag) ||
			isMathMLElementClass<T>(tag)
		) {
			elm = new tag();
			jsxGen(elm as BaseElement, props);
			props.ref?.(elm);
		} else {
			pushTracking(null); // 压栈 null，防止追踪到外层 bind
			elm = tag(props);
			popTracking();
		}
	} else {
		const ctx = getContext();
		if (!ctx) {
			noWindowFound();
		}
		const extendFrom = props.is as string | undefined;
		props.is = undefined;
		const doc = ctx.document;
		if (tag.startsWith('math:')) {
			elm = doc.createElementNS(NS.MATH, tag.substring(5));
		} else if (tag.startsWith('svg:')) {
			elm = doc.createElementNS(NS.SVG, tag.substring(4));
		} else if (tag.startsWith('html:')) {
			elm = doc.createElementNS(
				NS.HTML,
				tag.substring(5),
				extendFrom ? { is: extendFrom } : undefined,
			) as BaseElement;
		} else if (ns === NS.HTML) {
			elm = doc.createElement(tag, extendFrom ? { is: extendFrom } : undefined) as BaseElement;
		} else {
			elm = doc.createElementNS(
				ns,
				tag,
				extendFrom ? { is: extendFrom } : undefined,
			) as BaseElement;
		}
		jsxGen(elm as BaseElement, props);
		props.ref?.(elm);
	}
	return elm;
}

export { jx as jsxs, jx as jsx, jx as jsxDEV };

export function Fragment(props: { children?: ChildType | ChildType[] }) {
	const ctx = getContext();
	if (!ctx) {
		noWindowFound();
	}
	const { children = [] } = props;
	const fragment = ctx.document.createDocumentFragment();
	// Store children on fragment for later processing by appendAll
	// instead of processing them here (which would mount reactives to the fragment)
	(fragment as any)._knnoChildren = children;
	return fragment;
}
