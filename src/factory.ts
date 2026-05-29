/* eslint-disable @typescript-eslint/no-explicit-any */
import { Fragment, jsxs } from './jsx-runtime.js';
import type { ChildType, JSXClass, JSXFunction, ObjectProps } from './types.js';

export function h<T extends HTMLElement>(
	tag: JSXFunction | JSXClass<any> | (new () => T) | string,
	props: ObjectProps<any> | null,
	...children: ChildType[]
): ChildType | ChildType[] {
	return jsxs(tag, { ...props, children });
}

export function fragment(
	props: ObjectProps<any> | null,
	children: ChildType[],
): ChildType | ChildType[] {
	return jsxs(Fragment, props ? props : { children });
}
