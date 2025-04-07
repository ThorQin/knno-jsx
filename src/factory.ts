/* eslint-disable @typescript-eslint/no-explicit-any */
import { Fragment, jsxs } from './jsx-runtime';
import { ObjectProps, ChildType, JSXClass, BaseElement, ElementFunc } from './types';

export function h<T extends HTMLElement>(
	tag: ElementFunc | JSXClass<any> | (new () => T) | string,
	props: ObjectProps<any> | null,
	...children: ChildType[]
): BaseElement {
	return jsxs(tag, { ...props, children });
}

export function fragment(props: ObjectProps<any> | null, children: ChildType[] | ChildType): DocumentFragment {
	return jsxs(Fragment, props ? props : { children });
}
