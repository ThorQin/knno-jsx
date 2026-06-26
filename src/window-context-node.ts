import { AsyncLocalStorage } from 'node:async_hooks';
import type { WindowContext } from './window-context-type.js';

const defaultContext: WindowContext =
	typeof window !== 'undefined' ? window : (globalThis as unknown as WindowContext);

const contextStorage = new AsyncLocalStorage<WindowContext>();

/**
 * Get the current WindowContext. In Node.js SSR, returns the context set by `useWindowContext`.
 * Falls back to `globalThis` if no context is set.
 *
 * In Node.js, uses `AsyncLocalStorage` internally to ensure context isolation across concurrent requests.
 * @returns The current WindowContext
 */
export function getWindowContext(): WindowContext {
	return contextStorage.getStore() ?? defaultContext;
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
 * Primarily used for SSR: create a DOM environment (e.g., via jsdom/linkedom)
 * and render components within it.
 *
 * @example
 * ```tsx
 * import { parseHTML } from 'linkedom';
 *
 * const window = parseHTML('<html><body></body></html>');
 * useWindowContext(window, () => {
 *   render(() => <div>Hello SSR!</div>);
 *   const html = window.document.body.innerHTML;
 * });
 * ```
 *
 * @param ctx - WindowContext containing document, HTMLElement, etc.
 * @param proc - Function to execute within the context
 * @returns The return value of proc
 */
export function useWindowContext<R>(ctx: WindowContext, proc: () => R): R {
	return contextStorage.run(ctx, proc);
}

/**
 * Async version of useContext for use with async rendering.
 *
 * Uses `AsyncLocalStorage` to ensure context isolation across concurrent requests.
 *
 * @example
 * ```tsx
 * import { parseHTML } from 'linkedom';
 *
 * async function renderPage() {
 *   const window = parseHTML('<html><body></body></html>');
 *   return useContextAsync(window, async () => {
 *     const data = await fetchData();
 *     return renderAsync(() => <div>{data}</div>);
 *   });
 * }
 * ```
 *
 * @param ctx - WindowContext containing document, HTMLElement, etc.
 * @param proc - Async function to execute within the context
 * @returns Promise resolving to the return value of proc
 */
export function useWindowContextAsync<R>(ctx: WindowContext, proc: () => Promise<R>): Promise<R> {
	return contextStorage.run(ctx, proc);
}

export const context = defaultContext;
