/* eslint-disable @typescript-eslint/no-explicit-any */
import { getContext } from '@context';
import type { BindInternal, Signal, SignalGetter } from './signal.js';
import { cleanupBindTree, createBind, executeRun, signal, subscribeSignal } from './signal.js';
import type { WindowContext } from './window-context.js';

// ─── Symbols ──────────────────────────────────────────────────────────────────

export const _isReactiveList: unique symbol = Symbol('_isReactiveList');

// ─── ReactiveList ─────────────────────────────────────────────────────────────

/**
 * A marker object returned by `SignalArray.map()`. Not created directly.
 * Detected by `appendAll` in utils.ts to trigger keyed reconciliation.
 */
export interface ReactiveList<T> {
	[_isReactiveList]: true;
	_array: SignalArrayInternal<T>;
	_renderFn: (item: SignalGetter<T>, index: () => number) => Node | null;
}

export function isReactiveList(v: unknown): v is ReactiveList<any> {
	return typeof v === 'object' && v !== null && _isReactiveList in v;
}

// ─── SignalArray (user-facing API) ──────────────────────────────────────────

export interface SignalArray<T> {
	/** Get the full array snapshot (tracks structural dependency). */
	get(): T[];

	/** Read the value at a specific index. */
	at(index: number): T;

	/** Update a single item by index — only that item's signal fires. */
	set(index: number, value: T): void;

	/** Append one or more items to the end. */
	push(...items: T[]): number;

	/** Remove and return the last item. */
	pop(): T | undefined;

	/** Remove / insert items at a specific index. */
	splice(start: number, deleteCount?: number, ...items: T[]): T[];

	/** Remove and return the first item. */
	shift(): T | undefined;

	/** Prepend one or more items to the beginning. */
	unshift(...items: T[]): number;

	/** Current length of the array. */
	length(): number;

	/**
	 * Create a reactive list for JSX.
	 *
	 * ```tsx
	 * const items = signalArray(['A', 'B', 'C']);
	 * return <ul>{items.map((item) => <li>{item}</li>)}</ul>;
	 * ```
	 *
	 * `item` is a `SignalGetter<T>` — call `item()` to read the current value.
	 * Passing `item` directly as a JSX child (e.g., `<li>{item}</li>`) works
	 * because `appendAll` treats functions as reactive bindings.
	 */
	map(renderFn: (item: SignalGetter<T>, index: () => number) => Node | null): ReactiveList<T>;

	[Symbol.iterator](): IterableIterator<T>;
}

// ─── Internal implementation ─────────────────────────────────────────────────

class SignalArrayInternal<T> implements SignalArray<T> {
	private _items: T[] = [];
	/** Per-element [getter, setter] pairs. */
	private _itemSignals: [SignalGetter<T>, (value: T) => void][] = [];
	/** Fires (version++) on every structural mutation. */
	private _structureSignal: Signal<number>;
	/** Optional key function for reconciliation. */
	private _keyFn?: (item: T, index: number) => string | number;

	constructor(items: T[], keyFn?: (item: T, index: number) => string | number) {
		this._keyFn = keyFn;
		this._structureSignal = signal(0);
		for (const item of items) {
			this._itemSignals.push(signal(item));
			this._items.push(item);
		}
	}

	// ─── Public API ───────────────────────────────────────────────────────────

	get(): T[] {
		// Track structural dependency
		this._structureSignal[0]();
		return [...this._items];
	}

	at(index: number): T {
		return this._items[index];
	}

	set(index: number, value: T): void {
		this._items[index] = value;
		this._itemSignals[index][1](value);
		// No structural change
	}

	push(...items: T[]): number {
		for (const item of items) {
			this._itemSignals.push(signal(item));
		}
		const len = this._items.push(...items);
		this._bumpStructure();
		return len;
	}

	pop(): T | undefined {
		if (this._items.length === 0) return undefined;
		this._itemSignals.pop();
		const item = this._items.pop();
		this._bumpStructure();
		return item;
	}

	splice(start: number, deleteCount?: number, ...items: T[]): T[] {
		const actualDelete = deleteCount ?? this._items.length - start;

		// Build new signals for inserted items
		const newSignals: [SignalGetter<T>, (value: T) => void][] = [];
		for (const item of items) {
			newSignals.push(signal(item));
		}

		this._itemSignals.splice(start, actualDelete, ...newSignals);

		const removed = this._items.splice(start, actualDelete, ...items);
		this._bumpStructure();
		return removed;
	}

	shift(): T | undefined {
		if (this._items.length === 0) return undefined;
		this._itemSignals.shift();
		const item = this._items.shift();
		this._bumpStructure();
		return item;
	}

	unshift(...items: T[]): number {
		// items are added at beginning, in order. Signal order must match.
		for (let i = items.length - 1; i >= 0; i--) {
			this._itemSignals.unshift(signal(items[i]));
		}
		const len = this._items.unshift(...items);
		this._bumpStructure();
		return len;
	}

	length(): number {
		// Track structural dependency so bindings like {() => items.length()} update
		this._structureSignal[0]();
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

	// ─── Internal helpers ──────────────────────────────────────────────────

	/** Get the SignalGetter for a specific index. */
	_getGetter(index: number): SignalGetter<T> {
		return this._itemSignals[index][0];
	}

	/** Get the key for an item at a given index. */
	_getKey(index: number): string | number {
		return this._keyFn ? this._keyFn(this._items[index], index) : index;
	}

	/** Get keys for all current items. */
	_getAllKeys(): (string | number)[] {
		return this._items.map((item, i) => (this._keyFn ? this._keyFn(item, i) : i));
	}

	/** Get the current items array (for reconciliation). */
	getItems(): T[] {
		return this._items;
	}

	/** Check if a key function is provided. */
	hasKeyFn(): boolean {
		return !!this._keyFn;
	}

	/** Get the structural version number. */
	_getVersion(): number {
		return this._structureSignal[0]();
	}

	/** Subscribe to structural changes. */
	_onStructureChange(callback: () => void): () => void {
		return subscribeSignal(this._structureSignal[0], callback);
	}

	private _bumpStructure(): void {
		this._structureSignal[1](this._structureSignal[0]() + 1);
	}
}

// ─── Factory ──────────────────────────────────────────────────────────────────

/**
 * Create a reactive array with per-element signals.
 *
 * @param items - Initial array items
 * @param keyFn - Optional key function for stable reconciliation
 *
 * @example
 * ```tsx
 * const items = signalArray(['A', 'B', 'C']);
 * // With key:
 * const users = signalArray(
 *   [{ id: 1, name: 'Alice' }, { id: 2, name: 'Bob' }],
 *   (u) => u.id,
 * );
 * ```
 */
export function signalArray<T>(
	items: T[],
	keyFn?: (item: T, index: number) => string | number,
): SignalArray<T> {
	return new SignalArrayInternal(items, keyFn);
}

// ─── Reconciliation / DOM mounting ───────────────────────────────────────────

/**
 * Internal row tracking entry.
 */
interface RowEntry<T> {
	key: string | number;
	anchor: Comment;
	bind: BindInternal;
	/** SignalGetter for this row's current value — used for === comparison when no keyFn. */
	itemGetter: SignalGetter<T>;
}

/**
 * Build a single row entry — DOM anchor, bind, and index getter.
 *
 * Shared by initial mount and reconciliation (both keyed and reference modes).
 *
 * @param key - Row identity key
 * @param itemGetter - Signal getter for the row's current value
 * @param beforeNode - DOM node to insert before (or endAnchor to append)
 * @param rows - Current rows array (used by indexGetter to find position)
 * @param parent - DOM parent
 * @param ctx - Window context
 * @param renderFn - User render function
 */
function buildRow<T>(
	key: string | number,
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

	// Wrap render to always produce DocumentFragment (so updateDOM
	// keeps the anchor instead of removing it for single-node results)
	const wrappedRender = (): Node | null => {
		const result = renderFn(itemGetter, indexGetter);
		if (result == null) return null;
		if (result instanceof ctx.Node && !(result instanceof DocumentFragment)) {
			const frag = ctx.document.createDocumentFragment();
			frag.appendChild(result);
			return frag;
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

/**
 * Remove a row's DOM nodes and clean up its bind tree.
 */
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

/**
 * Mount a ReactiveList into the DOM at a specific position.
 *
 * This is called from `appendAll` (in utils.ts) when it encounters a
 * ReactiveList child.
 */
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
	const initialKeys = arr._getAllKeys();
	for (let i = 0; i < initialKeys.length; i++) {
		const key = arr._getKey(i);
		const itemGetter = arr._getGetter(i);

		// Insert before the existing row at this index, or before endAnchor
		const existingRow = i < rows.length ? rows[i] : null;
		const beforeNode = existingRow
			? (existingRow.bind._domNodes?.[0] ?? existingRow.anchor)
			: endAnchor;

		const row = buildRow(key, itemGetter, beforeNode, rows, parent, ctx, renderFn);
		rows.push(row);
	}

	// ── Subscribe to structural changes ──────────────────────────────────
	arr._onStructureChange(() => {
		reconcileRows(rows, arr, parent, renderFn, endAnchor, ctx);
	});
}

/**
 * Reconcile rows when the array structure changes (push, pop, splice, etc.).
 * Only touches DOM nodes for rows that were added or removed.
 *
 * Two modes:
 * - **Keyed** (keyFn provided): uses keyFn(item, index) to match rows
 * - **Reference** (no keyFn): uses itemA === itemB to match rows
 */
function reconcileRows<T>(
	rows: RowEntry<T>[],
	arr: SignalArrayInternal<T>,
	parent: ParentNode,
	renderFn: (item: SignalGetter<T>, index: () => number) => Node | null,
	endAnchor: Comment,
	ctx: WindowContext,
): void {
	const newItems = arr.getItems();
	const hasKeyFn = arr.hasKeyFn();

	if (hasKeyFn) {
		// ── Keyed mode ────────────────────────────────────────────────
		const newKeys = arr._getAllKeys();

		// 1. Remove rows whose keys are no longer present
		for (let i = rows.length - 1; i >= 0; i--) {
			if (!newKeys.includes(rows[i].key)) {
				removeRow(rows[i], parent);
				rows.splice(i, 1);
			}
		}

		// 2. Build key → row map
		const rowMap = new Map<string | number, RowEntry<T>>();
		for (const row of rows) {
			rowMap.set(row.key, row);
		}

		// 3. Walk through new order, creating missing rows
		const newRows: RowEntry<T>[] = [];
		for (let i = 0; i < newKeys.length; i++) {
			const key = newKeys[i];
			const existing = rowMap.get(key);

			if (existing) {
				newRows.push(existing);
			} else {
				// Find the next EXISTING row in the new order to insert before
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
				const row = buildRow(
					key,
					itemGetter,
					beforeNode,
					rows,
					parent,
					ctx,
					renderFn,
				);
				newRows.push(row);
			}
		}

		rows.length = 0;
		for (const row of newRows) rows.push(row);
	} else {
		// ── Reference mode (=== comparison) ──────────────────────────

		// 1. Remove rows whose current value is no longer in the array
		for (let i = rows.length - 1; i >= 0; i--) {
			const currentItem = rows[i].itemGetter();
			if (!newItems.includes(currentItem)) {
				removeRow(rows[i], parent);
				rows.splice(i, 1);
			}
		}

		// 2. Walk through new order, matching by ===
		const usedRows = new Set<RowEntry<T>>();
		const newRows: RowEntry<T>[] = [];

		for (let i = 0; i < newItems.length; i++) {
			const newItem = newItems[i];
			const matchRow = rows.find((r) => r.itemGetter() === newItem && !usedRows.has(r));

			if (matchRow) {
				usedRows.add(matchRow);
				newRows.push(matchRow);
			} else {
				// Find insertion point: before the next unmatched row
				let beforeNode: Node | null = endAnchor;
				for (let j = i + 1; j < newItems.length; j++) {
					const futureMatch = rows.find((r) => r.itemGetter() === newItems[j] && !usedRows.has(r));
					if (futureMatch) {
						beforeNode = futureMatch.bind._domNodes?.[0] ?? futureMatch.anchor;
						break;
					}
				}

				const itemGetter = arr._getGetter(i);
				const row = buildRow(i, itemGetter, beforeNode, rows, parent, ctx, renderFn);
				newRows.push(row);
			}
		}

		// 3. Remove unmatched rows (handles duplicate value cleanup)
		for (const row of rows) {
			if (!usedRows.has(row)) {
				removeRow(row, parent);
			}
		}

		rows.length = 0;
		for (const row of newRows) rows.push(row);
	}
}
