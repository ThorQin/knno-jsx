/* eslint-disable @typescript-eslint/no-explicit-any */
import { getWindowContext, noWindowFound } from '@context';
import { NS, ns } from './namespace.js';
import { REF_CLEANUP } from './signal.js';

import type { BaseElement, ChildType, JSXClass, JSXFunction, ObjectProps } from './types.js';
import {
	appendAll,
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
): ChildType | ChildType[];
function jx(tag: typeof Fragment, props: ObjectProps<any> | null): ChildType | ChildType[];
function jx(
	tag: JSXFunction,
	props: ObjectProps<any> | null,
	key?: string,
): ChildType | ChildType[];
function jx<T extends HTMLElement>(
	tag: JSXFunction | JSXClass<any> | (new () => T) | string,
	props: ObjectProps<any> | null,
	key?: string,
): ChildType | ChildType[];
function jx<T extends HTMLElement>(
	tag: JSXFunction | JSXClass<any> | (new () => T) | string,
	props: Record<string, any> | null,
	key?: string,
): ChildType | ChildType[] {
	props = props ?? {};
	if (key !== undefined) {
		props.key = key;
	}
	let elm: ChildType | ChildType[];
	if (typeof tag === 'function') {
		if (isComponentClass(tag)) {
			const obj = new tag(props);
			elm = obj.render();
			(obj as any)[REF_CLEANUP] = props.ref?.(obj) ?? undefined;
		} else if (
			isHTMLElementClass<T>(tag) ||
			isSVGElementClass<T>(tag) ||
			isMathMLElementClass<T>(tag)
		) {
			elm = new tag();
			jsxGen(elm as BaseElement, props);
			(elm as any)[REF_CLEANUP] = props.ref?.(elm) ?? undefined;
		} else {
			elm = tag(props);
		}
	} else {
		const ctx = getWindowContext();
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
		(elm as any)[REF_CLEANUP] = props.ref?.(elm) ?? undefined;
	}
	return elm;
}

export { jx as jsxs, jx as jsx, jx as jsxDEV };

export function Fragment(props: { children?: ChildType | ChildType[] }) {
	const ctx = getWindowContext();
	if (!ctx) {
		noWindowFound();
	}
	const fragment = ctx.document.createDocumentFragment();
	appendAll(fragment, props.children);
	return fragment;
}
