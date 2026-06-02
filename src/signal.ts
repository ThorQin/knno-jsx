/* eslint-disable @typescript-eslint/no-explicit-any */
import { getContext } from '@context';
import { isIterable, isNode } from './utils.js';

// ─── Types ───────────────────────────────────────────────────────────────────

export type ChangeDescriptor = unknown;
export type KeyType = string | number;

export type SignalSetterOptions = {
	changed?: ChangeDescriptor;
	force?: boolean;
	itemRef?: object;
	key?: KeyType | (KeyType | undefined | null)[];
};

export type GetterOptions =
	| { itemRef: object; key: KeyType }
	| { key: KeyType } // 新增：普通 keyed 订阅
	| { filter: (changed: ChangeDescriptor) => boolean };

export type SignalGetter<T = any> = {
	(options?: GetterOptions): T;
	/** 无副作用获取当前值，不创建订阅 */
	readonly value: T;
};
export type SignalSetter<T = any> = (value: T, options?: SignalSetterOptions) => void;
export type Signal<T = any> = [SignalGetter<T>, SignalSetter<T>];

export type RenderCtx = {
	changed: ChangeDescriptor | undefined;
	owner: Element;
	skipUpdateDOM: boolean;
};

// ─── Subscription ────────────────────────────────────────────────────────────

export type Subscription = {
	owner: Element;
	fn: (ctx?: RenderCtx) => unknown;
	signals: Set<SignalGetter>;
	parent: Subscription | null;
	children: Set<Subscription>;
	_domNodes: Node[];
	/** effect fn 返回的清理函数，destroy 时需要调用 */
	cleanup: (() => void) | undefined;
	/** 对象引用，用于字段级精准分发 */
	itemRef?: object;
	/** 标记订阅是否自己管理 DOM 结构 */
	skipUpdateDOM?: boolean;
	/** 字段名，配合 itemRef 使用 */
	fieldKey?: KeyType;
	/** 过滤函数，用于过滤订阅 —— 不通过 filter 检查的变更不入执行队列 */
	filter?: (changed: ChangeDescriptor) => boolean;
};

function subscribe(owner: Element, fn: (ctx?: RenderCtx) => unknown): Subscription {
	return {
		owner,
		fn,
		signals: new Set(),
		parent: null,
		children: new Set(),
		_domNodes: [],
		cleanup: undefined,
	};
}

// ─── Global Stacks ───────────────────────────────────────────────────────────

/** 作用域主体栈：栈尾即当前 owner（DOM 元素） */
const ownerStack: Element[] = [];

/** 订阅函数执行栈：栈尾即当前正在创建/执行的订阅对象 */
const executionStack: Subscription[] = [];

// ─── Global Maps ─────────────────────────────────────────────────────────────

/**
 * 以 owner（DOM 元素）为键，值是该元素下关联的订阅列表
 * WeakMap 使得 owner 被 GC 后条目自动清除
 */
const scopeMap: WeakMap<Element, Set<SignalGetter>> = new WeakMap();

/**
 * 以 owner 为键，直接存储订阅对象（用于字段级订阅的独立管理）
 * WeakMap 使得 owner 被 GC 后条目自动清除
 */
const ownerSubscriptionMap: WeakMap<Element, Set<Subscription>> = new WeakMap();

/**
 * 以信号 getter 为键，值是该信号触发的订阅对象集合池
 * WeakMap 使得信号被 GC 后条目自动清除
 */
const subscriptionMap: WeakMap<SignalGetter, Set<Subscription>> = new WeakMap();

/**
 * 以对象引用为键，存储字段级订阅
 * WeakMap 使得对象被 GC 后条目自动清除
 */
const itemRefKeyedMap: WeakMap<object, Map<KeyType, Set<Subscription>>> = new WeakMap();

/**
 * 以信号 getter 为键，值是按 key 分组的订阅对象集合池
 * 用于普通信号的 keyed 订阅（无 itemRef），实现 O(1) 查找
 */
const keyedSubscriptionMap: WeakMap<SignalGetter, Map<KeyType, Set<Subscription>>> = new WeakMap();

// ─── Stack Helpers ───────────────────────────────────────────────────────────

export function pushOwner(owner: Element): void {
	ownerStack.push(owner);
	if (!scopeMap.has(owner)) {
		scopeMap.set(owner, new Set());
	}
}

export function popOwner(): void {
	ownerStack.pop();
}

export function pushTracking(sub: Subscription | null): void {
	if (sub !== null) {
		executionStack.push(sub);
	}
}

export function popTracking(): void {
	if (executionStack.length > 0) {
		executionStack.pop();
	}
}

// ─── Collection Helpers ──────────────────────────────────────────────────────

/** 确保 WeakMap<K, Set<V>> 中的 Set 存在并添加值，返回该 Set */
function ensureSet<K extends object, V>(map: WeakMap<K, Set<V>>, key: K, value: V): Set<V> {
	let set = map.get(key);
	if (!set) {
		set = new Set();
		map.set(key, set);
	}
	set.add(value);
	return set;
}

/** 确保 WeakMap<K1, Map<K2, Set<V>>> 中的 Map 和 Set 存在并添加值，返回该 Set */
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

/** 建立当前订阅与执行栈中父订阅的父子关系 */
function linkParent(sub: Subscription): void {
	const parentSub = executionStack[executionStack.length - 2];
	if (parentSub && sub.parent === null) {
		sub.parent = parentSub;
		parentSub.children.add(sub);
	}
}

/** 触发 WeakMap<K, Set<Subscription>> 中的所有订阅 */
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

/** 触发 WeakMap<K1, Map<K2, Set<Subscription>>> 中指定 key 的订阅 */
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

/** 触发 WeakMap<K1, Map<K2, Set<Subscription>>> 中所有 key 的订阅 */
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

type EditorFactory<T> = {
	[key in string]: (value: T, ...args: any[]) => [T, ChangeDescriptor, ...any[]];
};
type Tail<T extends any[]> = T extends [any, ...infer U] ? U : [];

type Editor<T, F extends EditorFactory<T>> = {
	[K in keyof F]: (...args: Tail<Parameters<F[K]>>) => void;
};

// 有 options（优先匹配，因为第二个参数区分度高）
export function signal<T, F extends EditorFactory<T>>(
	initialValue: T,
	editorFactory: F,
): [SignalGetter<T>, SignalSetter<T>, Editor<T, F>];

// 无 options（默认情况）
export function signal<T>(initialValue: T): Signal<T>;

// 实现
export function signal<T, O extends EditorFactory<T>>(initialValue: T, editorFactory?: O) {
	let value = initialValue;

	const getter: SignalGetter<T> = ((options?: GetterOptions) => {
		// 从执行栈取当前订阅，关联信号
		const currentSub = executionStack[executionStack.length - 1];
		if (currentSub) {
			currentSub.signals.add(getter);
			if (options && 'itemRef' in options) {
				// itemRef 绑定的字段级订阅（精准分发）
				currentSub.itemRef = options.itemRef;
				currentSub.fieldKey = options.key;
				ensureMapSet(itemRefKeyedMap, options.itemRef, options.key, currentSub);
				// 字段级订阅不建立父子关系，避免 cleanChildren 清理
				// 但需要独立注册到 ownerSubscriptionMap 以便 destroy 时清理
				ensureSet(ownerSubscriptionMap, currentSub.owner, currentSub);
			} else if (options && 'key' in options) {
				// Keyed 订阅：存入 keyedSubscriptionMap，实现 O(1) 查找
				currentSub.fieldKey = options.key;
				ensureMapSet(keyedSubscriptionMap, getter, options.key, currentSub);
				linkParent(currentSub);
			} else {
				// 标准广播订阅
				currentSub.filter = options?.filter;
				ensureSet(subscriptionMap, getter, currentSub);
				linkParent(currentSub);
			}
		}

		// 从作用域栈取当前 owner，记录信号归属
		const currentOwner = ownerStack[ownerStack.length - 1];
		if (currentOwner) {
			let scopeSignals = scopeMap.get(currentOwner);
			if (!scopeSignals) {
				scopeSignals = new Set();
				scopeMap.set(currentOwner, scopeSignals);
			}
			scopeSignals.add(getter);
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
		const { changed, force, itemRef, key } = options ?? {};
		if (!force && Object.is(value, newValue)) return;
		value = newValue;

		if (itemRef !== undefined && key !== undefined) {
			// 字段级精准触发：只触发 itemRefKeyedMap，不触发 standard 订阅
			triggerKeyedSubs(itemRefKeyedMap, itemRef, key, changed);
		} else {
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
			} else {
				// 全量触发：standard 订阅 + 所有 keyed 订阅
				triggerSubs(subscriptionMap, getter, changed);
				triggerAllKeyedSubs(keyedSubscriptionMap, getter, changed);
			}
		}
	};

	if (editorFactory) {
		const editor: Record<string, (...args: any[]) => void> = {};
		for (const [name, fn] of Object.entries(editorFactory)) {
			editor[name] = (...args: any[]) => {
				const [newValue, changed, extraOptions] = fn(value, ...args);
				setter(newValue, { changed, force: true, ...(extraOptions || {}) });
			};
		}
		return [getter, setter, editor] as const;
	}

	return [getter, setter];
}

// ─── Execution Queue ─────────────────────────────────────────────────────────

const pendingQueue: Map<Subscription, ChangeDescriptor[]> = new Map();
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
	if (sub.children.size > 0) {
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

export function flushExecutionQueue(): void {
	scheduled = false;
	for (const [sub, changes] of pendingQueue.entries()) {
		for (const changed of changes) {
			try {
				executeSubscription(sub, changed);
			} catch (e) {
				console.error('[knno-jsx] Subscription execution error:', e, { owner: sub.owner.tagName });
			}
		}
	}
	pendingQueue.clear();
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

	pushOwner(sub.owner);
	executionStack.push(sub);
	let result: unknown;
	try {
		result = sub.fn(ctx);
	} finally {
		executionStack.pop();
		popOwner();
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
 * 清理单个订阅的信号关联（subscriptionMap、itemRefKeyedMap、keyedSubscriptionMap）。
 * 注意：清理 keyedSubscriptionMap 需要在 signals.clear() 之前调用。
 */
function cleanupSubscription(sub: Subscription): void {
	// 清理 keyedSubscriptionMap 关联（需要在 signals.clear() 之前）
	if (sub.fieldKey && !sub.itemRef) {
		for (const sig of sub.signals) {
			const keyedMap = keyedSubscriptionMap.get(sig);
			if (keyedMap) {
				keyedMap.get(sub.fieldKey)?.delete(sub);
			}
		}
	}

	// 清理 subscriptionMap 关联
	for (const sig of sub.signals) {
		const subs = subscriptionMap.get(sig);
		if (subs) {
			subs.delete(sub);
		}
	}
	sub.signals.clear();

	// 清理 filter
	sub.filter = undefined;

	// 清理 itemRef 关联
	if (sub.itemRef && typeof sub.itemRef === 'object') {
		const fieldMap = itemRefKeyedMap.get(sub.itemRef);
		if (fieldMap) {
			fieldMap.get(sub.fieldKey!)?.delete(sub);
		}
	}
}

export function getCurrentSub(): Subscription | undefined {
	return executionStack[executionStack.length - 1];
}

export function cleanChildren(sub: Subscription): void {
	for (const child of sub.children) {
		cleanupSubscription(child);
		cleanChildren(child);
		pendingQueue.delete(child);
		child.parent = null;
	}
	sub.children.clear();
}

/**
 * 销毁单个订阅：清理子订阅、断开信号关联、执行 cleanup、从执行队列移除。
 * 用于 destroy 函数递归清理容器下的所有订阅。
 */
export function destroySubscription(sub: Subscription): void {
	cleanChildren(sub);
	cleanupSubscription(sub);

	// 清理 ownerSubscriptionMap（字段级订阅）
	if (sub.itemRef) {
		const ownerSubs = ownerSubscriptionMap.get(sub.owner);
		if (ownerSubs) {
			ownerSubs.delete(sub);
		}
	}

	if (sub.parent) {
		sub.parent.children.delete(sub);
		sub.parent = null;
	}

	if (sub.cleanup) {
		sub.cleanup();
		sub.cleanup = undefined;
	}

	pendingQueue.delete(sub);
}

export function removeScopeElements(container: Element): void {
	const descendants = container.getElementsByTagName('*');
	for (let i = 0; i < descendants.length; i++) {
		scopeMap.delete(descendants[i]);
		ownerSubscriptionMap.delete(descendants[i]);
	}
	scopeMap.delete(container);
	ownerSubscriptionMap.delete(container);
}

/**
 * 收集容器及其子孙元素关联的所有订阅。
 */
export function collectContainerSubscriptions(container: Element): Set<Subscription> {
	const allSignals = new Set<SignalGetter>();
	function collectSignals(elem: Element): void {
		const signals = scopeMap.get(elem);
		if (signals) {
			for (const sig of signals) allSignals.add(sig);
		}
	}
	collectSignals(container);
	const descendants = container.getElementsByTagName('*');
	for (let i = 0; i < descendants.length; i++) {
		collectSignals(descendants[i]);
	}

	const result = new Set<Subscription>();
	for (const sig of allSignals) {
		// 收集 standard 订阅
		const subs = subscriptionMap.get(sig);
		if (subs) {
			for (const sub of subs) {
				if (sub.owner === container || container.contains(sub.owner)) {
					result.add(sub);
				}
			}
		}
		// 收集 keyed 订阅
		const keyedMap = keyedSubscriptionMap.get(sig);
		if (keyedMap) {
			for (const keyedSubs of keyedMap.values()) {
				for (const sub of keyedSubs) {
					if (sub.owner === container || container.contains(sub.owner)) {
						result.add(sub);
					}
				}
			}
		}
	}

	// 收集字段级订阅（itemRef 订阅）
	function collectOwnerSubs(elem: Element): void {
		const ownerSubs = ownerSubscriptionMap.get(elem);
		if (ownerSubs) {
			for (const sub of ownerSubs) {
				result.add(sub);
			}
		}
	}
	collectOwnerSubs(container);
	for (let i = 0; i < descendants.length; i++) {
		collectOwnerSubs(descendants[i]);
	}

	return result;
}

// ─── DOM Update ──────────────────────────────────────────────────────────────

export function updateDOM(sub: Subscription, value: unknown): void {
	const ctx = getContext();
	if (!ctx) return;

	const parent = sub.owner;

	// 检查旧节点是否还在文档中
	if (sub._domNodes.length > 0) {
		const firstNode = sub._domNodes[0];
		// Defensive check: In normal flow, subscriptions are cleaned up via destroy().
		// This guard prevents errors if DOM nodes are manually removed outside the framework lifecycle.
		// Note: This does NOT auto-unsubscribe; it only prevents runtime crashes.
		if (!firstNode.parentNode) {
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
			(sub._domNodes[0] as ChildNode).replaceWith(anchor);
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
			(sub._domNodes[0] as ChildNode).replaceWith(anchor);
		} else {
			parent.appendChild(anchor);
		}
		sub._domNodes = [anchor];
	} else if (newNodes.length === 1) {
		if (sub._domNodes.length > 0) {
			(sub._domNodes[0] as ChildNode).replaceWith(newNodes[0]);
		} else {
			parent.appendChild(newNodes[0]);
		}
		sub._domNodes = [newNodes[0]];
	} else {
		if (sub._domNodes.length > 0) {
			(sub._domNodes[0] as ChildNode).replaceWith(newNodes[0]);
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

function valueToNodes(value: unknown, ctx: ReturnType<typeof getContext>): Node[] {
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

	return [ctx.document.createTextNode(String(value))];
}

// ─── Internal: 创建并初始化订阅 ──────────────────────────────────────────────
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
	pushOwner(owner);
	executionStack.push(sub);
	let result: unknown;
	try {
		result = sub.fn(ctx);
	} finally {
		executionStack.pop();
		popOwner();
	}
	if (typeof result === 'function') {
		sub.cleanup = result as () => void;
	}
	return [sub, result, ctx.skipUpdateDOM];
}

// ─── effect ──────────────────────────────────────────────────────────────────

export function effect<T>(fn: () => T | (() => void)): void {
	const currentOwner = ownerStack[ownerStack.length - 1];
	if (!currentOwner) {
		console.warn('effect() must be called inside render()');
		return;
	}

	const sub = subscribe(currentOwner, () => {
		if (sub.cleanup) {
			sub.cleanup();
			sub.cleanup = undefined;
		}
		const result = fn();
		if (typeof result === 'function') {
			sub.cleanup = result as () => void;
		}
	});

	pushOwner(currentOwner);
	executionStack.push(sub);
	sub.fn();
	executionStack.pop();
	popOwner();
}

// ─── Debug API ───────────────────────────────────────────────────────────────

export function getPendingCount(): number {
	return pendingQueue.size;
}

export function isScheduled(): boolean {
	return scheduled;
}

export function getSubscriptionTree(sub: Subscription): object {
	return {
		owner: sub.owner.tagName,
		signals: sub.signals.size,
		children: [...sub.children].map(getSubscriptionTree),
	};
}
