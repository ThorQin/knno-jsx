import type { WindowContext } from './window-context-type.js';

/**
 * Get the current WindowContext. In browser returns global `window`, in SSR returns the context set by `useWindowContext`.
 * @returns The current WindowContext
 */
export declare function getWindowContext(): WindowContext;

/**
 * Throw an error indicating no window context is available.
 * Used internally when DOM APIs are called without a valid context.
 * @throws Always throws an Error
 */
export declare function noWindowFound(): never;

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
export declare function useWindowContext<R>(ctx: WindowContext, proc: () => R): R;

/**
 * Async version of useWindowContext for use with async rendering.
 *
 * In Node.js, uses AsyncLocalStorage to ensure context isolation across concurrent requests.
 *
 * @example
 * ```tsx
 * import { parseHTML } from 'linkedom';
 *
 * async function renderPage() {
 *   const window = parseHTML('<html><body></body></html>');
 *   return useWindowContextAsync(window, async () => {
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
export declare function useWindowContextAsync<R>(ctx: WindowContext, proc: () => Promise<R>): Promise<R>;

/**
 * Default WindowContext. In browser is `window`, in Node.js is `globalThis`.
 */
export declare const context: WindowContext;
