type WindowContext = {
	document: Document;
	HTMLElement: typeof HTMLElement;
	customElements: CustomElementRegistry;
};

export let context: WindowContext | undefined = typeof window !== 'undefined' ? window : undefined;

export function noWindowFound(): never {
	throw new Error('no window found');
}

export function useContext<R>(ctx: WindowContext, proc: () => R) {
	const previousContext = context;
	context = ctx;
	try {
		return proc();
	} finally {
		context = previousContext;
	}
}
