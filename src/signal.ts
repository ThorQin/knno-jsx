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
const trackingStack: (BindInternal | null)[] = [];

function pushTracking(target: BindInternal | null): void {
	trackingStack.push(trackingTarget);
	trackingTarget = target;
}

function popTracking(): void {
	trackingTarget = trackingStack.pop() ?? null;
}

// --- Bind (dynamic subscription) ---

const _isBind = Symbol('isBind');

interface Bind {
	id: symbol;
	parent: Bind | null;
	children: Set<Bind>;
	cleanups: Set<() => void>;
	[_isBind]: true;
}

interface BindInternal extends Bind {
	_domParent: ParentNode | null;
	_anchor: Comment | null;
	_singleNode: WeakRef<Node> | null;
	_domNodes: Node[] | null;
	_ctx: ReturnType<typeof getContext> | null;
	_signals: Set<SignalGetter<any>>;
	_renderFn: () => unknown;
}

const pendingRuns: Set<BindInternal> = new Set();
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

function executeRun(bind: BindInternal, skipDOM = false): void {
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
			if (!bind.parent && bind._anchor && !bind._anchor.parentNode) {
				cleanupBindTree(bind);
				return;
			}
			if (!bind.parent && bind._singleNode && !bind._singleNode.deref()) {
				cleanupBindTree(bind);
				return;
			}
			scheduleRun(bind);
		};
		const cleanup = subscribeSignal(s, callback);
		bind.cleanups.add(cleanup);
	}

	if (!skipDOM) {
		updateDOM(bind, result);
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

function isIterable(obj: unknown): obj is Iterable<unknown> {
	return obj != null && typeof obj === 'object' && Symbol.iterator in obj;
}

function updateDOM(bind: BindInternal, value: unknown): void {
	const parent = bind._domParent;
	if (!parent) return;

	const ctx = bind._ctx || getContext();

	// Check if nodes still exist
	if (bind._anchor && !bind._anchor.parentNode) {
		cleanupBindTree(bind);
		return;
	}
	if (bind._singleNode && !bind._singleNode.deref()) {
		cleanupBindTree(bind);
		return;
	}

	// Record position before removing old nodes
	let insertBefore: Node | null = null;
	if (bind._anchor && bind._anchor.parentNode === parent) {
		insertBefore = bind._anchor;
	} else if (bind._domNodes && bind._domNodes.length > 0) {
		const lastNode = bind._domNodes[bind._domNodes.length - 1];
		if (lastNode.parentNode === parent) {
			insertBefore = lastNode.nextSibling;
		}
	}

	// Remove old nodes
	if (bind._domNodes) {
		for (const node of bind._domNodes) {
			if (node.parentNode === parent) {
				parent.removeChild(node);
			}
		}
		bind._domNodes = null;
	}

	// Handle null/undefined
	if (value == null) {
		bind._domNodes = null;
		return;
	}

	// Determine value type and handle accordingly
	const isDocumentFragment = value instanceof DocumentFragment;
	const isSingleNode =
		(ctx && value instanceof ctx.Node && !isDocumentFragment) ||
		(value instanceof Node && !isDocumentFragment);
	const isIterableValue = !isSingleNode && !isDocumentFragment && isIterable(value);

	// Helper: insert a single node at the recorded position
	const insertNode = (node: Node, before?: Node | null) => {
		const ref = before ?? insertBefore;
		if (ref && ref.parentNode === parent) {
			parent.insertBefore(node, ref);
		} else {
			parent.appendChild(node);
		}
	};

	// Helper function to mount children
	const mountNodes = (items: unknown[], beforeNode?: Node | null): Node[] => {
		const nodes: Node[] = [];
		for (const item of items) {
			if (item instanceof ctx.Node) {
				nodes.push(item);
				insertNode(item, beforeNode);
			} else if (
				typeof item === 'string' ||
				typeof item === 'number' ||
				typeof item === 'boolean'
			) {
				const textNode = ctx.document.createTextNode(String(item));
				nodes.push(textNode);
				insertNode(textNode, beforeNode);
			} else if (isIterable(item)) {
				const childNodes = mountNodes(Array.from(item as Iterable<unknown>), beforeNode);
				nodes.push(...childNodes);
			} else if (item != null) {
				const textNode = ctx.document.createTextNode(String(item));
				nodes.push(textNode);
				insertNode(textNode, beforeNode);
			}
		}
		return nodes;
	};

	// Determine if we need anchor
	const needsAnchor = isDocumentFragment || isIterableValue;
	const hadAnchor = bind._anchor !== null;

	// Handle anchor transition
	if (needsAnchor && !hadAnchor) {
		bind._anchor = ctx.document.createComment('knno-bind');
		insertNode(bind._anchor);
		bind._singleNode = null;
	} else if (!needsAnchor && hadAnchor) {
		if (bind._anchor && bind._anchor.parentNode === parent) {
			insertBefore = bind._anchor.nextSibling;
			parent.removeChild(bind._anchor);
		}
		bind._anchor = null;
	}

	// Mount based on value type
	if (isDocumentFragment) {
		const storedChildren = (value as any)._knnoChildren;
		if (storedChildren !== undefined) {
			const items = Array.isArray(storedChildren) ? storedChildren : [storedChildren];
			bind._domNodes = mountNodes(items, bind._anchor);
		} else {
			bind._domNodes = Array.from(value.childNodes);
			for (const node of bind._domNodes) {
				insertNode(node, bind._anchor);
			}
		}
	} else if (isSingleNode) {
		bind._domNodes = [value as Node];
		insertNode(value as Node);
		bind._singleNode = new WeakRef(value as Node);
	} else if (isIterableValue) {
		bind._domNodes = mountNodes(Array.from(value as Iterable<unknown>), bind._anchor);
		bind._singleNode = null;
	} else {
		// Primitive value
		const textNode = ctx.document.createTextNode(String(value));
		bind._domNodes = [textNode];
		insertNode(textNode);
		bind._singleNode = new WeakRef(textNode);
	}
}

let bindCounter = 0;

function createBind(render: () => unknown, bindId?: symbol): BindInternal {
	const id = bindId ?? Symbol(`bind-${bindCounter++}`);
	const signals = new Set<SignalGetter<any>>();

	const bindInstance: BindInternal = {
		id,
		parent: trackingTarget,
		children: new Set(),
		cleanups: new Set(),
		[_isBind]: true,
		_domParent: null,
		_anchor: null,
		_singleNode: null,
		_domNodes: null,
		_ctx: null,
		_signals: signals,
		_renderFn: render,
	};

	return bindInstance;
}

function mountBind(bind: BindInternal, parent: ParentNode): void {
	bind._domParent = parent;
	bind._ctx = getContext();
	if (bind.parent) {
		bind.parent.children.add(bind);
	}
	executeRun(bind);
}

function isBind(value: unknown): value is Bind {
	return typeof value === 'object' && value !== null && _isBind in value;
}

let effectCounter = 0;

function effect<T>(fn: () => T | (() => void)): () => void {
	const id = Symbol(`effect-${effectCounter++}`);
	const bindInstance = createBind(() => {
		const result = fn();
		if (typeof result === 'function') {
			bindInstance.cleanups.add(result as () => void);
		}
	}, id);
	if (trackingTarget) {
		trackingTarget.children.add(bindInstance);
	}
	executeRun(bindInstance, true);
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

export type { Bind, BindInternal, Signal, SignalGetter, SignalSetter };
export {
	_signalSubscribers,
	cleanupBindTree,
	createBind,
	effect,
	executeRun,
	getBindTree,
	getCurrentBind,
	getPendingCount,
	isBind,
	isIterable,
	isScheduled,
	isSignal,
	isSignalGetter,
	mountBind,
	popTracking,
	pushTracking,
	signal,
	subscribeSignal,
};
