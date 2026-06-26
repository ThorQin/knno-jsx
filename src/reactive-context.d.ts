import type { SignalGetter } from './signal.js';
/** Props for the context Provider component. */
export type ProviderProps<T> = {
    value: T | SignalGetter<T>;
    children?: unknown;
};
/** A reactive context handle. Created via `context()` and used with `.provide()` / `.use()`. */
export type Context<T> = {
    readonly id: symbol;
    readonly defaultValue: T;
    /** JSX component form: `<Theme.Provider value={navTheme}><Sidebar /></Theme.Provider>` */
    Provider: (props: ProviderProps<T>) => unknown;
    /**
     * Provide a value for this context to the current subscription subtree.
     * Non-function values are automatically wrapped in a getter so `.use()` always returns a callable.
     * @param value Value or signal getter to provide
     * @param renderChildren The subtree that can consume this context
     */
    provide(value: T | SignalGetter<T>, renderChildren: () => unknown): unknown;
    /**
     * Consume the nearest provided value for this context by walking up the subscription parent chain.
     * Returns a getter function — always call `theme()` not `theme`.
     */
    use(): SignalGetter<T>;
};
/**
 * Create a reactive context handle. Values flow down the subscription tree via `.provide()` / `.use()`.
 * The returned `use()` walks up `sub.parent` chain at read time, ensuring correct reactive binding
 * even across delayed microtask re-execution (no subscription drift).
 *
 * @example
 * ```tsx
 * const Theme = context('light');
 *
 * // Function form:
 * function App() {
 *   const [theme, setTheme] = signal('dark');
 *   return Theme.provide(theme, () => <Sidebar />);
 * }
 *
 * // JSX component form (equivalent):
 * function App() {
 *   return <Theme.Provider value={theme}><Sidebar /></Theme.Provider>;
 * }
 *
 * function Sidebar() {
 *   const theme = Theme.use();   // theme is a SignalGetter<string>
 *   return <div style={() => ({ bg: theme() === 'dark' ? '#222' : '#eee' })} />;
 * }
 * ```
 *
 * @param defaultValue Default value used when no provider is found
 */
export declare function context<T>(defaultValue: T): Context<T>;
