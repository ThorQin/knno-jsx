import type { JSXNode } from '../types.js';
import {
	type ChangeDescriptor,
	destroySubscription,
	executeSubscription,
	executionStack,
	getCurrentSub,
	type RenderCtx,
	type SignalGetter,
	type Subscription,
	signal,
} from './signal.js';
import type { ProxySubscription } from './types.js';

// ─── Types ───────────────────────────────────────────────────────────────────

export type ArrayChangeDescriptor<T> =
	| { type: 'replace' }
	| { type: 'insert'; index: number; items: T[] }
	| { type: 'remove'; index: number; count: number }
	| { type: 'update'; index: number; item: T }
	| { type: 'setField'; changes: { index: number; field: string | symbol | (string | symbol)[] }[] }
	| { type: 'move'; from: number; to: number; count: number };

/** Symbol for subscribing to the entire row. Used internally by update(index, value, { partial: true }). */
const ROW_KEY = Symbol('row');

export type ValueAccessor<R> = {
	/**
	 * Subscribe to the entire row. Returns the current row data.
	 * Equivalent to value(ROW_KEY, row => row).
	 */
	(): R;
	/**
	 * Subscribe to a specific field. The getter receives the current row data and returns the field value.
	 * Only triggers the subscribed field's subscriptions when the field changes.
	 * @param key Field key, must match the key used in editor.update(i, mutator, key)
	 * @param getter Receives current row data, returns the field value to display
	 */
	<V>(key: string | symbol, getter: (row: R) => V): V;
};

/** A per-row mutation descriptor for batch updates */
export type SetFieldUpdate<T> = {
	/** Row index to mutate */
	index: number;
	/** Mutation function, receives the current row data, mutate in-place */
	mutator: (row: T) => void;
	/** Field name(s), must match the key used in value(key, getter) */
	field: string | string[];
};

export type ArrayEditor<T> = {
	/**
	 * Append elements to the end of the array
	 * @param items Elements to append
	 */
	push(...items: T[]): void;
	/**
	 * Pop elements from the end of the array
	 * @param count Number of elements to pop, defaults to 1
	 */
	pop(count?: number): void;
	/**
	 * Insert elements at the specified position
	 * @param index Insertion position
	 * @param items Elements to insert
	 */
	insert(index: number, ...items: T[]): void;
	/**
	 * Remove elements starting from the specified index
	 * @param index Start index
	 * @param count Number of elements to remove, defaults to 1
	 */
	remove(index: number, count?: number): void;
	/**
	 * Move element(s) to a new position
	 * @param from Source start index (before removal)
	 * @param to Target index after source elements are removed (consistent with splice semantics)
	 * @param count Number of elements to move, defaults to 1
	 */
	move(from: number, to: number, count?: number): void;
	/**
	 * Replace an entire row with new data. Destroys old subscriptions and rebuilds the DOM.
	 * @param index Row index
	 * @param value New row data
	 * @param partial If true, skip DOM rebuild and only refresh field subscriptions
	 */
	update(index: number, value: T, partial?: boolean): void;
	/**
	 * Mutate specific fields of a single row in-place, triggering only the corresponding field subscriptions
	 * @param index Row index
	 * @param mutator Mutation function, receives the current row data, mutate in-place
	 * @param field Field name, must match the key used in value(key, getter)
	 */
	update(index: number, mutator: (row: T) => void, field: string | string[]): void;
	/**
	 * Batch-update multiple rows with the same mutator, triggering the same field subscriptions
	 * @param indices Array of row indices
	 * @param mutator Mutation function, called once per row
	 * @param field Field name, must match the key used in value(key, getter)
	 */
	update(indices: number[], mutator: (row: T) => void, field: string | string[]): void;
	/**
	 * Batch-update multiple rows with different mutators, each triggering their own field subscriptions
	 * @param updates Array of per-row mutation descriptors
	 */
	update(updates: SetFieldUpdate<T>[]): void;
};

export function arraySignal<T>(initialValue: T[], keyFn?: (item: T) => string | number) {
	const [getter, setter] = signal<T[]>(initialValue);

	// 包装 setter，添加 reconciliation 逻辑
	const wrappedSetter = (
		newValue: T[],
		options?: { changed?: ChangeDescriptor; force?: boolean },
	) => {
		if (keyFn) {
			// 有 key 函数：智能 reconciliation
			const oldValue = getter.value;
			// 全量替换场景（空数组↔非空）跳过 reconcile，避免逐个 insert/remove 的 O(n²) 开销
			if (oldValue.length === 0 || newValue.length === 0) {
				setter(newValue, {
					changed: options?.changed ?? { type: 'replace' },
					force: options?.force ?? true,
				});
				return;
			}
			// 新旧键集合无交集时跳过 reconcile（LIS + 逐项 remove/insert），
			// 直接走 replace 快路径，与 setData([]) 同一分支。早停扫描，O(n) 最坏、常见 O(1)。
			const newKeys = new Set(newValue.map(keyFn));
			let disjoint = true;
			for (let i = 0; i < oldValue.length; i++) {
				if (newKeys.has(keyFn(oldValue[i]))) { disjoint = false; break; }
			}
			if (disjoint) {
				setter(newValue, {
					changed: options?.changed ?? { type: 'replace' },
					force: options?.force ?? true,
				});
				return;
			}
			const isReactive = reactiveFlags.get(getter) ?? false;
			reconcile(oldValue, newValue, editor, keyFn, getter, isReactive);
		} else {
			// 无 key 函数：全量替换，支持传入 changed 参数
			setter(newValue, {
				changed: options?.changed ?? { type: 'replace' },
				force: options?.force ?? true,
			});
		}
	};

	const editor: ArrayEditor<T> = {
		push(...items: T[]) {
			editor.insert(getter.value.length, ...items);
		},
		pop(count = 1) {
			const len = getter.value.length;
			if (len > 0) editor.remove(Math.max(0, len - count), count);
		},
		insert(index: number, ...items: T[]) {
			const arr = getter.value;
			arr.splice(index, 0, ...items);
			setter(arr, { changed: { type: 'insert', index, items }, force: true });
		},
		remove(index: number, count = 1) {
			const arr = getter.value;
			arr.splice(index, count);
			setter(arr, { changed: { type: 'remove', index, count }, force: true });
		},
		move(from: number, to: number, count = 1) {
			const arr = getter.value;
			const items = arr.splice(from, count);
			// 如果 to 超过数组长度，插入到末尾
			const adjustedTo = Math.min(to, arr.length);
			arr.splice(adjustedTo, 0, ...items);
			setter(arr, { changed: { type: 'move', from, to: adjustedTo, count }, force: true });
		},
		update(
			indexOrUpdates: number | number[] | SetFieldUpdate<T>[],
			value?: T | ((row: T) => void),
			partialOrField?: boolean | string | string[],
		) {
			const arr = getter.value;

			// 批量 + 每行不同 mutator：SetFieldUpdate[]。此形态第二个参数缺省，
			// mutator 内嵌在补丁里，因此必须在 typeof value 判断之前分派。
			if (Array.isArray(indexOrUpdates) && typeof value === 'undefined') {
				if (indexOrUpdates.length === 0) return;
				const patches = indexOrUpdates as SetFieldUpdate<T>[];
				for (const p of patches) p.mutator(arr[p.index] as T);
				setter(arr, {
					changed: {
						type: 'setField',
						changes: patches.map((p) => ({ index: p.index, field: p.field })),
					},
					force: true,
				});
				return;
			}

			if (typeof value !== 'function') {
				// 整行替换（indexOrUpdates 必须是 number，value 必须是 T）
				const idx = indexOrUpdates as number;
				arr[idx] = value as T;
				setter(arr, {
					changed: partialOrField
						? { type: 'setField', changes: [{ index: idx, field: ROW_KEY }] }
						: { type: 'update', index: idx, item: value as T },
					force: true,
				});
				return;
			}

			// 局部修改：归一化为 patches 数组（单条 / 下标数组 + 同一 mutator）
			const patches =
				typeof indexOrUpdates === 'number'
					? [
							{
								index: indexOrUpdates,
								mutator: value as (row: T) => void,
								field: partialOrField as string | string[],
							},
						]
					: (indexOrUpdates as number[]).map((i) => ({
							index: i,
							mutator: value as (row: T) => void,
							field: partialOrField as string | string[],
						}));
			if (patches.length === 0) return;
			for (const p of patches) p.mutator(arr[p.index] as T);
			setter(arr, {
				changed: {
					type: 'setField',
					changes: patches.map((p) => ({ index: p.index, field: p.field })),
				},
				force: true,
			});
		},
	};

	return [getter, wrappedSetter, editor] as const;
}

/** WeakMap tracking which signal getters have reactive rows (renderItem returned a function).
 * Replaces the previous `getter.__isReactive` property pollution. */
const reactiveFlags = new WeakMap<SignalGetter, boolean>();

// ─── each ────────────────────────────────────────────────────────────────────

export type IndexAccessor = () => number;

type RowRecord = {
	node: Node;
	rid: number;
	subs: Set<Subscription>;
	fieldSubs: Map<string | symbol, Set<Subscription>>;
	/** Current index in the rows array, maintained by each */
	index: number;
	/** renderItem returned a function (reactive expression). Row needs full rebuild on data change. */
	isReactive: boolean;
	/** Ref cleanup functions registered during this row's rendering. Called when the row is destroyed. */
	refCleanups?: (() => void)[];
};

export function each<T>(
	getter: SignalGetter<T[]>,
	renderItem: (item: T, value: ValueAccessor<T>, index: IndexAccessor) => JSXNode,
): (ctx: RenderCtx) => JSXNode {
	let rid = 0;
	const rows: RowRecord[] = [];

	/** Proxy subscription — linkParent 写入 row.subs，realSub 重定向信号注册到 eachSub */
	const proxySub: ProxySubscription = {
		children: null,
		realSub: undefined,
	};

	/** No-op index function, used when renderItem doesn't need the index parameter */
	const NOOP_INDEX = () => -1;

	/** Create a field accessor for the row (one closure per row, captures row) */
	function createValueAccessor(
		row: RowRecord,
		ownerSub: Subscription | undefined,
	): ValueAccessor<T> {
		const accessor = ((key?: string | symbol, innerGetter?: (row: T) => any) => {
			const sub = getCurrentSub();
			// sub === ownerSub 说明是 {value()} 误用，跳过注册
			const shouldRegister = sub && sub !== ownerSub;
			if (key === undefined) {
				// 无参：订阅整行，返回当前行数据
				if (shouldRegister) {
					if (!row.fieldSubs.has(ROW_KEY)) row.fieldSubs.set(ROW_KEY, new Set());
					row.fieldSubs.get(ROW_KEY)!.add(sub!);
					row.subs.add(sub!);
				}
				return getter.value[row.index];
			}
			// 指定字段：订阅字段，返回字段值
			if (shouldRegister) {
				if (!row.fieldSubs.has(key)) row.fieldSubs.set(key, new Set());
				row.fieldSubs.get(key)!.add(sub!);
				row.subs.add(sub!);
			}
			return innerGetter!(getter.value[row.index]);
		}) as ValueAccessor<T>;
		return accessor;
	}

	/** Create an index accessor for the row (one closure per row, captures row) */
	function createIndexAccessor(row: RowRecord): IndexAccessor {
		return () => {
			getter({
				filter: (changed: ChangeDescriptor | null) => {
					const idx = row.index;
					if (idx === -1 || changed === null) return false;
					const c = changed as ArrayChangeDescriptor<T>;
					if (c.type === 'insert' && c.index <= idx) return true;
					if (c.type === 'remove' && c.index < idx) return true;
					if (c.type === 'move') {
						const {
							from,
							to,
							count: moveCount,
						} = c as Extract<ArrayChangeDescriptor<T>, { type: 'move' }>;
						// 被移动的行本身
						if (idx >= from && idx < from + moveCount) return true;
						// 位移受影响的行
						if (from < to) {
							// 后移：[from+moveCount, to+moveCount-1] 左移
							if (idx >= from + moveCount && idx <= to + moveCount - 1) return true;
						} else {
							// 前移：[to, from-1] 右移
							if (idx >= to && idx <= from - 1) return true;
						}
					}
					return false;
				},
			});
			return row.index;
		};
	}

	/** Create a row: proxySub 接管 linkParent + realSub 重定向信号注册 */
	function createRow(item: T, _ctx: RenderCtx, insertIndex = -1): RowRecord {
		const row: RowRecord = {
			node: null!,
			rid: rid++,
			subs: new Set(),
			fieldSubs: new Map(),
			index: insertIndex,
			isReactive: false,
		};

		const indexFn =
			renderItem.length >= 3 ? createIndexAccessor(row) : (NOOP_INDEX as IndexAccessor);

		const eachSub = getCurrentSub();
		proxySub.realSub = eachSub;
		proxySub.children = row.subs;
		proxySub.currentRow = row;
		executionStack.push(proxySub);
		let node: JSXNode;
		try {
			node = renderItem(item, createValueAccessor(row, eachSub), indexFn);
			if (typeof node === 'function') {
				row.isReactive = true;
				if (!reactiveFlags.get(getter)) reactiveFlags.set(getter, true);
				node = (node as () => Node)();
			}
		} finally {
			executionStack.pop();
			proxySub.realSub = undefined;
			proxySub.children = null;
			proxySub.currentRow = null;
		}
		row.node = node as Node;

		return row;
	}

	/** Destroy all subscriptions for a row and remove its DOM node */
	function destroyRow(row: RowRecord): void {
		for (const sub of row.subs) destroySubscription(sub);
		row.subs.clear();
		row.fieldSubs.clear();
		for (const fn of row.refCleanups ?? []) fn();
		row.refCleanups = undefined;
		(row.node as ChildNode).remove();
	}

	return (ctx: RenderCtx) => {
		const eachSub = getCurrentSub()!;

		// 设置 cleanup 回调：当 eachSub 被外层销毁时，精准清理所有行
		eachSub.cleanup = () => {
			for (const row of rows) destroyRow(row);
			rows.length = 0;
		};

		const items = getter();
		switch ((ctx.changed as ArrayChangeDescriptor<T> | undefined)?.type) {
			case 'insert': {
				const change = ctx.changed as Extract<ArrayChangeDescriptor<T>, { type: 'insert' }>;
				const owner = ctx.owner!;
				const frag = owner.ownerDocument.createDocumentFragment();
				const newRows: RowRecord[] = [];
				for (let i = 0; i < change.items.length; i++) {
					const row = createRow(change.items[i], ctx, change.index + i);
					frag.appendChild(row.node);
					newRows.push(row);
				}
				// 单次 splice 代替循环内多次 splice（O(n+k) 代替 O(k·n)）
				rows.splice(change.index, 0, ...newRows);
				// Only update indices of rows that shifted (those after the insert point).
				// For append/push, change.index + inserted === rows.length — loop body is zero iterations.
				for (let i = change.index + change.items.length; i < rows.length; i++) rows[i].index = i;
				const refNode = rows[change.index + change.items.length]?.node as ChildNode | undefined;
				if (refNode) {
					refNode.before(frag);
				} else {
					owner.appendChild(frag);
				}
				break;
			}

			case 'remove': {
				const change = ctx.changed as Extract<ArrayChangeDescriptor<T>, { type: 'remove' }>;
				const removed = rows.splice(change.index, change.count);
				// Only update indices of rows that shifted (those after the remove point).
				// For pop from end, change.index === rows.length — loop body is zero iterations.
				for (let i = change.index; i < rows.length; i++) rows[i].index = i;
				for (const row of removed) destroyRow(row);
				break;
			}

			case 'update': {
				const change = ctx.changed as Extract<ArrayChangeDescriptor<T>, { type: 'update' }>;
				const idx = change.index;
				const oldRow = rows[idx];
				if (oldRow) {
					for (const sub of oldRow.subs) destroySubscription(sub);
					oldRow.subs.clear();
					oldRow.fieldSubs.clear();
					for (const fn of oldRow.refCleanups ?? []) fn();
					oldRow.refCleanups = undefined;
				}
				const row = createRow(change.item, ctx, idx);
				(oldRow?.node as ChildNode)?.replaceWith(row.node);
				rows[idx] = row;
				break;
			}

			case 'move': {
				const change = ctx.changed as Extract<ArrayChangeDescriptor<T>, { type: 'move' }>;
				const { from, to, count } = change;
				const owner = ctx.owner!;

				// 从 rows 数组中取出要移动的行
				const movedRows = rows.splice(from, count);

				// 插入到新位置
				rows.splice(to, 0, ...movedRows);
				// Only update indices in the affected range [min(from,to), end)
				const moveStart = Math.min(from, to);
				for (let i = moveStart; i < rows.length; i++) rows[i].index = i;

				// 移动 DOM 节点
				const refNode = rows[to + count]?.node as ChildNode | undefined;
				if (refNode) {
					refNode.before(...movedRows.map((r) => r.node));
				} else {
					for (const row of movedRows) {
						owner.appendChild(row.node);
					}
				}
				break;
			}

			case 'setField': {
				const change = ctx.changed as Extract<ArrayChangeDescriptor<T>, { type: 'setField' }>;
				for (const { index, field } of change.changes) {
					const row = rows[index];
					if (row) {
						const fields = Array.isArray(field) ? field : [field];
						for (const f of fields) {
							if (f === ROW_KEY) {
								// ROW_KEY: 快照所有 subs → 清理旧注册 → 执行（执行中 value() 自动注册新 key）
								const allSubs: Subscription[] = [];
								for (const subs of row.fieldSubs.values()) {
									for (const sub of subs) {
										allSubs.push(sub);
									}
								}
								for (const sub of allSubs) {
									for (const [k, s] of row.fieldSubs) {
										if (s.has(sub)) {
											s.delete(sub);
											if (s.size === 0) row.fieldSubs.delete(k);
										}
									}
									executeSubscription(sub);
								}
							} else {
								const subs = row.fieldSubs.get(f);
								if (subs) {
									const snapshot = Array.from(subs);
									for (const sub of snapshot) {
										for (const [k, s] of row.fieldSubs) {
											if (s.has(sub)) {
												s.delete(sub);
												if (s.size === 0) row.fieldSubs.delete(k);
											}
										}
										executeSubscription(sub);
									}
								}
							}
						}
					}
				}
				break;
			}

			default: {
				// case 'replace'：全量重建
				const owner = ctx.owner!;

				// Clear fast path：跳过逐行 destroySubscription，仅从信号 Maps 移除
				if (items.length === 0 && rows.length > 0) {
					for (const row of rows) {
						for (const sub of row.subs) destroySubscription(sub);
						for (const fn of row.refCleanups ?? []) fn();
					}
					// 安全清除 DOM：允许一个注释锚点（初次渲染 updateDOM 创建的空占位）。
					// 原判断 childNodes.length === rows.length 因该锚点恒差 1，快路径从未生效。
					const extra = owner.childNodes.length - rows.length;
					let safe = extra === 0;
					if (extra === 1) {
						for (const n of owner.childNodes) {
							if (n.nodeType === 8) { safe = true; break; } // COMMENT_NODE
						}
					}
					if (safe) {
						owner.replaceChildren();
					} else {
						for (const row of rows) (row.node as ChildNode).remove();
					}
					rows.length = 0;
					break;
				}

				// 批量清理所有行订阅的 JS 状态
				for (const row of rows) {
					for (const sub of row.subs) destroySubscription(sub);
					for (const fn of row.refCleanups ?? []) fn();
				}

				// 先删旧行
				if (owner.childNodes.length === rows.length) {
					owner.replaceChildren();
				} else {
					for (const row of rows) (row.node as ChildNode).remove();
				}
				// 再创建新行（用 fragment 批量追加，预分配避免 push 扩容）
				const frag = owner.ownerDocument.createDocumentFragment();
				rows.length = items.length;
				for (let i = 0; i < items.length; i++) {
					rows[i] = createRow(items[i], ctx, i);
					frag.appendChild(rows[i].node);
				}
				owner.appendChild(frag);
				break;
			}
		}

		ctx.skipUpdateDOM = true;
		return rows.map((r) => r.node);
	};
}

// ─── Reconcile ───────────────────────────────────────────────────────────────

/** O(n log n) Longest Increasing Subsequence. Returns indices in the original array that form the LIS. */
function longestIncreasingSubsequence(arr: number[]): number[] {
	const n = arr.length;
	if (n === 0) return [];
	const tails: number[] = []; // tails[i] = 长度为 i+1 的 LIS 的最小尾元素
	const tailIdx: number[] = []; // tails[i] 对应的原数组索引
	const prev: number[] = new Array(n).fill(-1); // 前驱索引，用于回溯

	for (let i = 0; i < n; i++) {
		const x = arr[i];
		let lo = 0,
			hi = tails.length;
		while (lo < hi) {
			const mid = (lo + hi) >> 1;
			if (tails[mid] < x) lo = mid + 1;
			else hi = mid;
		}
		if (lo > 0) prev[i] = tailIdx[lo - 1];
		if (lo === tails.length) {
			tails.push(x);
			tailIdx.push(i);
		} else {
			tails[lo] = x;
			tailIdx[lo] = i;
		}
	}

	// 回溯 LIS 索引
	const result: number[] = [];
	let k = tailIdx[tails.length - 1];
	while (k !== -1) {
		result.push(k);
		k = prev[k];
	}
	result.reverse();
	return result;
}

/**
 * Compare old and new arrays, generate minimal operations and execute them.
 * Uses LIS (Longest Increasing Subsequence) to identify elements that don't need to move.
 * Only elements NOT in the LIS are moved via editor.move.
 */
export function reconcile<T>(
	oldData: T[],
	newData: T[],
	editor: ArrayEditor<T>,
	keyFn: (item: T) => string | number,
	getter: SignalGetter<T[]>,
	isReactive: boolean,
) {
	const newKeys = newData.map(keyFn);
	const oldKeys = oldData.map(keyFn);

	// 1. 删除不在新数组中的项（从高到低，避免索引偏移）
	const newKeySet = new Set(newKeys);

	const toDelete: number[] = [];
	for (let i = 0; i < oldData.length; i++) {
		if (!newKeySet.has(oldKeys[i])) toDelete.push(i);
	}
	toDelete.sort((a, b) => b - a);
	for (const index of toDelete) editor.remove(index);

	// 2. 构建删除后 surviving items 的 key → 当前索引映射
	//    同时维护 idxToKey 数组用于 editor.move 后的增量更新
	const currentArr = getter.value;
	const currentKeyIdx = new Map<string | number, number>();
	const idxToKey: (string | number)[] = [];
	for (let i = 0; i < currentArr.length; i++) {
		const key = keyFn(currentArr[i]);
		currentKeyIdx.set(key, i);
		idxToKey.push(key);
	}

	// 3. 为新数组中的每个 surviving item，获取其当前索引
	// newToCurrent[i] = newData[i] 在 currentArr 中的索引，-1 表示新项
	const newToCurrent: number[] = [];
	for (let i = 0; i < newData.length; i++) {
		newToCurrent.push(currentKeyIdx.get(newKeys[i]) ?? -1);
	}

	// 4. 计算 surviving items 的 LIS（按当前索引的递增子序列）
	const existingCurrent = newToCurrent.filter((i) => i !== -1);
	const lisPositions = longestIncreasingSubsequence(existingCurrent);
	const lisSet = new Set(lisPositions);

	// 5. 从左到右处理新数组，执行 insert / move（连续新项批量插入，避免 O(n²)）
	let existingIdx = 0;
	let i = 0;
	while (i < newData.length) {
		if (newToCurrent[i] === -1) {
			// 新项：找到连续的新项范围，批量插入
			let end = i + 1;
			while (end < newData.length && newToCurrent[end] === -1) end++;
			if (end - i > 1) {
				editor.insert(i, ...newData.slice(i, end));
				idxToKey.splice(i, 0, ...newKeys.slice(i, end));
			} else {
				editor.insert(i, newData[i]);
				idxToKey.splice(i, 0, newKeys[i]);
			}
			// 更新被推移的 key 索引
			for (let j = end; j < idxToKey.length; j++) {
				currentKeyIdx.set(idxToKey[j], j);
			}
			// 设置新插入的 key
			for (let k = i; k < end; k++) {
				currentKeyIdx.set(newKeys[k], k);
			}
			i = end;
		} else {
			// 已有项
			if (!lisSet.has(existingIdx)) {
				// 不在 LIS 中，需要移动
				const curPos = currentKeyIdx.get(newKeys[i])!;
				if (curPos !== i) {
					editor.move(curPos, i);
					// 先同步 idxToKey，再重算 range 内所有索引
					idxToKey.splice(curPos, 1);
					idxToKey.splice(i, 0, newKeys[i]);
					for (let j = Math.min(curPos, i); j <= Math.max(curPos, i); j++) {
						currentKeyIdx.set(idxToKey[j], j);
					}
				}
			}
			existingIdx++;
			i++;
		}
	}

	// 6. 更新已有项的内容
	for (let i = 0; i < newData.length; i++) {
		if (newToCurrent[i] !== -1) {
			const oldItem = getter.value[i];
			if (oldItem !== newData[i]) {
				if (isReactive) {
					editor.update(i, newData[i]);
				} else {
					editor.update(i, newData[i], true);
				}
			}
		}
	}
}
