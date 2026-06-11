import {
	type ChangeDescriptor,
	destroySubscription,
	getCurrentSub,
	popTracking,
	pushTracking,
	type RenderCtx,
	type SignalGetter,
	type Subscription,
	signal,
	updateDOM,
} from './signal.js';

// ─── Types ───────────────────────────────────────────────────────────────────

export type ArrayChangeDescriptor<T> =
	| { type: 'replace' }
	| { type: 'push'; items: T[] }
	| { type: 'pop'; count: number }
	| { type: 'insert'; index: number; items: T[] }
	| { type: 'remove'; index: number; count: number }
	| { type: 'update'; index: number; item: T }
	| { type: 'setField'; changes: { index: number; field: string | symbol | (string | symbol)[] }[] }
	| { type: 'move'; from: number; to: number; count: number };

/** 订阅整行的特殊 key，配合 editor.update(index, newRow, true) 使用 */
const ROW_KEY = Symbol('row');

export type ValueAccessor = {
	/**
	 * 无参：订阅整行，返回当前行数据
	 */
	(): unknown;
	/**
	 * 指定字段：getter 接收当前行数据，返回字段值
	 */
	<T>(key: string | symbol, getter: (row: T) => any): any;
};

export type SetFieldUpdate<T> = {
	index: number;
	mutator: (row: T) => void;
	key: string | string[];
};

export type ArrayEditor<T> = {
	/** 追加元素到数组末尾 */
	push(...items: T[]): void;
	/** 从末尾弹出元素 */
	pop(count?: number): void;
	/** 在指定位置插入元素 */
	insert(index: number, ...items: T[]): void;
	/** 从指定位置删除元素 */
	remove(index: number, count?: number): void;
	/** 移动元素（单个或多个） */
	move(from: number, to: number, count?: number): void;
	/** 整行替换 */
	update(index: number, value: T, custom?: boolean): void;
	/** 局部修改 */
	update(index: number, mutator: (row: T) => void, opt: string | string[]): void;
	/** 批量局部修改（相同 mutator） */
	update(indices: number[], mutator: (row: T) => void, opt: string | string[]): void;
	/** 批量局部修改（不同 mutator） */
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
			const isReactive = (getter as any).__isReactive ?? false;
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
			const arr = getter.value;
			arr.push(...items);
			setter(arr, { changed: { type: 'push', items }, force: true });
		},
		pop(count = 1) {
			const arr = getter.value;
			arr.splice(-count);
			setter(arr, { changed: { type: 'pop', count }, force: true });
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
			opt?: string | string[] | boolean,
		) {
			const arr = getter.value;
			if (typeof value !== 'function') {
				// 整行替换（indexOrUpdates 必须是 number，value 必须是 T）
				arr[indexOrUpdates as number] = value as T;
				if (opt === true) {
					setter(arr, {
						changed: {
							type: 'setField',
							changes: [{ index: indexOrUpdates as number, field: ROW_KEY }],
						},
						force: true,
					});
				} else {
					setter(arr, {
						changed: { type: 'update', index: indexOrUpdates as number, item: value as T },
						force: true,
					});
				}
			} else if (typeof indexOrUpdates === 'number') {
				// 单行局部修改
				(value as (row: T) => void)(arr[indexOrUpdates] as T);
				const field = typeof opt === 'string' ? opt : (opt as string[]);
				setter(arr, {
					changed: { type: 'setField', changes: [{ index: indexOrUpdates, field }] },
					force: true,
				});
			} else if (Array.isArray(indexOrUpdates) && typeof indexOrUpdates[0] === 'number') {
				// 批量局部修改（相同 mutator）
				const indices = indexOrUpdates as number[];
				const field = typeof opt === 'string' ? opt : (opt as string[]);
				for (const i of indices) {
					(value as (row: T) => void)(arr[i] as T);
				}
				setter(arr, {
					changed: { type: 'setField', changes: indices.map((i) => ({ index: i, field })) },
					force: true,
				});
			} else {
				// 批量局部修改（不同 mutator）
				const updates = indexOrUpdates as SetFieldUpdate<T>[];
				for (const u of updates) {
					u.mutator(arr[u.index] as T);
				}
				setter(arr, {
					changed: {
						type: 'setField',
						changes: updates.map((u) => ({ index: u.index, field: u.key })),
					},
					force: true,
				});
			}
		},
	};

	return [getter, wrappedSetter, editor] as const;
}

// ─── each ────────────────────────────────────────────────────────────────────

export type IndexAccessor = () => number;

type RowRecord = {
	node: Node;
	rid: number;
	subs: Set<Subscription>;
	fieldSubs: Map<string | symbol, Subscription>;
	/** 当前在 rows 数组中的索引，由 each 维护 */
	index: number;
	/** renderItem 返回函数（reactive 表达式），数据变化时需要整行重建 */
	isReactive: boolean;
};

export function each<T>(
	getter: SignalGetter<T[]>,
	renderItem: (item: T, value: ValueAccessor, index: IndexAccessor) => Node,
): (ctx: RenderCtx) => Node[] {
	let rid = 0;
	const rows: RowRecord[] = [];

	/** 空 index 函数，当 renderItem 不需要 index 参数时使用 */
	const NOOP_INDEX = () => -1;

	/** 为指定行创建 field 访问器（每行一个闭包，捕获 row） */
	function createValueAccessor(row: RowRecord, item: T, ownerSub: Subscription | undefined): ValueAccessor {
		const accessor = ((key?: string | symbol, innerGetter?: (row: any) => any) => {
			const sub = getCurrentSub();
			// sub === ownerSub 说明是 {value()} 误用，跳过注册
			const shouldRegister = sub && sub !== ownerSub;
			if (key === undefined) {
				// 无参：订阅整行，返回当前行数据
				if (shouldRegister) {
					row.fieldSubs.set(ROW_KEY, sub!);
					row.subs.add(sub!);
				}
				return getter.value[row.index];
			}
			// 指定字段：订阅字段，返回字段值
			if (shouldRegister) {
				row.fieldSubs.set(key, sub!);
				row.subs.add(sub!);
			}
			return innerGetter!(getter.value[row.index]);
		}) as ValueAccessor;
		return accessor;
	}

	/** 为指定行创建 index 访问器（每行一个闭包，捕获 row） */
	function createIndexAccessor(row: RowRecord): IndexAccessor {
		return () => {
			getter({
				filter: (changed: ChangeDescriptor) => {
					const idx = row.index;
					if (idx === -1) return false;
					const c = changed as ArrayChangeDescriptor<T>;
					if (c.type === 'insert' && c.index <= idx) return true;
					if (c.type === 'remove' && c.index < idx) return true;
					if (c.type === 'move') {
						const { from, to, count: moveCount } = c as Extract<ArrayChangeDescriptor<T>, { type: 'move' }>;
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

	/** 更新所有行的 index 字段，使其与 rows 数组位置一致 */
	function updateRowIndices(): void {
		for (let i = 0; i < rows.length; i++) {
			rows[i].index = i;
		}
	}

	/** 创建一行：renderItem → 转移 eachSub.children → row.subs → 清空 */
	function createRow(item: T, _ctx: RenderCtx, insertIndex = -1): RowRecord {
		const row: RowRecord = { node: null!, rid: rid++, subs: new Set(), fieldSubs: new Map(), index: insertIndex, isReactive: false };

		// indexAccessor 按需创建：renderItem.length < 3 表示用户没声明第三个参数
		const eachSub = getCurrentSub();
		const indexFn =
			renderItem.length >= 3 ? createIndexAccessor(row) : (NOOP_INDEX as IndexAccessor);
		let node = renderItem(item, createValueAccessor(row, item, eachSub), indexFn);

		// renderItem 返回函数 → reactive 表达式，调用它获取 DOM 元素
		if (typeof node === 'function') {
			row.isReactive = true;
			// 所有行共用 renderItem，只需检测一次
			if (!(getter as any).__isReactive) (getter as any).__isReactive = true;
			node = (node as () => Node)();
		}
		row.node = node as Node;

		// 转移 eachSub.children 中 renderItem 期间新增的子订阅到 row.subs，然后清空
		// 这样 eachSub.children 始终为空，外层 cleanChildren(eachSub) 永远是 no-op
		if (eachSub?.children) {
			for (const child of eachSub.children) {
				row.subs.add(child);
				child.parent = null;
			}
			eachSub.children.clear();
		}

		return row;
	}

	/** 销毁一行的所有子订阅并移除 DOM 节点 */
	function destroyRow(row: RowRecord): void {
		for (const sub of row.subs) {
			destroySubscription(sub);
		}
		row.subs.clear();
		row.fieldSubs.clear();
		(row.node as ChildNode).remove();
	}

	return (ctx: RenderCtx) => {
		const eachSub = getCurrentSub()!;

		// 设置 cleanup 回调：当 eachSub 被外层销毁时，精准清理所有行
		eachSub.cleanup = () => {
			for (const row of rows) {
				for (const sub of row.subs) {
					destroySubscription(sub);
				}
				(row.node as ChildNode).remove();
			}
			rows.length = 0;
		};

		const items = getter();
		switch ((ctx.changed as ArrayChangeDescriptor<T> | undefined)?.type) {
			case 'push': {
				const change = ctx.changed as Extract<ArrayChangeDescriptor<T>, { type: 'push' }>;
				const owner = ctx.owner!;
				const frag = owner.ownerDocument.createDocumentFragment();
				for (let i = 0; i < change.items.length; i++) {
					const row = createRow(change.items[i], ctx, rows.length + i);
					rows.push(row);
					frag.appendChild(row.node);
				}
				updateRowIndices();
				owner.appendChild(frag);
				break;
			}

			case 'pop': {
				const change = ctx.changed as Extract<ArrayChangeDescriptor<T>, { type: 'pop' }>;
				for (let i = 0; i < change.count; i++) {
					const row = rows.pop();
					if (row) destroyRow(row);
				}
				updateRowIndices();
				break;
			}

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
				updateRowIndices();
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
				updateRowIndices();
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
				updateRowIndices();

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
								// ROW_KEY 触发该行所有 field 订阅
								for (const [, sub] of row.fieldSubs) {
									pushTracking(sub);
									const result = sub.fn();
									popTracking();
									updateDOM(sub, result);
								}
							} else {
								const sub = row.fieldSubs.get(f);
								if (sub) {
									pushTracking(sub);
									const result = sub.fn();
									popTracking();
									updateDOM(sub, result);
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

				// 批量清理所有行订阅的 JS 状态
				for (const row of rows) {
					for (const sub of row.subs) destroySubscription(sub);
				}

				if (items.length === 0 && rows.length > 0) {
					// Clear：批量移除 DOM 节点
					if (owner.childNodes.length === rows.length) {
						// owner 的所有子节点都是 our rows，安全批量清除
						owner.replaceChildren();
					} else {
						// 有其他子节点，逐行删除
						for (const row of rows) {
							(row.node as ChildNode).remove();
						}
					}
					rows.length = 0;
				} else {
					// 先删旧行
					if (owner.childNodes.length === rows.length) {
						owner.replaceChildren();
					} else {
						for (const row of rows) (row.node as ChildNode).remove();
					}
					rows.length = 0;

					// 再创建新行（用 fragment 批量追加）
					const frag = owner.ownerDocument.createDocumentFragment();
					for (let i = 0; i < items.length; i++) {
						const row = createRow(items[i], ctx, i);
						rows.push(row);
						frag.appendChild(row.node);
					}
					owner.appendChild(frag);
				}
				break;
			}
		}

		ctx.skipUpdateDOM = true;
		return rows.map((r) => r.node);
	};
}

// ─── Reconcile ───────────────────────────────────────────────────────────────

/** O(n log n) 最长递增子序列，返回 LIS 中元素在原数组中的索引 */
function longestIncreasingSubsequence(arr: number[]): number[] {
	const n = arr.length;
	if (n === 0) return [];
	const tails: number[] = []; // tails[i] = 长度为 i+1 的 LIS 的最小尾元素
	const tailIdx: number[] = []; // tails[i] 对应的原数组索引
	const prev: number[] = new Array(n).fill(-1); // 前驱索引，用于回溯

	for (let i = 0; i < n; i++) {
		const x = arr[i];
		let lo = 0, hi = tails.length;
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
 * 对比新旧数组，生成最小操作序列并执行
 * 使用 LIS 算法识别不需要移动的元素，只对需要移动的元素执行 editor.move
 */
export function reconcile<T>(
	oldData: T[],
	newData: T[],
	editor: ArrayEditor<T>,
	keyFn: (item: T) => string | number,
	getter: SignalGetter<T[]>,
	isReactive: boolean,
) {
	// 1. 删除不在新数组中的项（从高到低，避免索引偏移）
	const newKeySet = new Set<string | number>();
	for (let i = 0; i < newData.length; i++) newKeySet.add(keyFn(newData[i]));

	const toDelete: number[] = [];
	for (let i = 0; i < oldData.length; i++) {
		if (!newKeySet.has(keyFn(oldData[i]))) toDelete.push(i);
	}
	toDelete.sort((a, b) => b - a);
	for (const index of toDelete) editor.remove(index);

	// 2. 构建删除后 surviving items 的 key → 当前索引映射
	const currentArr = getter.value;
	const currentKeyIdx = new Map<string | number, number>();
	for (let i = 0; i < currentArr.length; i++) {
		currentKeyIdx.set(keyFn(currentArr[i]), i);
	}

	// 3. 为新数组中的每个 surviving item，获取其当前索引
	// newToCurrent[i] = newData[i] 在 currentArr 中的索引，-1 表示新项
	const newToCurrent: number[] = [];
	for (let i = 0; i < newData.length; i++) {
		newToCurrent.push(currentKeyIdx.get(keyFn(newData[i])) ?? -1);
	}

	// 4. 计算 surviving items 的 LIS（按当前索引的递增子序列）
	const existingCurrent = newToCurrent.filter(i => i !== -1);
	const lisPositions = longestIncreasingSubsequence(existingCurrent);
	const lisSet = new Set(lisPositions);

	// 5. 从左到右处理新数组，执行 insert / move
	let existingIdx = 0;
	for (let i = 0; i < newData.length; i++) {
		if (newToCurrent[i] === -1) {
			// 新项，插入
			editor.insert(i, newData[i]);
		} else {
			// 已有项
			if (!lisSet.has(existingIdx)) {
				// 不在 LIS 中，需要移动
				const arr = getter.value;
				const key = keyFn(newData[i]);
				let curPos = -1;
				for (let j = i; j < arr.length; j++) {
					if (keyFn(arr[j]) === key) { curPos = j; break; }
				}
				if (curPos !== -1 && curPos !== i) {
					editor.move(curPos, i);
				}
			}
			existingIdx++;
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
