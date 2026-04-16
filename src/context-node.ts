import { AsyncLocalStorage } from 'node:async_hooks';
import type { WindowContext } from './window-context';

const defaultContext: WindowContext =
	typeof window !== 'undefined' ? window : (globalThis as unknown as WindowContext);

const contextStorage = new AsyncLocalStorage<WindowContext>();

export function getContext(): WindowContext {
	return contextStorage.getStore() ?? defaultContext;
}

export function noWindowFound(): never {
	throw new Error('no window found');
}

export function useContext<R>(ctx: WindowContext, proc: () => R): R {
	return contextStorage.run(ctx, proc);
}

export async function useContextAsync<R>(ctx: WindowContext, proc: () => Promise<R>): Promise<R> {
	return contextStorage.run(ctx, proc);
}

export const context = defaultContext;
