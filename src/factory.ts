/* eslint-disable @typescript-eslint/no-explicit-any */
import { Fragment, jsxs } from './jsx-runtime.js';
import type { ChildType, JSXClass, JSXFunction, JSXNode } from './types.js';

export function h(
	tag: JSXFunction | JSXClass<any> | string,
	props: Record<string, any> | null,
	...children: ChildType[]
): JSXNode {
	return jsxs(tag, { ...props, children });
}

export function fragment(props: Record<string, any> | null, children: ChildType[]): JSXNode {
	return jsxs(Fragment, props ? props : { children });
}
