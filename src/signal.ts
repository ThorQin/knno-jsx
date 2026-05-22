/* eslint-disable @typescript-eslint/no-explicit-any */
import { getContext } from '@context';

const _isSignalGetter = Symbol('isSignalGetter');
const _signalSubscribers = Symbol('signalSubscribers');

interface SignalGetter<T> {
	(): T;
	[_isSignalGetter]: true;
	[_signalSubscribers]: Set<() => void>;
}

type SignalSetter<T> = (value: T) => void;

type Signal<T> = [SignalGetter<T>, SignalSetter<T>];

function signal<T>(initialValue: T): Signal<T> {
	const subscribers = new Set<() => void>();
	let currentValue = initialValue;

	const getter: SignalGetter<T> = () => {
		if (currentReactor && !reactiveTrackingDisabled) {
			currentReactor._track(getter);
		}
		return currentValue;
	};
	getter[_isSignalGetter] = true;
	getter[_signalSubscribers] = subscribers;

	const setter: SignalSetter<T> = (newValue: T) => {
		if (Object.is(currentValue, newValue)) return;
		currentValue = newValue;
		const subs = Array.from(subscribers);
		for (const fn of subs) fn();
	};

	return [getter, setter];
}

function isSignalGetter(value: unknown): value is SignalGetter<any> {
	return typeof value === 'function' && _isSignalGetter in value;
}

function subscribeSignal<T>(getter: SignalGetter<T>, callback: () => void): () => void {
	getter[_signalSubscribers].add(callback);
	return () => getter[_signalSubscribers].delete(callback);
}

// Temporarily disable reactive tracking (for fine-grained bindings in appendAll/jsxGen)
let reactiveTrackingDisabled = false;

function disableReactiveTracking(): void {
	reactiveTrackingDisabled = true;
}

function enableReactiveTracking(): void {
	reactiveTrackingDisabled = false;
}

// --- Bind (reactive DOM fragment) ---

const _isBind = Symbol('isBind');

interface Bind {
	[_isBind]: true;
	mount(parent: Node): void;
	getValue(): unknown;
	subscribe(callback: (value: unknown) => void): () => void;
}

let currentReactor: { _track(getter: SignalGetter<any>): void } | null = null;

function bind<T>(render: () => T): Bind {
	let anchor: Comment | null = null;
	let children: Node[] | null = null;
	let parent: Node | null = null;
	let ctx: ReturnType<typeof getContext> | null = null;
	let currentValue: T | undefined;
	const signals = new Set<SignalGetter<any>>();
	const unsubscribes: (() => void)[] = [];
	const valueCallbacks = new Set<(value: unknown) => void>();

	const run = () => {
		for (const fn of unsubscribes) fn();
		unsubscribes.length = 0;
		signals.clear();

		const old = currentReactor;
		currentReactor = {
			_track(s) {
				signals.add(s);
			},
		};
		currentValue = render();
		currentReactor = old;

		for (const s of signals) {
			unsubscribes.push(subscribeSignal(s, run));
		}

		for (const cb of valueCallbacks) {
			cb(currentValue);
		}

		if (!parent || !anchor) return;

		if (children) {
			for (const c of children) {
				if (c.parentNode === parent) parent.removeChild(c);
			}
		}

		if (currentValue == null) {
			children = null;
			return;
		}

		const ctx = getContext();

		if (currentValue instanceof DocumentFragment) {
			const storedChildren = (currentValue as any)._knnoChildren;
			if (storedChildren !== undefined) {
				children = [];
				const frag = ctx.document.createDocumentFragment();
				const processChild = (child: unknown) => {
					if (child instanceof ctx.Node) {
						children!.push(child);
						frag.appendChild(child);
					} else if (typeof child === 'string' || typeof child === 'number') {
						const textNode = ctx.document.createTextNode(String(child));
						children!.push(textNode);
						frag.appendChild(textNode);
					} else if (Array.isArray(child)) {
						for (const c of child) processChild(c);
					}
				};
				if (Array.isArray(storedChildren)) {
					for (const c of storedChildren) processChild(c);
				} else {
					processChild(storedChildren);
				}
				if (anchor.parentNode === parent) parent.insertBefore(frag, anchor);
				else parent.appendChild(frag);
			} else {
				children = Array.from(currentValue.childNodes);
				for (const c of children) {
					if (anchor.parentNode === parent) parent.insertBefore(c, anchor);
					else parent.appendChild(c);
				}
			}
		} else if ((ctx && currentValue instanceof ctx.Node) || currentValue instanceof Node) {
			children = [currentValue as unknown as Node];
			if (anchor.parentNode === parent)
				parent.insertBefore(currentValue as unknown as Node, anchor);
			else parent.appendChild(currentValue as unknown as Node);
		} else if (Array.isArray(currentValue)) {
			children = [];
			const frag = ctx.document.createDocumentFragment();
			for (const item of currentValue) {
				if (item instanceof ctx.Node) {
					children.push(item);
					frag.appendChild(item);
				} else if (typeof item === 'string' || typeof item === 'number') {
					const textNode = ctx.document.createTextNode(String(item));
					children.push(textNode);
					frag.appendChild(textNode);
				}
			}
			if (anchor.parentNode === parent) parent.insertBefore(frag, anchor);
			else parent.appendChild(frag);
		} else {
			// Handle primitive values (string, number, boolean) by creating text nodes
			const textNode = ctx
				? ctx.document.createTextNode(String(currentValue))
				: document.createTextNode(String(currentValue));
			children = [textNode];
			if (anchor.parentNode === parent) parent.insertBefore(textNode, anchor);
			else parent.appendChild(textNode);
		}
	};

	return {
		[_isBind]: true,
		mount(p: Node) {
			parent = p;
			ctx = getContext();
			if (ctx) {
				anchor = ctx.document.createComment('knno-effect');
			} else {
				anchor = document.createComment('knno-effect');
			}
			parent.appendChild(anchor);
			enableReactiveTracking();
			try {
				run();
			} finally {
				reactiveTrackingDisabled = true;
			}
		},
		getValue() {
			if (currentValue === undefined) {
				enableReactiveTracking();
				try {
					run();
				} finally {
					reactiveTrackingDisabled = true;
				}
			}
			return currentValue;
		},
		subscribe(callback: (value: unknown) => void): () => void {
			valueCallbacks.add(callback);
			return () => valueCallbacks.delete(callback);
		},
	};
}

function isBind(value: unknown): value is Bind {
	return typeof value === 'object' && value !== null && _isBind in value;
}

// --- Effect (pure side-effect, no DOM output) ---

function effect<T>(render: () => T): () => void {
	const signals = new Set<SignalGetter<any>>();
	const unsubscribes: (() => void)[] = [];

	const run = () => {
		for (const fn of unsubscribes) fn();
		unsubscribes.length = 0;
		signals.clear();

		const old = currentReactor;
		currentReactor = {
			_track(s) {
				signals.add(s);
			},
		};
		render();
		currentReactor = old;

		for (const s of signals) {
			unsubscribes.push(subscribeSignal(s, run));
		}
	};

	run();
	return () => {
		for (const fn of unsubscribes) fn();
	};
}

// Backward compatibility aliases
const isSignal = isSignalGetter;

export {
	signal,
	isSignal,
	isSignalGetter,
	subscribeSignal,
	bind,
	isBind,
	effect,
	disableReactiveTracking,
	enableReactiveTracking,
};
export type { Signal, SignalGetter, SignalSetter, Bind };
