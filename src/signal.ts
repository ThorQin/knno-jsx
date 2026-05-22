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

let signalCounter = 0;

function signal<T>(initialValue: T): Signal<T> {
	const subscribers = new Set<() => void>();
	let currentValue = initialValue;
	const signalId = signalCounter++;

	const getter: SignalGetter<T> = () => {
		if (trackingTarget) {
			trackingTarget._signals.add(getter);
		}
		return currentValue;
	};
	getter[_isSignalGetter] = true;
	getter[_signalSubscribers] = subscribers;

	const setter: SignalSetter<T> = (newValue: T) => {
		if (Object.is(currentValue, newValue)) return;
		currentValue = newValue;
		for (const fn of subscribers) fn();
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

// --- Tracking Stack ---
let trackingTarget: BindInternal | null = null;
let trackingStack: (BindInternal | null)[] = [];

function pushTracking(target: BindInternal | null): void {
	trackingStack.push(trackingTarget);
	trackingTarget = target;
}

function popTracking(): void {
	trackingTarget = trackingStack.pop() ?? null;
}

// --- Bind (reactive DOM fragment) ---

const _isBind = Symbol('isBind');

interface Bind {
	id: symbol;
	parent: Bind | null;
	children: Set<Bind>;
	cleanups: Set<() => void>;
	weakRefs?: WeakRef<Node>[];
	rootNodes?: Node[];
	[_isBind]: true;
	getValue(): unknown;
	subscribe(callback: (value: unknown) => void): () => void;
}

interface BindInternal extends Bind {
	_domParent: Node | null;
	_anchor: Comment | null;
	_domNodes: Node[] | null;
	_ctx: ReturnType<typeof getContext> | null;
	_signals: Set<SignalGetter<any>>;
	_valueCallbacks: Set<(value: unknown) => void>;
	_renderFn: () => unknown;
}

let pendingRuns: Set<BindInternal> = new Set();
let scheduled = false;

function scheduleRun(bind: BindInternal): void {
	if (pendingRuns.has(bind)) {
		return;
	}

	for (const pending of pendingRuns) {
		if (isAncestorOf(pending, bind)) {
			return;
		}
	}

	for (const pending of pendingRuns) {
		if (isAncestorOf(bind, pending)) {
			pendingRuns.delete(pending);
		}
	}

	pendingRuns.add(bind);

	if (!scheduled) {
		scheduled = true;
		queueMicrotask(flushPendingRuns);
	}
}

function isAncestorOf(ancestor: Bind, child: Bind): boolean {
	let p = child.parent;
	while (p) {
		if (p === ancestor) return true;
		p = p.parent;
	}
	return false;
}

function flushPendingRuns(): void {
	const runs = [...pendingRuns];
	pendingRuns.clear();
	scheduled = false;

	for (const bind of runs) {
		executeRun(bind);
	}
}

function executeRun(bind: BindInternal): void {
	for (const child of bind.children) {
		cleanupBindTree(child as BindInternal);
	}
	bind.children.clear();

	for (const fn of bind.cleanups) fn();
	bind.cleanups.clear();

	bind._signals.clear();

	pushTracking(bind);
	
	const result = bind._renderFn();
	
	popTracking();

	for (const s of bind._signals) {
		const callback = () => {
			if (!bind.parent && bind.weakRefs) {
				for (const ref of bind.weakRefs) {
					if (!ref.deref()) {
						cleanupBindTree(bind);
						return;
					}
				}
			}
			scheduleRun(bind);
		};
		const cleanup = subscribeSignal(s, callback);
		bind.cleanups.add(cleanup);
	}

	updateDOM(bind, result);

	for (const cb of bind._valueCallbacks) {
		cb(result);
	}
}

function cleanupBindTree(bind: BindInternal): void {
	for (const child of bind.children) {
		cleanupBindTree(child as BindInternal);
	}
	bind.children.clear();

	for (const fn of bind.cleanups) fn();
	bind.cleanups.clear();
}

function updateDOM(bind: BindInternal, value: unknown): void {
	if (!bind._domParent || !bind._anchor) return;

	if (bind._domNodes) {
		for (const node of bind._domNodes) {
			if (node.parentNode === bind._domParent) {
				bind._domParent.removeChild(node);
			}
		}
	}

	if (value == null) {
		bind._domNodes = null;
		bind.rootNodes = undefined;
		return;
	}

	const ctx = bind._ctx || getContext();
	bind._domNodes = [];
	bind.rootNodes = bind._domNodes;

	if (value instanceof DocumentFragment) {
		const storedChildren = (value as any)._knnoChildren;
		if (storedChildren !== undefined) {
			const frag = ctx.document.createDocumentFragment();
			const processChild = (child: unknown) => {
				if (child instanceof ctx.Node) {
					bind._domNodes!.push(child);
					frag.appendChild(child);
				} else if (typeof child === 'string' || typeof child === 'number') {
					const textNode = ctx.document.createTextNode(String(child));
					bind._domNodes!.push(textNode);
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
			if (bind._anchor.parentNode === bind._domParent) {
				bind._domParent.insertBefore(frag, bind._anchor);
			} else {
				bind._domParent.appendChild(frag);
			}
		} else {
			bind._domNodes = Array.from(value.childNodes);
			for (const node of bind._domNodes) {
				if (bind._anchor.parentNode === bind._domParent) {
					bind._domParent.insertBefore(node, bind._anchor);
				} else {
					bind._domParent.appendChild(node);
				}
			}
		}
	} else if ((ctx && value instanceof ctx.Node) || value instanceof Node) {
		bind._domNodes = [value as Node];
		if (bind._anchor.parentNode === bind._domParent) {
			bind._domParent.insertBefore(value as Node, bind._anchor);
		} else {
			bind._domParent.appendChild(value as Node);
		}
	} else if (Array.isArray(value)) {
		const frag = ctx.document.createDocumentFragment();
		for (const item of value) {
			if (item instanceof ctx.Node) {
				bind._domNodes!.push(item);
				frag.appendChild(item);
			} else if (typeof item === 'string' || typeof item === 'number') {
				const textNode = ctx.document.createTextNode(String(item));
				bind._domNodes!.push(textNode);
				frag.appendChild(textNode);
			}
		}
		if (bind._anchor.parentNode === bind._domParent) {
			bind._domParent.insertBefore(frag, bind._anchor);
		} else {
			bind._domParent.appendChild(frag);
		}
	} else {
		const textNode = ctx
			? ctx.document.createTextNode(String(value))
			: document.createTextNode(String(value));
		bind._domNodes = [textNode];
		if (bind._anchor.parentNode === bind._domParent) {
			bind._domParent.insertBefore(textNode, bind._anchor);
		} else {
			bind._domParent.appendChild(textNode);
		}
	}
}

let bindCounter = 0;

function bind<T>(render: () => T): Bind {
	const id = Symbol(`bind-${bindCounter++}`);
	const valueCallbacks = new Set<(value: unknown) => void>();
	const signals = new Set<SignalGetter<any>>();

	const bindInstance: BindInternal = {
		id,
		parent: trackingTarget,
		children: new Set(),
		cleanups: new Set(),
		weakRefs: undefined,
		rootNodes: undefined,
		[_isBind]: true,
		_domParent: null,
		_anchor: null,
		_domNodes: null,
		_ctx: null,
		_signals: signals,
		_valueCallbacks: valueCallbacks,
		_renderFn: render,
		getValue(): unknown {
			if (!this._domNodes) {
				executeRun(this);
			}
			return this._domNodes?.length === 1 ? this._domNodes[0] : this._domNodes;
		},
		subscribe(callback: (value: unknown) => void): () => void {
			valueCallbacks.add(callback);
			return () => valueCallbacks.delete(callback);
		},
	};

	return bindInstance;
}

function mountBind(bind: BindInternal, parent: Node): void {
	bind._domParent = parent;
	bind._ctx = getContext();
	bind._anchor = bind._ctx
		? bind._ctx.document.createComment('knno-bind')
		: document.createComment('knno-bind');
	parent.appendChild(bind._anchor);

	if (bind.parent) {
		bind.parent.children.add(bind);
	} else {
		bind.weakRefs = [new WeakRef(bind._anchor)];
	}

	executeRun(bind);
}

function isBind(value: unknown): value is Bind {
	return typeof value === 'object' && value !== null && _isBind in value;
}

function isBindInternal(value: unknown): value is BindInternal {
	return isBind(value);
}

let effectCounter = 0;

function effect<T>(fn: () => T | (() => void)): () => void {
	const id = Symbol(`effect-${effectCounter++}`);
	const bindInstance: BindInternal = {
		id,
		parent: trackingTarget,
		children: new Set(),
		cleanups: new Set(),
		weakRefs: undefined,
		rootNodes: undefined,
		[_isBind]: true,
		_domParent: null,
		_anchor: null,
		_domNodes: null,
		_ctx: null,
		_signals: new Set(),
		_valueCallbacks: new Set(),
		_renderFn: () => {
			const result = fn();
			if (typeof result === 'function') {
				bindInstance.cleanups.add(result as () => void);
			}
		},
		getValue() {
			return undefined;
		},
		subscribe() {
			return () => {};
		},
	};

	if (trackingTarget) {
		trackingTarget.children.add(bindInstance);
	}

	executeRun(bindInstance);

	return () => {
		cleanupBindTree(bindInstance);
	};
}

// --- Debug API ---

function getPendingCount(): number {
	return pendingRuns.size;
}

function getBindTree(bind: Bind): object {
	return {
		id: bind.id.description || 'anonymous',
		cleanups: bind.cleanups.size,
		children: [...bind.children].map(getBindTree),
	};
}

function isScheduled(): boolean {
	return scheduled;
}

function getCurrentBind(): Bind | null {
	return trackingTarget;
}

const isSignal = isSignalGetter;

export {
	signal,
	isSignal,
	isSignalGetter,
	subscribeSignal,
	bind,
	isBind,
	isBindInternal,
	mountBind,
	effect,
	pushTracking,
	popTracking,
	getPendingCount,
	getBindTree,
	isScheduled,
	getCurrentBind,
	_signalSubscribers,
};
export type { Signal, SignalGetter, SignalSetter, Bind, BindInternal };