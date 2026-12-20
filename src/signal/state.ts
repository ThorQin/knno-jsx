/* eslint-disable @typescript-eslint/no-explicit-any */
import type {
	ChangeDescriptor,
	KeyType,
	ProxySubscription,
	RenderCtx,
	SignalGetter,
	Subscription,
} from './types.js';

// ─── Execution Stack ─────────────────────────────────────────────────────────

/** Execution stack: the top is the currently executing/creating subscription */
export const executionStack: (Subscription | ProxySubscription | null)[] = [];

// ─── Signal Maps ─────────────────────────────────────────────────────────────

export const subscriptionMap: WeakMap<SignalGetter, Set<Subscription>> = new WeakMap();
export const keyedSubscriptionMap: WeakMap<
	SignalGetter,
	Map<KeyType, Set<Subscription>>
> = new WeakMap();

// ─── Root Render Context ─────────────────────────────────────────────────────

export type RootRenderContext = {
	subs: Set<Subscription>;
	refCleanups: (() => void)[];
};

const rootRenderCtxStack: (RootRenderContext | null)[] = [];
let rootRenderCtx: RootRenderContext | null = null;

// ─── Execution Queue ─────────────────────────────────────────────────────────

export const pendingQueue: Map<Subscription, (ChangeDescriptor | undefined)[]> = new Map();
export let scheduled = false;
export function _setScheduled(v: boolean): void {
	scheduled = v;
}

export let _onError:
	| ((error: unknown, info: { owner: Element | null; sub: Subscription }) => void)
	| null = null;

export function setOnError(
	handler: ((error: unknown, info: { owner: Element | null; sub: Subscription }) => void) | null,
): void {
	_onError = handler;
}

// ─── Subscription ────────────────────────────────────────────────────────────

export const EMPTY_NODES: Node[] = [];

export function subscribe(owner: Element | null, fn: (ctx?: RenderCtx) => unknown): Subscription {
	return {
		owner,
		fn,
		// Lazy: allocated on first signal read (getter at signal.ts). Subscriptions
		// that never read a signal (e.g. each() value-accessor labels) skip this Set.
		signals: null,
		parent: null,
		children: null,
		_domNodes: EMPTY_NODES,
		cleanup: undefined,
		level: executionStack.length,
	};
}

export function ensureChildren(sub: Subscription | ProxySubscription): Set<Subscription> {
	if (!sub.children) sub.children = new Set();
	return sub.children;
}

/** Type guard: is this a real Subscription (not a ProxySubscription)? */
export function isRealSub(sub: unknown): sub is Subscription {
	return (
		sub !== null && typeof sub === 'object' && 'owner' in sub && (sub as any).owner !== undefined
	);
}

export function linkParent(sub: Subscription): void {
	const parentSub = executionStack[executionStack.length - 2];
	if (parentSub === sub) {
		throw new Error(
			'[knno/jsx] parent === sub: a component must consume signals in its own scope.',
		);
	}
	if (parentSub && sub.parent === null) {
		if (isRealSub(parentSub)) {
			sub.parent = parentSub;
			ensureChildren(parentSub).add(sub);
		} else {
			// ProxySubscription: redirect children, don't set sub.parent
			parentSub.children?.add(sub);
		}
	}
}

// ─── Collection Helpers ──────────────────────────────────────────────────────

export function ensureSet<K extends object, V>(map: WeakMap<K, Set<V>>, key: K, value: V): Set<V> {
	let set = map.get(key);
	if (!set) {
		set = new Set();
		map.set(key, set);
	}
	set.add(value);
	return set;
}

export function ensureMapSet<K1 extends object, K2, V>(
	map: WeakMap<K1, Map<K2, Set<V>>>,
	externalKey: K1,
	internalKey: K2,
	value: V,
): Set<V> {
	let innerMap = map.get(externalKey);
	if (!innerMap) {
		innerMap = new Map();
		map.set(externalKey, innerMap);
	}
	let set = innerMap.get(internalKey);
	if (!set) {
		set = new Set();
		innerMap.set(internalKey, set);
	}
	set.add(value);
	return set;
}

// ─── Root Subscription Collection ─────────────────────────────────────────────

export function startRootCollection(): RootRenderContext {
	const ctx: RootRenderContext = { subs: new Set<Subscription>(), refCleanups: [] };
	rootRenderCtxStack.push(rootRenderCtx);
	rootRenderCtx = ctx;
	return ctx;
}

export function stopRootCollection(): void {
	rootRenderCtx = rootRenderCtxStack.pop() ?? null;
}

export function tryCollectRoot(sub: Subscription): void {
	if (sub.parent === null && rootRenderCtx) {
		rootRenderCtx.subs.add(sub);
	}
}

export function destroySubscriptions(rootSubs: Iterable<Subscription>): void {
	for (const sub of rootSubs) {
		destroySubscription(sub);
	}
}

// ─── Ref Cleanup Registration ────────────────────────────────────────────────

/** Register a ref cleanup function. Routes to the appropriate container based on execution stack top.
 * Must be called AFTER popTracking() (outside pushTracking(null) wrapper). */
export function registerRefCleanup(cleanup: () => void): void {
	const top = executionStack[executionStack.length - 1];
	if (top && isRealSub(top)) {
		// Inside a subscription fn → attach to that subscription
		(top.refCleanups ??= []).push(cleanup);
	} else if (top && !isRealSub(top)) {
		// ProxySubscription: each row rendering context
		const proxy = top as ProxySubscription;
		if (proxy.currentRow) {
			(proxy.currentRow.refCleanups ??= []).push(cleanup);
		} else {
			if (proxy.realSub) {
				(proxy.realSub.refCleanups ??= []).push(cleanup);
			}
		}
	} else {
		// Top-level render (no subscription) → current render context
		rootRenderCtx?.refCleanups.push(cleanup);
	}
}

// ─── Stack Helpers ───────────────────────────────────────────────────────────

export function pushTracking(sub: Subscription | null): void {
	if (sub !== null) {
		sub._executing = true;
	}
	executionStack.push(sub);
}

export function popTracking(): void {
	if (executionStack.length > 0) {
		const sub = executionStack.pop()!;
		if (sub !== null && isRealSub(sub)) {
			sub._executing = false;
		}
	}
}

// ─── Subscription Lifecycle ──────────────────────────────────────────────────

export function cleanupSubscription(sub: Subscription): void {
	if (sub.keys) {
		if (sub._keyedSignals) {
			for (const sig of sub._keyedSignals) {
				const keyedMap = keyedSubscriptionMap.get(sig);
				if (keyedMap) {
					for (const k of sub.keys) {
						const keySet = keyedMap.get(k);
						if (keySet) {
							keySet.delete(sub);
							if (keySet.size === 0) keyedMap.delete(k);
						}
					}
					if (keyedMap.size === 0) keyedSubscriptionMap.delete(sig);
				}
			}
		}
	}

	if (sub.signals) {
		for (const sig of sub.signals) {
			const subs = subscriptionMap.get(sig);
			if (subs) {
				subs.delete(sub);
				if (subs.size === 0) subscriptionMap.delete(sig);
			}
		}
		sub.signals.clear();
	}

	for (const fn of sub.refCleanups ?? []) fn();
	sub.refCleanups = undefined;

	sub.keys = undefined;
	sub._keyedSignals = undefined;
	sub._signalFilters = undefined;
}

export function getCurrentSub(): Subscription | undefined {
	const sub = executionStack[executionStack.length - 1];
	if (!sub) return undefined;
	return isRealSub(sub) ? sub : (sub as ProxySubscription).realSub;
}

export function cleanChildren(sub: Subscription, force: boolean = false): void {
	if (!sub.children) return;
	const toRemove: Subscription[] = [];
	for (const child of sub.children) {
		if (!force && child.keepAlive) continue;
		cleanChildren(child, force);
		cleanupSubscription(child);
		// 保留第 0 项（与父 _domNodes 共享引用，供 updateDOM 定位用）
		// 删除其余项（父 _domNodes 未跟踪，不清则残留 DOM 中）
		if (!force) {
			for (let i = 1; i < child._domNodes.length; i++) {
				child._domNodes[i].parentNode?.removeChild(child._domNodes[i]);
			}
		}
		child._domNodes = [];
		if (child.cleanup) {
			child.cleanup();
			child.cleanup = undefined;
		}
		pendingQueue.delete(child);
		child.parent = null;
		toRemove.push(child);
	}
	for (const child of toRemove) {
		sub.children!.delete(child);
	}
	if (sub.children.size === 0) sub.children = null;
}

export function destroySubscription(sub: Subscription): void {
	cleanChildren(sub, true);
	cleanupSubscription(sub);

	if (sub._keepAliveCache) {
		for (const cached of sub._keepAliveCache.values()) {
			destroySubscription(cached);
		}
		sub._keepAliveCache.clear();
	}

	if (sub.parent) {
		sub.parent.children?.delete(sub);
		sub.parent = null;
	}

	if (sub.cleanup) {
		sub.cleanup();
		sub.cleanup = undefined;
	}

	pendingQueue.delete(sub);
}

// ─── Queue Helpers ───────────────────────────────────────────────────────────

export function hasAncestorInQueue(sub: Subscription): boolean {
	let p = sub.parent;
	while (p) {
		if (pendingQueue.has(p)) return true;
		p = p.parent;
	}
	return false;
}

export function dedupQueue(sub: Subscription): boolean {
	if (sub.parent !== null && hasAncestorInQueue(sub)) return false;
	if (sub.children && sub.children.size > 0) {
		for (const [pendingSub] of pendingQueue) {
			if (isAncestorOf(sub, pendingSub)) pendingQueue.delete(pendingSub);
		}
	}
	return true;
}

export function isAncestorOf(ancestor: Subscription, child: Subscription): boolean {
	let p = child.parent;
	while (p) {
		if (p === ancestor) return true;
		p = p.parent;
	}
	return false;
}

// ─── Debug API ───────────────────────────────────────────────────────────────

export function getPendingCount(): number {
	return pendingQueue.size;
}

export function isScheduled(): boolean {
	return scheduled;
}
