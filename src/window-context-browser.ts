import type { WindowContext } from './window-context-type.js';

const defaultContext: WindowContext =
	typeof window !== 'undefined' ? window : (globalThis as unknown as WindowContext);

const contextStack: WindowContext[] = [];

/**
 * Get the current WindowContext. In browser returns global `window`.
 * Falls back to `defaultContext` if no context is set.
 * @returns The current WindowContext
 */
export function getWindowContext(): WindowContext {
	return contextStack.length > 0 ? contextStack[contextStack.length - 1] : defaultContext;
}

/**
 * Throw an error indicating no window context is available.
 * Used internally when DOM APIs are called without a valid context.
 * @throws Always throws an Error
 */
export function noWindowFound(): never {
	throw new Error('no window found');
}

/**
 * Execute a function within a specific WindowContext.
 *
 * In browser, uses a stack-based approach for nested context support.
 *
 * @example
 * ```tsx
 * const customWindow = { ...window, document: customDoc };
 * useWindowContext(customWindow, () => {
 *   render(() => <div>Hello!</div>);
 * });
 * ```
 *
 * @param ctx - WindowContext containing document, HTMLElement, etc.
 * @param proc - Function to execute within the context
 * @returns The return value of proc
 */
export function useWindowContext<R>(ctx: WindowContext, proc: () => R): R {
	contextStack.push(ctx);
	try {
		return proc();
	} finally {
		contextStack.pop();
	}
}

/**
 * Async version of useContext for use with async rendering.
 *
 * In browser, uses a stack-based approach for nested context support.
 *
 * @example
 * ```tsx
 * useWindowContextAsync(customWindow, async () => {
 *   const data = await fetchData();
 *   return renderAsync(() => <div>{data}</div>);
 * });
 * ```
 *
 * @param ctx - WindowContext containing document, HTMLElement, etc.
 * @param proc - Async function to execute within the context
 * @returns Promise resolving to the return value of proc
 */
export async function useWindowContextAsync<R>(ctx: WindowContext, proc: () => Promise<R>): Promise<R> {
	contextStack.push(ctx);
	try {
		return await proc();
	} finally {
		contextStack.pop();
	}
}

export const context = defaultContext;
