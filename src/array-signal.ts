/* eslint-disable @typescript-eslint/no-explicit-any */
import { getContext } from '@context';
import type { BindInternal, Signal, SignalGetter } from './signal.js';
import {
	_signalSubscribers,
	cleanupBindTree,
	createBind,
	executeRun,
	getCurrentBind,
	signal,
	subscribeSignal,
} from './signal.js';
import { isNode } from './utils';
import type { WindowContext } from './window-context.js';

// ─── Symbols ──────────────────────────────────────────────────────────────────

export const _isReactiveList: unique symbol = Symbol('_isReactiveList');

// ─── ReactiveList ─────────────────────────────────────────────────────────────

export interface ReactiveList<T> {
	[_isReactiveList]: true;
	_array: ArraySignalInternal<T>;
	_renderFn: (item: SignalGetter<T>, index: () => number) => Node | null;
}

export function isReactiveList(v: unknown): v is ReactiveList<any> {
	return typeof v === 'object' && v !== null && _isReactiveList in v;
}

// ─── SignalArray (user-facing API) ──────────────────────────────────────────

export interface SignalArray<T> {
	get(): T[];
	at(index: number): T;
	set(index: number, value: T): void;
	push(...items: T[]): number;
	pop(): T | undefined;
	splice(start: number, deleteCount?: number, ...items: T[]): T[];
	shift(): T | undefined;
	unshift(...items: T[]): number;
	length(): number;
	map(renderFn: (item: SignalGetter<T>, index: () => number) => Node | null): ReactiveList<T>;
	[Symbol.iterator](): IterableIterator<T>;
}

type SignalArrayInternal<T> = SignalArray<T> & {
	/** @internal */
	_getKey(index: number): string | number;
	/** @internal */
	_getAllKeys(): (string | number)[];
	/** @internal */
	hasKeyFn(): boolean;
	/** @internal */
	getItems(): T[];
	/** @internal */
	_getGetter(index: number): SignalGetter<T>;
	/** @internal */
	_onStructureChange(callback: () => void): () => void;
	/** @internal */
	_getVersion(): number;
};

// ─── Key type ─────────────────────────────────────────────────────────────────

type Key = string | number;

// ─── Internal implementation ─────────────────────────────────────────────────

class ArraySignalInternal<T> implements SignalArrayInternal<T> {
	private _items: T[] = [];
	/** Fires on every structural mutation (push, pop, splice, etc.). */
	private _structureSignal: Signal<number>;
	/** Optional key function for keyed-mode reconciliation. */
	private _keyFn?: (item: T, index: number) => string | number;
	/**
	 * Per-key subscriber sets.
	 *
	 * - Keyed mode: key = keyFn(item, index). Stable across structural changes.
	 * - Non-keyed mode: key = index. Cleared on structural changes via full rebuild.
	 */
	private _keyedSubs: Map<Key, Set<() => void>> = new Map();
	/** O(1) key → index lookup for keyed mode. Rebuilt on structural mutations. */
	private _keyToIndex: Map<Key, number> = new Map();

	constructor(items: T[], keyFn?: (item: T, index: number) => string | number) {
		this._keyFn = keyFn;
		this._structureSignal = signal(0);
		this._items = [...items];
		if (this._keyFn) this._rebuildKeyIndex();
	}

	// ─── Private helpers ────────────────────────────────────────────────────

	private _keyOf(index: number): Key {
		return this._keyFn ? this._keyFn(this._items[index], index) : index;
	}

	private _rebuildKeyIndex(): void {
		this._keyToIndex.clear();
		if (!this._keyFn) return;
		for (let i = 0; i < this._items.length; i++) {
			this._keyToIndex.set(this._keyFn(this._items[i], i), i);
		}
	}

	private _ensureKeyedSubs(key: Key): Set<() => void> {
		let subs = this._keyedSubs.get(key);
		if (!subs) {
			subs = new Set();
			this._keyedSubs.set(key, subs);
		}
		return subs;
	}

	private _notifyKey(key: Key): void {
		const subs = this._keyedSubs.get(key);
		if (subs) {
			for (const fn of subs) fn();
		}
	}

	private _bumpStructure(): void {
		this._structureSignal[1](this._structureSignal[0]() + 1);
	}

	// ─── Public API ─────────────────────────────────────────────────────────

	get(): T[] {
		this._structureSignal[0](); // track structural dependency
		return [...this._items];
	}

	at(index: number): T {
		return this._items[index];
	}

	set(index: number, value: T): void {
		const oldKey = this._keyOf(index);
		this._items[index] = value;

		if (this._keyFn) {
			const newKey = this._keyFn(value, index);
			this._keyToIndex.delete(oldKey);
			this._keyToIndex.set(newKey, index);

			if (oldKey !== newKey) {
				// Key changed: move subscriber set from old key to new key
				const subs = this._keyedSubs.get(oldKey);
				if (subs) {
					this._keyedSubs.delete(oldKey);
					const existing = this._keyedSubs.get(newKey);
					if (existing) {
						// Merge old subs into existing — don't overwrite!
						for (const fn of subs) existing.add(fn);
						for (const fn of existing) fn();
					} else {
						this._keyedSubs.set(newKey, subs);
						for (const fn of subs) fn();
					}
				}
				return;
			}
		}

		// Same key — notify by old key; getter reads by index, so value is correct
		this._notifyKey(oldKey);
	}

	push(...items: T[]): number {
		const startIdx = this._items.length;
		this._items.push(...items);
		if (this._keyFn) {
			for (let i = 0; i < items.length; i++) {
				this._keyToIndex.set(this._keyFn(items[i], startIdx + i), startIdx + i);
			}
		}
		this._bumpStructure();
		return this._items.length;
	}

	pop(): T | undefined {
		if (this._items.length === 0) return undefined;
		if (this._keyFn) {
			const idx = this._items.length - 1;
			this._keyToIndex.delete(this._keyFn(this._items[idx], idx));
		}
		const item = this._items.pop();
		this._bumpStructure();
		return item;
	}

	splice(start: number, deleteCount?: number, ...items: T[]): T[] {
		const actualDelete = deleteCount ?? this._items.length - start;
		const removed = this._items.splice(start, actualDelete, ...items);
		if (this._keyFn) this._rebuildKeyIndex();
		this._bumpStructure();
		return removed;
	}

	shift(): T | undefined {
		if (this._items.length === 0) return undefined;
		const item = this._items.shift();
		if (this._keyFn) this._rebuildKeyIndex();
		this._bumpStructure();
		return item;
	}

	unshift(...items: T[]): number {
		this._items.unshift(...items);
		if (this._keyFn) this._rebuildKeyIndex();
		this._bumpStructure();
		return this._items.length;
	}

	length(): number {
		this._structureSignal[0](); // track structural dependency
		return this._items.length;
	}

	map(renderFn: (item: SignalGetter<T>, index: () => number) => Node | null): ReactiveList<T> {
		return {
			[_isReactiveList]: true,
			_array: this,
			_renderFn: renderFn,
		};
	}

	[Symbol.iterator](): IterableIterator<T> {
		return this._items[Symbol.iterator]();
	}

	// ─── Internal helpers (used by reconciliation) ─────────────────────────

	_getKey(index: number): Key {
		return this._keyOf(index);
	}

	_getAllKeys(): Key[] {
		return this._items.map((_, i) => this._keyOf(i));
	}

	hasKeyFn(): boolean {
		return !!this._keyFn;
	}

	getItems(): T[] {
		return this._items;
	}

	/**
	 * Create a SignalGetter for the item at `index`.
	 *
	 * The returned getter:
	 * 1. Registers itself with the current tracking bind (via `getCurrentBind()._signals`).
	 * 2. Looks up the current index for the given key to read the value.
	 * 3. Has `_signalSubscribers` pointing to the keyed subscriber set,
	 *    so `subscribeSignal` / `executeRun` naturally wire up per-key notifications.
	 *
	 * No per-item signal is created — only the keyed subscriber set in `_keyedSubs`.
	 */
	_getGetter(index: number): SignalGetter<T> {
		const key = this._keyOf(index);
		const subs = this._ensureKeyedSubs(key);

		const getter: SignalGetter<T> = () => {
			const trackingTarget = getCurrentBind() as BindInternal | null;
			if (trackingTarget) {
				trackingTarget._signals.add(getter);
			}
			// Read by mutable index — survives set() key changes without stale lookup
			const idx = (getter as any)._currentIndex;
			return idx >= 0 && idx < this._items.length ? this._items[idx] : (undefined as any);
		};
		getter[_signalSubscribers] = subs;
		(getter as any)._currentIndex = index;

		return getter;
	}

	_getVersion(): number {
		return this._structureSignal[0]();
	}

	_onStructureChange(callback: () => void): () => void {
		return subscribeSignal(this._structureSignal[0], callback);
	}
}

// ─── Factory ──────────────────────────────────────────────────────────────────

export function signalArray<T>(
	items: T[],
	keyFn?: (item: T, index: number) => string | number,
): SignalArray<T> {
	return new ArraySignalInternal(items, keyFn);
}

// ─── Reconciliation / DOM mounting ───────────────────────────────────────────

interface RowEntry<T> {
	key: Key;
	anchor: Comment;
	bind: BindInternal;
	itemGetter: SignalGetter<T>;
}

function buildRow<T>(
	key: Key,
	itemGetter: SignalGetter<T>,
	beforeNode: Node,
	rows: RowEntry<T>[],
	parent: ParentNode,
	ctx: WindowContext,
	renderFn: (item: SignalGetter<T>, index: () => number) => Node | null,
): RowEntry<T> {
	const anchor = ctx.document.createComment('knno-row');
	parent.insertBefore(anchor, beforeNode);

	const indexGetter = (): number => {
		const idx = rows.findIndex((r) => r.key === key);
		return idx < 0 ? -1 : idx;
	};

	// Wrap render: return array so updateDOM keeps the anchor
	// (single-node results would remove the anchor)
	const wrappedRender = (): unknown => {
		const result = renderFn(itemGetter, indexGetter);
		if (result == null) return null;
		if (isNode(result)) {
			return [result];
		}
		return result;
	};

	const bind = createBind(wrappedRender);
	bind._domParent = parent;
	bind._ctx = ctx;
	bind._anchor = anchor;
	executeRun(bind);

	return { key, anchor, bind, itemGetter };
}

function removeRow<T>(entry: RowEntry<T>, parent: ParentNode): void {
	cleanupBindTree(entry.bind);

	if (entry.bind._domNodes) {
		for (const node of entry.bind._domNodes) {
			if (node.parentNode === parent) {
				parent.removeChild(node);
			}
		}
		entry.bind._domNodes = null;
	}

	if (entry.anchor.parentNode === parent) {
		parent.removeChild(entry.anchor);
	}
}

export function mountReactiveList<T>(parent: ParentNode, list: ReactiveList<T>): void {
	const ctx = getContext();
	if (!ctx) return;

	const arr = list._array;
	const renderFn = list._renderFn;

	// ── List boundary markers ────────────────────────────────────────────
	const startAnchor = ctx.document.createComment('knno-list-start');
	const endAnchor = ctx.document.createComment('knno-list-end');
	parent.appendChild(startAnchor);
	parent.appendChild(endAnchor);

	// ── Row entries ──────────────────────────────────────────────────────
	const rows: RowEntry<T>[] = [];

	// ── Initial mount ────────────────────────────────────────────────────
	_mountAllRows(rows, arr, parent, renderFn, endAnchor, ctx);

	// ── Subscribe to structural changes ──────────────────────────────────
	arr._onStructureChange(() => {
		reconcileRows(rows, arr, parent, renderFn, endAnchor, ctx);
	});
}

/** Mount all current items as rows, used for initial mount and non-keyed full rebuild. */
function _mountAllRows<T>(
	rows: RowEntry<T>[],
	arr: ArraySignalInternal<T>,
	parent: ParentNode,
	renderFn: (item: SignalGetter<T>, index: () => number) => Node | null,
	endAnchor: Comment,
	ctx: WindowContext,
): void {
	const keys = arr._getAllKeys();
	for (let i = 0; i < keys.length; i++) {
		const key = arr._getKey(i);
		const itemGetter = arr._getGetter(i);
		const row = buildRow(key, itemGetter, endAnchor, rows, parent, ctx, renderFn);
		rows.push(row);
	}
}

function reconcileRows<T>(
	rows: RowEntry<T>[],
	arr: ArraySignalInternal<T>,
	parent: ParentNode,
	renderFn: (item: SignalGetter<T>, index: () => number) => Node | null,
	endAnchor: Comment,
	ctx: WindowContext,
): void {
	const hasKeyFn = arr.hasKeyFn();

	if (hasKeyFn) {
		reconcileKeyed(rows, arr, parent, renderFn, endAnchor, ctx);
	} else {
		reconcileNonKeyed(rows, arr, parent, renderFn, endAnchor, ctx);
	}
}

// ─── Keyed reconciliation ──────────────────────────────────────────────────

/**
 * Keyed mode: use keyFn to match rows across structural changes.
 *
 * Rows whose keys are still present are preserved (DOM nodes reused).
 * Only added/removed rows trigger DOM mutations.
 */
function reconcileKeyed<T>(
	rows: RowEntry<T>[],
	arr: ArraySignalInternal<T>,
	parent: ParentNode,
	renderFn: (item: SignalGetter<T>, index: () => number) => Node | null,
	endAnchor: Comment,
	ctx: WindowContext,
): void {
	const newKeys = arr._getAllKeys();

	// 1. Remove rows whose keys are no longer present
	for (let i = rows.length - 1; i >= 0; i--) {
		if (!newKeys.includes(rows[i].key)) {
			removeRow(rows[i], parent);
			rows.splice(i, 1);
		}
	}

	// 2. Build key → row map
	const rowMap = new Map<Key, RowEntry<T>>();
	for (const row of rows) {
		rowMap.set(row.key, row);
	}

	// Fast path: no existing rows → full rebuild (avoids O(n²) new-row scanning)
	if (rowMap.size === 0) {
		_mountAllRows(rows, arr, parent, renderFn, endAnchor, ctx);
		return;
	}

	// 3. Walk through new order, reusing existing rows or creating new ones
	const newRows: RowEntry<T>[] = [];
	for (let i = 0; i < newKeys.length; i++) {
		const key = newKeys[i];
		const existing = rowMap.get(key);

		if (existing) {
			// Update kept row's getter index to reflect new array position
			(existing.itemGetter as any)._currentIndex = i;
			newRows.push(existing);
		} else {
			// Find the next EXISTING row to insert before
			let nextExisting: RowEntry<T> | null = null;
			for (let j = i + 1; j < newKeys.length; j++) {
				const candidate = rowMap.get(newKeys[j]);
				if (candidate) {
					nextExisting = candidate;
					break;
				}
			}

			const beforeNode = nextExisting
				? (nextExisting.bind._domNodes?.[0] ?? nextExisting.anchor)
				: endAnchor;

			const itemGetter = arr._getGetter(i);
			const row = buildRow(key, itemGetter, beforeNode, rows, parent, ctx, renderFn);
			newRows.push(row);
		}
	}

	// 4. Replace rows array in-place
	rows.length = 0;
	for (const row of newRows) rows.push(row);
}

// ─── Non-keyed reconciliation ──────────────────────────────────────────────

/**
 * Non-keyed mode: index IS the key.
 *
 * Structural changes shift all indices, so rows cannot be stably matched.
 * Full destroy-and-rebuild on any structure change.
 */
function reconcileNonKeyed<T>(
	rows: RowEntry<T>[],
	arr: ArraySignalInternal<T>,
	parent: ParentNode,
	renderFn: (item: SignalGetter<T>, index: () => number) => Node | null,
	endAnchor: Comment,
	ctx: WindowContext,
): void {
	// Destroy all existing rows
	for (const row of rows) {
		removeRow(row, parent);
	}
	rows.length = 0;

	// Rebuild from scratch
	_mountAllRows(rows, arr, parent, renderFn, endAnchor, ctx);
}
