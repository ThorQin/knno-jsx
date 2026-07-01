/* eslint-disable @typescript-eslint/no-explicit-any */
import { getWindowContext } from '@context';
import { appendAll, isIterable, isNode } from './utils.js';

/** Symbol used to store ref cleanup functions on DOM elements / component instances.
 * Cleanup is called when the element's owning subscription is destroyed. */
export const REF_CLEANUP = Symbol('refCleanup');

// ─── Types ───────────────────────────────────────────────────────────────────

/** Base type for change descriptors. Allows access to `changed.type` in filter functions.
 * For type-safe custom changes, use `signal<T, MyChange>()` and pass your own descriptor type. */
export type ChangeDescriptor = Record<string, unknown>;
/** Key type used for keyed subscriptions (O(1) lookup by key) */
export type KeyType = string | number;

/** Options for SignalSetter. Controls whether and how subscriptions are triggered.
 * @template C Change descriptor type for typed custom editors. Defaults to ChangeDescriptor. */
export type SignalSetterOptions<C = ChangeDescriptor> = {
	/** Change descriptor passed to subscribers (e.g. { type: 'update', index, item }) */
	changed?: C;
	/** Force trigger even if the value hasn't changed (same reference). Default: false */
	force?: boolean;
} & (
	| { key?: undefined; trigger?: 'all' | 'nonKeyed' }
	| { key: KeyType | (KeyType | undefined | null)[]; trigger?: 'all' | 'keyed' }
);

/** Options for SignalGetter. Controls how the subscription is linked to the signal. */
export type GetterOptions =
	| { key: KeyType | KeyType[] }
	| { filter: (changed: ChangeDescriptor | null) => boolean };

/**
 * Signal getter function. When called, it reads the current value and optionally creates a subscription.
 * @param options Subscribe with a keyed filter, or provide a custom filter function.
 *   - `{ key }`: Keyed subscription — only triggered when the setter specifies this key.
 *   - `{ filter }`: Custom filter — only triggered when the filter passes.
 *   - `undefined`: Standard broadcast subscription.
 */
export type SignalGetter<T = any> = {
	(options?: GetterOptions): T;
	/** Read the current value without creating a subscription (side-effect-free) */
	readonly value: T;
};
/**
 * Signal setter function. Updates the value and triggers subscriptions.
 * @param value New value
 * @param options
 *   - `changed`: Change descriptor passed to subscribers.
 *   - `force`: If true, trigger even if the value hasn't changed (same reference).
 *   - `key`: Only trigger keyed subscriptions matching this key.
 *   - `trigger`: Control which subscriptions fire ('all', 'keyed', 'nonKeyed').
 * @template C Change descriptor type for typed custom editors. Defaults to ChangeDescriptor.
 */
export type SignalSetter<T = any, C = ChangeDescriptor> = (value: T, options?: SignalSetterOptions<C>) => void;
/** A reactive signal: [getter, setter]. Created via signal(). */
export type Signal<T = any, C = ChangeDescriptor> = [SignalGetter<T>, SignalSetter<T, C>];

/** Context passed to subscription functions during execution */
export type RenderCtx = {
	/** The change that triggered this execution, or undefined for full re-evaluation */
	changed: ChangeDescriptor | undefined;
	/** The DOM element that owns this subscription's rendered output */
	owner: Element | null;
	/** Set to true in fn() to skip the framework's automatic DOM update */
	skipUpdateDOM: boolean;
};

// ─── Subscription ────────────────────────────────────────────────────────────

export type Subscription = {
	owner: Element | null;
	fn: (ctx?: RenderCtx) => unknown;
	signals: Set<SignalGetter>;
	parent: Subscription | null;
	children: Set<Subscription>;
	_domNodes: Node[];
	/** Cleanup function returned by effect(). Called when this subscription is destroyed. */
	cleanup: (() => void) | undefined;
	/** If true, this subscription manages its own DOM structure. cleanChildren/skipUpdateDOM logic is skipped. */
	skipUpdateDOM?: boolean;
	/** Key(s) for keyed subscriptions, registered via getter({ key }) */
	keys?: KeyType[];
	/** Filter function: changes that don't pass the filter won't be queued for execution */
	filter?: (changed: ChangeDescriptor | null) => boolean;
	/** Subscription level (executionStack.length at creation time). Used to order execution: parents before children. */
	level?: number;
	/** Context values set by `provide()` along the subscription chain. Used by the Context API. */
	_context?: Map<symbol, unknown>;
};

function subscribe(owner: Element | null, fn: (ctx?: RenderCtx) => unknown): Subscription {
	return {
		owner,
		fn,
		signals: new Set(),
		parent: null,
		children: null as unknown as Set<Subscription>,
		_domNodes: [],
		cleanup: undefined,
		level: executionStack.length,
	};
}

/** Ensure sub.children is initialized. Leaf subscriptions don't allocate a Set. */
function ensureChildren(sub: Subscription): Set<Subscription> {
	if (!sub.children) sub.children = new Set();
	return sub.children;
}

// ─── Global Stacks ───────────────────────────────────────────────────────────

/** Execution stack: the top is the currently executing/creating subscription */
const executionStack: Subscription[] = [];

// ─── Global Maps ─────────────────────────────────────────────────────────────

/**
 * Maps a signal getter to all its non-keyed subscriptions.
 * Uses WeakMap so entries are auto-cleaned when the signal is GC'd.
 */
const subscriptionMap: WeakMap<SignalGetter, Set<Subscription>> = new WeakMap();

/**
 * Maps a signal getter to key→subscriptions maps for O(1) keyed subscription lookup.
 */
const keyedSubscriptionMap: WeakMap<SignalGetter, Map<KeyType, Set<Subscription>>> = new WeakMap();

// ─── Root Subscription Collection ─────────────────────────────────────────────

/**
 * Root subscription collector: collects all parent===null subscriptions during render() execution.
 * Uses a stack to support nested render() calls.
 */
const rootSubStack: (Set<Subscription> | null)[] = [];
let rootSubCollector: Set<Subscription> | null = null;

/** Start collecting root subscriptions. Returns the collector set. */
export function startRootCollection(): Set<Subscription> {
	const collector = new Set<Subscription>();
	rootSubStack.push(rootSubCollector);
	rootSubCollector = collector;
	return collector;
}

/** Stop collecting root subscriptions and restore the previous collector. */
export function stopRootCollection(): void {
	rootSubCollector = rootSubStack.pop() ?? null;
}

/**
 * Destroy a set of root subscriptions: recursively clean children, disconnect signal bindings, run cleanup, and remove from the execution queue.
 * Used by the destroy closure returned from render().
 */
export function destroySubscriptions(rootSubs: Iterable<Subscription>): void {
	for (const sub of rootSubs) {
		cleanChildren(sub);
		cleanupSubscription(sub);
		if (sub.cleanup) {
			sub.cleanup();
			sub.cleanup = undefined;
		}
		if (sub.parent) {
			sub.parent.children?.delete(sub);
			sub.parent = null;
		}
		pendingQueue.delete(sub);
	}
}

// ─── Stack Helpers ───────────────────────────────────────────────────────────

/** Push a subscription onto the execution stack. Used when manually re-executing a subscription. */
export function pushTracking(sub: Subscription | null): void {
	if (sub !== null) {
		executionStack.push(sub);
	}
}

/** Pop the current subscription from the execution stack. */
export function popTracking(): void {
	if (executionStack.length > 0) {
		executionStack.pop();
	}
}

// ─── Collection Helpers ──────────────────────────────────────────────────────

/** Ensure the Set in WeakMap<K, Set<V>> exists, add the value, and return the Set */
function ensureSet<K extends object, V>(map: WeakMap<K, Set<V>>, key: K, value: V): Set<V> {
	let set = map.get(key);
	if (!set) {
		set = new Set();
		map.set(key, set);
	}
	set.add(value);
	return set;
}

/** Ensure the Map and Set in WeakMap<K1, Map<K2, Set<V>>> exist, add the value, and return the Set */
function ensureMapSet<K1 extends object, K2, V>(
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

/** Link the current subscription to its parent in the execution stack */
function linkParent(sub: Subscription): void {
	const parentSub = executionStack[executionStack.length - 2];
	if (parentSub && sub.parent === null) {
		sub.parent = parentSub;
		ensureChildren(parentSub).add(sub);
	}
}

/** Trigger all subscriptions in a WeakMap<K, Set<Subscription>> */
function triggerSubs<K extends object>(
	map: WeakMap<K, Set<Subscription>>,
	key: K,
	changed?: ChangeDescriptor,
): void {
	const subs = map.get(key);
	if (subs) {
		for (const sub of subs) {
			addToExecutionQueue(sub, changed);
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
				addToExecutionQueue(sub, changed);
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
				addToExecutionQueue(sub, changed);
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
		// 从执行栈取当前订阅，关联信号
		const currentSub = executionStack[executionStack.length - 1];
		if (currentSub) {
			currentSub.signals.add(getter);
			if (options && 'key' in options) {
				// Keyed 订阅：存入 keyedSubscriptionMap，实现 O(1) 查找
				const keys = Array.isArray(options.key) ? options.key : [options.key];
				currentSub.keys = keys;
				for (const k of keys) {
					ensureMapSet(keyedSubscriptionMap, getter, k, currentSub);
				}
				linkParent(currentSub);
			} else {
				// 标准广播订阅
				currentSub.filter = options?.filter;
				ensureSet(subscriptionMap, getter, currentSub);
				linkParent(currentSub);
			}
		}

		return value;
	}) as SignalGetter<T>;

	// 无副作用获取当前值，不创建订阅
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

		if (key) {
			// Keyed 触发：O(1) 查找
			if (Array.isArray(key)) {
				for (const k of key) {
					if (k !== undefined && k !== null)
						triggerKeyedSubs(keyedSubscriptionMap, getter, k, changed);
				}
			} else {
				triggerKeyedSubs(keyedSubscriptionMap, getter, key, changed);
			}
			// 默认也触发 non-keyed（除非 trigger === 'keyed'）
			if (trigger !== 'keyed') {
				triggerSubs(subscriptionMap, getter, changed);
			}
		} else if (trigger === 'nonKeyed') {
			// 只触发 non-keyed
			triggerSubs(subscriptionMap, getter, changed);
		} else {
			// 全量触发：non-keyed + 所有 keyed
			triggerSubs(subscriptionMap, getter, changed);
			triggerAllKeyedSubs(keyedSubscriptionMap, getter, changed);
		}
	};

	return [getter, setter] as S;
}

// ─── Execution Queue ─────────────────────────────────────────────────────────

const pendingQueue: Map<Subscription, (ChangeDescriptor | undefined)[]> = new Map();
let scheduled = false;

function hasAncestorInQueue(sub: Subscription): boolean {
	let p = sub.parent;
	while (p) {
		if (pendingQueue.has(p)) return true;
		p = p.parent;
	}
	return false;
}

function dedupQueue(sub: Subscription): boolean {
	if (sub.parent !== null && hasAncestorInQueue(sub)) return false;
	if (sub.children && sub.children.size > 0) {
		for (const [pendingSub] of pendingQueue) {
			if (isAncestorOf(sub, pendingSub)) pendingQueue.delete(pendingSub);
		}
	}
	return true;
}

function addToExecutionQueue(sub: Subscription, changed?: ChangeDescriptor): void {
	// 过滤订阅检查：不通过 filter 的变更不入执行队列
	if (sub.filter) {
		// 传入 changed，如果是 undefined 则传 null 给 filter（表示全量更新）
		if (!sub.filter(changed ?? null)) return;
	}

	// 防止自循环：如果订阅正在执行中（在 executionStack 中），跳过重新入队
	if (executionStack.includes(sub)) return;

	if (changed === undefined) {
		// 全量替换：清空历史，只保留 undefined，同时剔除子订阅
		if (!dedupQueue(sub)) return;
		pendingQueue.set(sub, [undefined]);
	} else {
		// 增量更新：检查已有队列
		const existing = pendingQueue.get(sub);
		if (existing) {
			if (existing.includes(undefined)) return;
			existing.push(changed);
			return;
		}
		if (!dedupQueue(sub)) return;
		pendingQueue.set(sub, [changed]);
	}

	// 统一调度
	if (!scheduled) {
		scheduled = true;
		queueMicrotask(flushExecutionQueue);
	}
}

function isAncestorOf(ancestor: Subscription, child: Subscription): boolean {
	let p = child.parent;
	while (p) {
		if (p === ancestor) return true;
		p = p.parent;
	}
	return false;
}

/** Flush all pending subscription executions. Sorted by level (parents before children).
 * Uses a while loop so subscriptions queued during execution (e.g., setOutlet inside an effect)
 * are also processed in the same flush cycle. */
export function flushExecutionQueue(): void {
	scheduled = false;
	while (pendingQueue.size > 0) {
		const entries = [...pendingQueue.entries()].sort((a, b) => (a[0].level ?? 0) - (b[0].level ?? 0));
		pendingQueue.clear();
		for (const [sub, changes] of entries) {
			for (const changed of changes) {
				try {
					executeSubscription(sub, changed);
				} catch (e) {
					if (_onError) {
						_onError(e, { owner: sub.owner, sub });
					} else {
						console.error('[knno-jsx] Subscription execution error:', e, { owner: sub.owner?.tagName });
					}
				}
			}
		}
	}
}

// ─── Subscription Execution ──────────────────────────────────────────────────

function executeSubscription(sub: Subscription, changed?: ChangeDescriptor): void {
	// 1. 递归清理子订阅（skipUpdateDOM 的订阅不清理子订阅，由自己维护）
	if (!sub.skipUpdateDOM) {
		cleanChildren(sub);
	}

	// 2. 清理自身关联
	cleanupSubscription(sub);

	// 3. 构造 ctx 并重新执行 fn
	const ctx: RenderCtx = {
		changed,
		owner: sub.owner,
		skipUpdateDOM: false,
	};

	executionStack.push(sub);
	let result: unknown;
	try {
		result = sub.fn(ctx);
	} finally {
		executionStack.pop();
	}

	// 4. DOM 更新
	if (ctx.skipUpdateDOM) {
		// fn 自己管理了 DOM，需要同步 sub._domNodes 以便后续切换回非 skipUpdateDOM 时能正确操作
		if (Array.isArray(result)) {
			sub._domNodes = result;
		} else if (isNode(result)) {
			sub._domNodes = [result];
		} else {
			sub._domNodes = [];
		}
	} else if (sub._domNodes.length > 0) {
		updateDOM(sub, result);
	}

	// 5. 保存 skipUpdateDOM 状态，供下次执行时判断是否清理子订阅
	sub.skipUpdateDOM = ctx.skipUpdateDOM;
}

/**
 * Clean up a subscription's signal bindings (subscriptionMap, keyedSubscriptionMap).
 * Note: keyedSubscriptionMap must be cleaned before signals.clear().
 */
function cleanupSubscription(sub: Subscription): void {
	// 清理 keyedSubscriptionMap 关联（需要在 signals.clear() 之前）
	if (sub.keys) {
		for (const sig of sub.signals) {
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

	// 清理 subscriptionMap 关联
	for (const sig of sub.signals) {
		const subs = subscriptionMap.get(sig);
		if (subs) {
			subs.delete(sub);
			if (subs.size === 0) subscriptionMap.delete(sig);
		}
	}
	sub.signals.clear();

	// 清理 ref 清理函数（存在 sub 负责的 DOM 节点上）
	for (const node of sub._domNodes) {
		const cleanup = (node as any)[REF_CLEANUP];
		if (cleanup) {
			cleanup();
			(node as any)[REF_CLEANUP] = undefined;
		}
	}

	// 清理 filter
	sub.filter = undefined;
}

/** Get the currently executing subscription from the top of the execution stack */
export function getCurrentSub(): Subscription | undefined {
	return executionStack[executionStack.length - 1];
}

/**
 * Recursively clean all children of a subscription:
 * disconnect signal bindings, clear children sets, remove from pending queue.
 * Leaves parent subscriptions intact — only children are destroyed.
 */
function cleanChildren(sub: Subscription): void {
	if (!sub.children) return;
	for (const child of sub.children) {
		cleanupSubscription(child);
		cleanChildren(child);
		pendingQueue.delete(child);
		child.parent = null;
	}
	sub.children.clear();
}

/**
 * Destroy a single subscription: clean children, disconnect signal bindings, run cleanup, remove from execution queue.
 */
export function destroySubscription(sub: Subscription): void {
	cleanChildren(sub);
	cleanupSubscription(sub);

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

// ─── DOM Update ──────────────────────────────────────────────────────────────

/**
 * Update the DOM nodes owned by a subscription.
 * Handles text node fast path, null→comment anchors, single/multiple node replacement.
 */
export function updateDOM(sub: Subscription, value: unknown): void {
	const ctx = getWindowContext();
	if (!ctx) return;

	const parent = sub.owner!;

	// 快路径：简单文本值直接更新已存在的文本节点，避免创建新 Text + replaceWith
	if (
		(typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') &&
		sub._domNodes.length === 1 &&
		sub._domNodes[0].nodeType === Node.TEXT_NODE &&
		sub._domNodes[0].parentNode  // ← 确保节点仍在文档中
	) {
		sub._domNodes[0].nodeValue = String(value);
		return;
	}

	// 检查旧节点是否还在文档中
	if (sub._domNodes.length > 0) {
		const firstNode = sub._domNodes[0];
		// Defensive check: In normal flow, subscriptions are cleaned up via destroy().
		// This guard prevents errors if DOM nodes are manually removed outside the framework lifecycle.
		// Note: This does NOT auto-unsubscribe; it only prevents runtime crashes.
		if (!firstNode.parentNode) {
			sub._domNodes = [];  // ← 清理引用，避免后续持续命中快速路径修改游离节点
			return;
		}
	}

	// 删除旧节点（保留第一个节点用于 replaceWith）
	if (sub._domNodes.length > 1) {
		for (let i = sub._domNodes.length - 1; i >= 1; i--) {
			sub._domNodes[i].parentNode?.removeChild(sub._domNodes[i]);
		}
	}

	// 处理空值 → 注释锚点占位
	if (value === null || value === undefined) {
		const anchor = ctx.document.createComment('knno');
		if (sub._domNodes.length > 0) {
			syncReplace(sub, sub._domNodes[0] as ChildNode, anchor);
		} else {
			parent.appendChild(anchor);
		}
		sub._domNodes = [anchor];
		return;
	}

	// 创建新节点
	const newNodes = valueToNodes(value, ctx);

	if (newNodes.length === 0) {
		const anchor = ctx.document.createComment('knno');
		if (sub._domNodes.length > 0) {
			syncReplace(sub, sub._domNodes[0] as ChildNode, anchor);
		} else {
			parent.appendChild(anchor);
		}
		sub._domNodes = [anchor];
	} else if (newNodes.length === 1) {
		if (sub._domNodes.length > 0) {
			syncReplace(sub, sub._domNodes[0] as ChildNode, newNodes[0]);
		} else {
			parent.appendChild(newNodes[0]);
		}
		sub._domNodes = [newNodes[0]];
	} else {
		if (sub._domNodes.length > 0) {
			syncReplace(sub, sub._domNodes[0] as ChildNode, newNodes[0]);
			let refNode = newNodes[0] as ChildNode;
			for (let i = 1; i < newNodes.length; i++) {
				refNode.after(newNodes[i]);
				refNode = newNodes[i] as ChildNode;
			}
		} else {
			for (const node of newNodes) {
				parent.appendChild(node);
			}
		}
		sub._domNodes = newNodes;
	}
}

/**
 * Replace oldNode with newNode and sync the change up the subscription chain.
 * Fixes the issue where an inner track() replaces a COMMENT anchor with a real element,
 * but parent subscriptions' _domNodes arrays still reference the old COMMENT node,
 * causing the new element to be missed during cleanup on route change.
 */
function syncReplace(sub: Subscription, oldNode: ChildNode, newNode: Node): void {
	oldNode.replaceWith(newNode);
	// Sync parent subscriptions' _domNodes so they track the new node
	let parent = sub.parent;
	while (parent) {
		const idx = parent._domNodes.indexOf(oldNode);
		if (idx !== -1) parent._domNodes[idx] = newNode;
		parent = parent.parent;
	}
}

function valueToNodes(value: unknown, ctx: ReturnType<typeof getWindowContext>): Node[] {
	if (value == null || value === undefined) {
		return [];
	}

	if (isNode(value)) {
		if (value.nodeType === 11) {
			return Array.from((value as DocumentFragment).childNodes);
		}
		return [value as Node];
	}

	if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
		return [ctx.document.createTextNode(String(value))];
	}

	if (isIterable(value)) {
		const nodes: Node[] = [];
		for (const item of value as Iterable<unknown>) {
			nodes.push(...valueToNodes(item, ctx));
		}
		return nodes;
	}

	// Functions — evaluate inside a reactive context.
	// Use appendAll with a temp fragment to get the correct reactive context
	// for JSX components that need provide() or other context APIs.
	if (typeof value === 'function') {
		const frag = ctx.document.createDocumentFragment();
		appendAll(frag, value);
		return Array.from(frag.childNodes);
	}

	return [ctx.document.createTextNode(String(value))];
}

// ─── Internal: Create and Initialize Subscription ────────────────────────────────
/**
 * Create and execute a subscription bound to a DOM element.
 * Used internally by JSX runtime to handle reactive expressions (function children/attributes).
 * @param owner The DOM element that owns this subscription
 * @param fn The reactive function to execute
 * @returns [subscription, first result, skipUpdateDOM]
 */
export function track(
	owner: Element,
	fn: (ctx?: RenderCtx) => unknown,
): [Subscription, unknown, boolean] {
	const sub = subscribe(owner, fn);
	const ctx: RenderCtx = {
		changed: undefined,
		owner,
		skipUpdateDOM: false,
	};
	executionStack.push(sub);
	let result: unknown;
	try {
		result = sub.fn(ctx);
	} finally {
		executionStack.pop();
	}
	if (typeof result === 'function') {
		sub.cleanup = result as () => void;
	}
	// 收集根订阅：parent === null 说明是 render 直接创建的顶层订阅
	if (sub.parent === null && rootSubCollector) {
		rootSubCollector.add(sub);
	}
	return [sub, result, ctx.skipUpdateDOM];
}

// ─── derived ──────────────────────────────────────────────────────────────────

/**
 * Create a derived signal: a read-only signal that automatically tracks its dependencies.
 * The getter re-evaluates whenever any dependency changes.
 * @param fn A pure function that computes the derived value
 */
export function derived<T>(fn: () => T): SignalGetter<T> {
	const [get, set] = signal(fn());
	effect(() => set(fn()));
	return get;
}

/**
 * Global error handler for subscription execution errors.
 * When set, overrides the default console.error behavior.
 */
let _onError: ((error: unknown, info: { owner: Element | null; sub: Subscription }) => void) | null = null;

export function onError(handler: typeof _onError): void {
	_onError = handler;
}

// ─── effect ──────────────────────────────────────────────────────────────────

/**
 * Create an effect: a subscription that re-runs when its dependencies change.
 * If fn returns a function, it's treated as a cleanup function (called before re-run or on destroy).
 * @param fn The side-effect function. Can return a cleanup function.
 */
export function effect<T>(fn: () => T | (() => void)): void {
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

	executionStack.push(sub);
	sub.fn();
	executionStack.pop();

	// 收集根订阅：parent === null 说明是 render 直接创建的顶层 effect
	if (sub.parent === null && rootSubCollector) {
		rootSubCollector.add(sub);
	}
}

// ─── Debug API ───────────────────────────────────────────────────────────────

/** Get the number of pending subscription executions (for debugging) */
export function getPendingCount(): number {
	return pendingQueue.size;
}

/** Check if a microtask flush is scheduled (for debugging) */
export function isScheduled(): boolean {
	return scheduled;
}

/**
 * Get a human-readable tree of a subscription and its children (for debugging).
 * @param sub Root subscription to inspect
 */
export function getSubscriptionTree(sub: Subscription): object {
	return {
		owner: sub.owner?.tagName,
		signals: sub.signals.size,
		children: sub.children ? [...sub.children].map(getSubscriptionTree) : [],
	};
}
