import type { SignalGetter } from './signal.js';
import { getCurrentSub } from './signal.js';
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

const contextStack: Map<symbol, unknown>[] = [];

export function createContext<T>(defaultValue: T): Context<T> {
	const id = Symbol('context');

	function provide(
		value: T | SignalGetter<T>,
		renderChildren: () => unknown,
	): ChildType | ChildType[] {
		const sub = getCurrentSub();
		if (!sub) throw new Error('context.provide() must be called in a reactive context');

		// Call getter to create subscription in the current sub
		if (typeof value === 'function') {
			(value as () => unknown)();
		}

		const entry = new Map<symbol, unknown>();
		entry.set(id, typeof value === 'function' ? value : () => value);
		contextStack.push(entry);
		try {
			return renderChildren() as ChildType | ChildType[];
		} finally {
			contextStack.pop();
		}
	}

	return {
		id,
		defaultValue,

		Provider(props: ProviderProps<T>): Node {
			// Return a function so JSX wraps it in track(), giving it a sub.
			return (() =>
				provide(
					props.value,
					typeof props.children === 'function'
						? (props.children as () => unknown)
						: () => props.children,
				)) as unknown as Node;
		},

		provide,

		use() {
			return (() => {
				for (let i = contextStack.length - 1; i >= 0; i--) {
					if (contextStack[i].has(id)) {
						const stored = contextStack[i].get(id) as () => T;
						return stored();
					}
				}
				return defaultValue;
			}) as unknown as SignalGetter<T>;
		},
	};
}
