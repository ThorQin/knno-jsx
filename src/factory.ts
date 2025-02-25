/* eslint-disable @typescript-eslint/no-explicit-any */
import { Fragment, jsxs } from './jsx-runtime';
import { Props, ChildType, JSXClass, BaseElement, ElementProps, ElementFunc } from './types';

export function h<T extends HTMLElement>(
	tag: ElementFunc | JSXClass<any> | (new () => T) | string,
	props: Props<any> | null,
	...children: ChildType[]
): BaseElement {
	return jsxs(tag, { ...props, children });
}

export function fragment(_: ElementProps<never>, children: ChildType[]): DocumentFragment {
	return jsxs(Fragment, { children });
}
