import type { WindowContext } from './window-context';
export declare function getContext(): WindowContext;
export declare function noWindowFound(): never;
export declare function useContext<R>(ctx: WindowContext, proc: () => R): R;
export declare function useContextAsync<R>(ctx: WindowContext, proc: () => Promise<R>): Promise<R>;
export declare const context: WindowContext;
