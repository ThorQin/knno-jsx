import type { ChildType, JSXClass, JSXFunction, ObjectProps } from './types.js';
declare function jx<T extends HTMLElement>(tag: JSXClass<any> | (new () => T) | string, props: ObjectProps<any> | null, key?: string): ChildType | ChildType[];
declare function jx(tag: typeof Fragment, props: ObjectProps<any> | null): ChildType | ChildType[];
declare function jx(tag: JSXFunction, props: ObjectProps<any> | null, key?: string): ChildType | ChildType[];
declare function jx<T extends HTMLElement>(tag: JSXFunction | JSXClass<any> | (new () => T) | string, props: ObjectProps<any> | null, key?: string): ChildType | ChildType[];
export { jx as jsxs, jx as jsx, jx as jsxDEV };
export declare function Fragment(props: {
    children?: ChildType | ChildType[];
}): any;
