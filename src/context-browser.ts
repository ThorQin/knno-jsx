import type { WindowContext } from './window-context';

const defaultContext: WindowContext =
	typeof window !== 'undefined' ? window : (globalThis as unknown as WindowContext);

const contextStack: WindowContext[] = [];

export function getContext(): WindowContext {
	return contextStack.length > 0 ? contextStack[contextStack.length - 1] : defaultContext;
}

export function noWindowFound(): never {
	throw new Error('no window found');
}

export function useContext<R>(ctx: WindowContext, proc: () => R): R {
	contextStack.push(ctx);
	try {
		return proc();
	} finally {
		contextStack.pop();
	}
}

export async function useContextAsync<R>(ctx: WindowContext, proc: () => Promise<R>): Promise<R> {
	contextStack.push(ctx);
	try {
		return await proc();
	} finally {
		contextStack.pop();
	}
}

export const context = defaultContext;
