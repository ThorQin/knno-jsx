import { executeSubscription } from './execution.js';
import {
	_onError,
	_setScheduled,
	cleanChildren,
	cleanupSubscription,
	dedupQueue,
	destroySubscription,
	ensureMapSet,
	ensureSet,
	executionStack,
	getCurrentSub,
	keyedSubscriptionMap,
	linkParent,
	pendingQueue,
	popTracking,
	pushTracking,
	registerRefCleanup,
	scheduled,
	setOnError,
	subscribe,
	subscriptionMap,
	tryCollectRoot,
} from './state.js';
import type {
	ChangeDescriptor,
	GetterOptions,
	RenderCtx,
	Signal,
	SignalGetter,
	SignalSetter,
	SignalSetterOptions,
	Subscription,
} from './types.js';

export { executeSubscription, updateDOM } from './execution.js';
// ---- Re-exports for index.ts (types + state) -------------------------------
export {
	cleanChildren,
	destroySubscription,
	destroySubscriptions,
	executionStack,
	getCurrentSub,
	getPendingCount,
	isScheduled,
	popTracking,
	pushTracking,
	registerRefCleanup,
	startRootCollection,
	stopRootCollection,
} from './state.js';

export type {
	ChangeDescriptor,
	GetterOptions,
	KeyType,
	RenderCtx,
	Signal,
	SignalGetter,
	SignalSetter,
	SignalSetterOptions,
	Subscription,
} from './types.js';

// ─── Trigger Helpers ─────────────────────────────────────────────────────────

/** Trigger all subscriptions in a WeakMap<K, Set<Subscription>> */
function triggerSubs<K extends object>(
	map: WeakMap<K, Set<Subscription>>,
	key: K,
	changed?: ChangeDescriptor,
): void {
	const subs = map.get(key);
	if (subs) {
		for (const sub of subs) {
			addToExecutionQueue(sub, changed, key as unknown as SignalGetter);
		}
	}
}

/** Trigger subscriptions for a specific key in a WeakMap<K1, Map<K2, Set<Subscription>>> */
function triggerKeyedSubs<K1 extends object, K2>(
	map: WeakMap<K1, Map<K2, Set<Subscription>>>,
	externalKey: K1,
	internalKey: K2,
	changed?: ChangeDescriptor,
): void {
	const innerMap = map.get(externalKey);
	if (innerMap) {
		const subs = innerMap.get(internalKey);
		if (subs) {
			for (const sub of subs) {
				addToExecutionQueue(sub, changed, externalKey as unknown as SignalGetter);
			}
		}
	}
}

/** Trigger all keyed subscriptions in a WeakMap<K1, Map<K2, Set<Subscription>>> */
function triggerAllKeyedSubs<K1 extends object, K2>(
	map: WeakMap<K1, Map<K2, Set<Subscription>>>,
	externalKey: K1,
	changed?: ChangeDescriptor,
): void {
	const innerMap = map.get(externalKey);
	if (innerMap) {
		for (const subs of innerMap.values()) {
			for (const sub of subs) {
				addToExecutionQueue(sub, changed, externalKey as unknown as SignalGetter);
			}
		}
	}
}

// ─── Signal ──────────────────────────────────────────────────────────────────

/**
 * Create a reactive signal: a [getter, setter] pair.
 * The getter reads the current value and optionally creates a subscription.
 * The setter updates the value and triggers all affected subscriptions.
 * @param initialValue Initial value
 * @template C Change descriptor type for typed custom editors. Defaults to ChangeDescriptor.
 */
export function signal<T, C = ChangeDescriptor>(initialValue: T): Signal<T, C> {
	type S = Signal<T, C>;
	let value = initialValue;

	const getter: SignalGetter<T> = ((options?: GetterOptions) => {
		const currentSub = getCurrentSub();
		if (currentSub) {
			if (!currentSub.signals) currentSub.signals = new Set();
			currentSub.signals.add(getter);
			if (options && 'key' in options) {
				// Fast path: single key avoids allocating a temporary array and a keys[]
				// array per subscription (hot on keyed each() rows).
				const rawKey = options.key;
				if (Array.isArray(rawKey)) {
					if (!currentSub.keys) currentSub.keys = [];
					for (const k of rawKey) {
						if (!currentSub.keys.includes(k)) currentSub.keys.push(k);
						ensureMapSet(keyedSubscriptionMap, getter, k, currentSub);
					}
				} else {
					if (!currentSub.keys) currentSub.keys = [rawKey];
					else if (!currentSub.keys.includes(rawKey)) currentSub.keys.push(rawKey);
					ensureMapSet(keyedSubscriptionMap, getter, rawKey, currentSub);
				}
				if (!currentSub._keyedSignals) currentSub._keyedSignals = new Set();
				currentSub._keyedSignals.add(getter);
				linkParent(currentSub);
			} else {
				const filterFn = options?.filter;
				if (filterFn) {
					if (!currentSub._signalFilters) currentSub._signalFilters = new Map();
					currentSub._signalFilters.set(getter, filterFn);
				}
				ensureSet(subscriptionMap, getter, currentSub);
				linkParent(currentSub);
			}
		}
		return value;
	}) as SignalGetter<T>;

	Object.defineProperty(getter, 'value', {
		get() {
			return value;
		},
	});

	const setter: SignalSetter<T> = (newValue: T, options?: SignalSetterOptions) => {
		const { changed, force } = options ?? {};
		if (!force && Object.is(value, newValue)) return;
		value = newValue;

		const key = 'key' in (options ?? {}) ? (options as any).key : undefined;
		const trigger = (options as any)?.trigger;

		if (key !== undefined && key !== null) {
			if (Array.isArray(key)) {
				for (const k of key) {
					if (k !== undefined && k !== null)
						triggerKeyedSubs(keyedSubscriptionMap, getter, k, changed);
				}
			} else {
				triggerKeyedSubs(keyedSubscriptionMap, getter, key, changed);
			}
			if (trigger !== 'keyed') {
				triggerSubs(subscriptionMap, getter, changed);
			}
		} else if (trigger === 'nonKeyed') {
			triggerSubs(subscriptionMap, getter, changed);
		} else {
			triggerSubs(subscriptionMap, getter, changed);
			triggerAllKeyedSubs(keyedSubscriptionMap, getter, changed);
		}
	};

	return [getter, setter] as S;
}

// ─── Execution Queue ─────────────────────────────────────────────────────────

function addToExecutionQueue(
	sub: Subscription,
	changed?: ChangeDescriptor,
	sig?: SignalGetter,
): void {
	if (sig && sub._signalFilters) {
		const sigFilter = sub._signalFilters.get(sig);
		if (sigFilter && !sigFilter(changed ?? null)) return;
	}
	if (sub._executing) return;

	if (changed === undefined) {
		if (!dedupQueue(sub)) return;
		pendingQueue.set(sub, [undefined]);
	} else {
		const existing = pendingQueue.get(sub);
		if (existing) {
			if (existing.includes(undefined)) return;
			existing.push(changed);
			return;
		}
		if (!dedupQueue(sub)) return;
		pendingQueue.set(sub, [changed]);
	}

	if (!scheduled) {
		_setScheduled(true);
		queueMicrotask(flushExecutionQueue);
	}
}

/** Flush all pending subscription executions. */
export function flushExecutionQueue(): void {
	_setScheduled(false);
	while (pendingQueue.size > 0) {
		const entries = [...pendingQueue.entries()].sort(
			(a, b) => (a[0].level ?? 0) - (b[0].level ?? 0),
		);
		pendingQueue.clear();
		for (const [sub, changes] of entries) {
			for (const changed of changes) {
				try {
					executeSubscription(sub, changed);
				} catch (e) {
					if (_onError) {
						_onError(e, { owner: sub.owner, sub });
					} else {
						console.error('[knno-jsx] Subscription execution error:', e, {
							owner: sub.owner?.tagName,
						});
					}
				}
			}
		}
	}
}

// ─── Subscription Execution ──────────────────────────────────────────────────

// ─── Track ───────────────────────────────────────────────────────────────────

/**
 * Create and execute a subscription bound to a DOM element.
 */
export function track(
	owner: Element,
	fn: (ctx: RenderCtx) => unknown,
	key?: string,
): [Subscription, unknown, boolean] {
	const cacheKey = key;
	const parent = getCurrentSub();
	if (cacheKey !== undefined && parent?._keepAliveCache) {
		const cached = parent._keepAliveCache.get(cacheKey);
		if (cached) {
			if (!cached.skipUpdateDOM) cleanChildren(cached);
			cleanupSubscription(cached);
			cached._domNodes = [];
			const ctx: RenderCtx = { changed: undefined, owner, skipUpdateDOM: false };
			pushTracking(cached);
			let result: unknown;
			try {
				result = cached.fn(ctx);
			} finally {
				popTracking();
			}
			if (typeof result === 'function' && ctx.skipUpdateDOM) {
				if (cached.cleanup) {
					cached.cleanup();
					cached.cleanup = undefined;
				}
				cached.cleanup = result as () => void;
			}
			cached.owner = owner;
			cached.level = executionStack.length;
			cached.skipUpdateDOM = ctx.skipUpdateDOM;
			return [cached, result, false];
		}
	}

	// track always passes ctx; subscribe accepts optional ctx for effect() compatibility
	const sub = subscribe(owner, fn as (ctx?: RenderCtx) => unknown);
	const ctx: RenderCtx = {
		changed: undefined,
		owner,
		skipUpdateDOM: false,
	};
	pushTracking(sub);
	linkParent(sub);
	let result: unknown;
	try {
		result = sub.fn(ctx);
	} finally {
		popTracking();
	}
	if (typeof result === 'function' && ctx.skipUpdateDOM) {
		sub.cleanup = result as () => void;
	}
	tryCollectRoot(sub);
	sub.skipUpdateDOM = ctx.skipUpdateDOM;
	if (sub.keepAlive && key !== undefined && parent) {
		if (!parent._keepAliveCache) parent._keepAliveCache = new Map();
		parent._keepAliveCache.set(key, sub);
	} else if (sub.keepAlive && key === undefined && typeof console !== 'undefined') {
		console.warn(
			'[knno] keepAlive requires a key (use keepAlive(key, fn) helper). ' +
				'The subscription will NOT survive parent re-renders.',
		);
	}
	return [sub, result, false];
}

// ─── derived ─────────────────────────────────────────────────────────────────

export function derived<T>(fn: () => T): SignalGetter<T> {
	const [get, set] = signal(fn());
	effect(() => set(fn()));
	return get;
}

// ─── keepAlive ───────────────────────────────────────────────────────────────

export function keepAlive<T>(key: string, render: (ctx: RenderCtx) => T): () => unknown {
	const fn = (ctx: RenderCtx) => {
		const sub = getCurrentSub();
		if (sub) sub.keepAlive = true;
		return render(ctx);
	};
	(fn as any)._key = key;
	return fn as unknown as () => unknown;
}

// ─── onError ─────────────────────────────────────────────────────────────────

export function onError(handler: typeof _onError): void {
	setOnError(handler);
}

// ─── effect ──────────────────────────────────────────────────────────────────

export function effect<T>(fn: () => T | (() => void)): () => void {
	const sub = subscribe(null, () => {
		if (sub.cleanup) {
			sub.cleanup();
			sub.cleanup = undefined;
		}
		const result = fn();
		if (typeof result === 'function') {
			sub.cleanup = result as () => void;
		}
	});

	pushTracking(sub);
	linkParent(sub);
	try {
		sub.fn(undefined as unknown as RenderCtx);
	} finally {
		popTracking();
	}

	tryCollectRoot(sub);
	return () => destroySubscription(sub);
}

// ─── Debug API ───────────────────────────────────────────────────────────────

export function getSubscriptionTree(sub: Subscription): object {
	return {
		owner: sub.owner?.tagName,
		signals: sub.signals?.size ?? 0,
		children: sub.children ? [...sub.children].map(getSubscriptionTree) : [],
	};
}
