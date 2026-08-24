/* eslint-disable @typescript-eslint/no-explicit-any */
import { getWindowContext, noWindowFound } from '@context';
import { NS, ns } from './namespace.js';
import { popTracking, pushTracking, registerRefCleanup } from './signal/signal.js';

import type { BaseElement, JSXClass, JSXFunction, JSXNode } from './types.js';
import { isComponentClass, jsxGen } from './utils.js';

function jx(
	tag: JSXFunction | JSXClass<any> | string,
	props: Record<string, any> | null,
	key?: string,
): JSXNode {
	props = props ?? {};
	if (key !== undefined) {
		props.key = key;
	}
	let elm: JSXNode;
	if (typeof tag === 'function') {
		if (isComponentClass(tag)) {
			const obj = new tag(props);
			elm = obj.render();
			if (typeof props.ref === 'function') {
				let cleanup: unknown;
				pushTracking(null);
				try {
					cleanup = props.ref(obj);
				} finally {
					popTracking();
				}
				if (typeof cleanup === 'function') registerRefCleanup(cleanup as () => void);
			}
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
		const colonIdx = tag.indexOf(':');
		if (colonIdx > 0) {
			const prefix = tag.slice(0, colonIdx);
			const local = tag.slice(colonIdx + 1);
			if (prefix === 'math') {
				elm = doc.createElementNS(NS.MATH, local);
			} else if (prefix === 'svg') {
				elm = doc.createElementNS(NS.SVG, local);
			} else if (prefix === 'html') {
				elm = doc.createElementNS(NS.HTML, local, extendFrom ? { is: extendFrom } : undefined);
			} else {
				elm = doc.createElementNS(ns ?? null, tag, extendFrom ? { is: extendFrom } : undefined);
			}
		} else if (!ns) {
			elm = doc.createElement(tag, extendFrom ? { is: extendFrom } : undefined) as BaseElement;
		} else {
			elm = doc.createElementNS(
				ns ?? null,
				tag,
				extendFrom ? { is: extendFrom } : undefined,
			) as BaseElement;
		}
		jsxGen(elm as BaseElement, props);
		if (typeof props.ref === 'function') {
			let cleanup: unknown;
			pushTracking(null);
			try {
				cleanup = props.ref(elm);
			} finally {
				popTracking();
			}
			if (typeof cleanup === 'function') registerRefCleanup(cleanup as () => void);
		}
	}
	return elm;
}

export { jx as jsxs, jx as jsx, jx as jsxDEV };

export function Fragment(props: { children?: JSXNode }) {
	return props.children ?? [];
}
