import type { ChildType, JSXClass, JSXFunction, ObjectProps } from './types.js';
export declare function h<T extends HTMLElement>(tag: JSXFunction | JSXClass<any> | (new () => T) | string, props: ObjectProps<any> | null, ...children: ChildType[]): ChildType | ChildType[];
export declare function fragment(props: ObjectProps<any> | null, children: ChildType[]): ChildType | ChildType[];
