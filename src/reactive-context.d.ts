import type { SignalGetter } from './signal.js';
import type { ChildType } from './types.js';
/** Props for the context Provider component. */
export type ProviderProps<T> = {
    value: T | SignalGetter<T>;
    children?: unknown;
};
/** A reactive context handle. Created via `createContext()`. */
export type Context<T> = {
    readonly id: symbol;
    readonly defaultValue: T;
    /** JSX form: `<Theme.Provider value={val}>{() => <Comp />}</Theme.Provider>` */
    Provider: (props: ProviderProps<T>) => Node;
    /** Function form. Value pushes onto a stack for `renderChildren`. */
    provide(value: T | SignalGetter<T>, renderChildren: () => unknown): ChildType | ChildType[];
    /**
     * Returns a getter that reads from the top of the context stack at call time.
     * Use in JSX: `{theme}` or `{() => theme()}` — always call the getter.
     */
    use(): SignalGetter<T>;
};
export declare function createContext<T>(defaultValue: T): Context<T>;
