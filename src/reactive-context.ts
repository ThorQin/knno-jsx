import { getCurrentSub } from './signal.js';
import type { SignalGetter, Subscription } from './signal.js';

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
export function context<T>(defaultValue: T): Context<T> {
	const id = Symbol('context');

	function setValue(sub: Subscription, value: T | SignalGetter<T>): void {
		if (!sub._context) sub._context = new Map();
		sub._context.set(id, typeof value === 'function' ? value : () => value);
	}

	return {
		id,
		defaultValue,

		Provider(props: ProviderProps<T>) {
			const sub = getCurrentSub();
			if (sub) setValue(sub, props.value);
			return props.children;
		},

		provide(value, renderChildren) {
			const sub = getCurrentSub();
			if (!sub) throw new Error('context.provide() must be called in a reactive context');
			setValue(sub, value);
			return renderChildren();
		},

		use() {
			let sub: Subscription | null | undefined = getCurrentSub();
			while (sub) {
				if (sub._context?.has(id)) return sub._context.get(id) as SignalGetter<T>;
				sub = sub.parent;
			}
			return (() => defaultValue) as unknown as SignalGetter<T>;
		},
	};
}
