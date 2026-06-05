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
	| { type: 'setField'; changes: { index: number; field: string | symbol | (string | symbol)[] }[] };

/** 订阅整行的特殊 key，配合 editor.update(index, newRow, true) 使用 */
const ROW_KEY = Symbol('row');

export type ComputedAccessor = {
	/**
	 * 无参：自动订阅整行（ROW_KEY）
	 */
	(): () => unknown;
	/**
	 * 指定字段：订阅该字段的变更
	 */
	(key: string | symbol, getter: () => any): () => any;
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
	/** 整行替换 */
	update(index: number, value: T, custom?: boolean): void;
	/** 局部修改 */
	update(index: number, mutator: (row: T) => void, opt: string | string[]): void;
	/** 批量局部修改（相同 mutator） */
	update(indices: number[], mutator: (row: T) => void, opt: string | string[]): void;
	/** 批量局部修改（不同 mutator） */
	update(updates: SetFieldUpdate<T>[]): void;
};

export function arraySignal<T>(initialValue: T[]) {
	const [getter, setter] = signal<T[]>(initialValue);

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
		update(indexOrUpdates: number | number[] | SetFieldUpdate<T>[], value?: T | ((row: T) => void), opt?: string | string[] | boolean) {
			const arr = getter.value;
			if (typeof value !== 'function') {
				// 整行替换（indexOrUpdates 必须是 number，value 必须是 T）
				arr[indexOrUpdates as number] = value as T;
				if (opt === true) {
					setter(arr, { changed: { type: 'setField', changes: [{ index: indexOrUpdates as number, field: ROW_KEY }] }, force: true });
				} else {
					setter(arr, { changed: { type: 'update', index: indexOrUpdates as number, item: value as T }, force: true });
				}
			} else if (typeof indexOrUpdates === 'number') {
				// 单行局部修改
				(value as (row: T) => void)(arr[indexOrUpdates] as T);
				const field = typeof opt === 'string' ? opt : (opt as string[]);
				setter(arr, { changed: { type: 'setField', changes: [{ index: indexOrUpdates, field }] }, force: true });
			} else if (Array.isArray(indexOrUpdates) && typeof indexOrUpdates[0] === 'number') {
				// 批量局部修改（相同 mutator）
				const indices = indexOrUpdates as number[];
				const field = typeof opt === 'string' ? opt : (opt as string[]);
				for (const i of indices) {
					(value as (row: T) => void)(arr[i] as T);
				}
				setter(arr, { changed: { type: 'setField', changes: indices.map(i => ({ index: i, field })) }, force: true });
			} else {
				// 批量局部修改（不同 mutator）
				const updates = indexOrUpdates as SetFieldUpdate<T>[];
				for (const u of updates) {
					u.mutator(arr[u.index] as T);
				}
				setter(arr, { changed: { type: 'setField', changes: updates.map(u => ({ index: u.index, field: u.key })) }, force: true });
			}
		},
	};

	return [getter, setter, editor] as const;
}

// ─── each ────────────────────────────────────────────────────────────────────

export type IndexAccessor = () => number;

type RowRecord = {
	node: Node;
	rid: number;
	subs: Set<Subscription>;
	fieldSubs: Map<string | symbol, Subscription>;
};

export function each<T>(
	getter: SignalGetter<T[]>,
	renderItem: (item: T, computed: ComputedAccessor, index: IndexAccessor) => Node,
): (ctx: RenderCtx) => Node[] {
	let rid = 0;
	const rows: RowRecord[] = [];

	/** 空 index 函数，当 renderItem 不需要 index 参数时使用 */
	const NOOP_INDEX = () => -1;

	/** 为指定行创建 field 访问器（每行一个闭包，捕获 row） */
	function createComputedAccessor(row: RowRecord, item: T): ComputedAccessor {
		const accessor = ((key?: string | symbol, innerGetter?: () => any) => {
			// field() 无参：订阅整行
			if (key === undefined) {
				key = ROW_KEY;
				innerGetter = () => item;
			}
			return () => {
				const sub = getCurrentSub();
				if (sub) {
					row.fieldSubs.set(key!, sub);
					row.subs.add(sub);
				}
				return innerGetter!();
			};
		}) as ComputedAccessor;
		return accessor;
	}

	/** 为指定行创建 index 访问器（每行一个闭包，捕获 row） */
	function createIndexAccessor(row: RowRecord): IndexAccessor {
		return () => {
			getter({
				filter: (changed: ChangeDescriptor) => {
					const idx = rows.indexOf(row);
					if (idx === -1) return false;
					const c = changed as ArrayChangeDescriptor<T>;
					if (c.type === 'insert' && c.index <= idx) return true;
					if (c.type === 'remove' && c.index < idx) return true;
					return false;
				},
			});
			return rows.indexOf(row);
		};
	}

	/** 创建一行：renderItem → 转移 eachSub.children → row.subs → 清空 */
	function createRow(item: T, _ctx: RenderCtx): RowRecord {
		const row: RowRecord = { node: null!, rid: rid++, subs: new Set(), fieldSubs: new Map() };

		// indexAccessor 按需创建：renderItem.length < 3 表示用户没声明第三个参数
		const indexFn =
			renderItem.length >= 3 ? createIndexAccessor(row) : (NOOP_INDEX as IndexAccessor);
		row.node = renderItem(item, createComputedAccessor(row, item), indexFn);

		// 转移 eachSub.children 中 renderItem 期间新增的子订阅到 row.subs，然后清空
		// 这样 eachSub.children 始终为空，外层 cleanChildren(eachSub) 永远是 no-op
		const eachSub = getCurrentSub();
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
				for (const item of change.items) {
					const row = createRow(item, ctx);
					rows.push(row);
					frag.appendChild(row.node);
				}
				owner.appendChild(frag);
				break;
			}

			case 'pop': {
				const change = ctx.changed as Extract<ArrayChangeDescriptor<T>, { type: 'pop' }>;
				for (let i = 0; i < change.count; i++) {
					const row = rows.pop();
					if (row) destroyRow(row);
				}
				break;
			}

			case 'insert': {
				const change = ctx.changed as Extract<ArrayChangeDescriptor<T>, { type: 'insert' }>;
				const owner = ctx.owner!;
				const frag = owner.ownerDocument.createDocumentFragment();
				const newRows: RowRecord[] = [];
				for (let i = 0; i < change.items.length; i++) {
					const row = createRow(change.items[i], ctx);
					frag.appendChild(row.node);
					newRows.push(row);
				}
				// 单次 splice 代替循环内多次 splice（O(n+k) 代替 O(k·n)）
				rows.splice(change.index, 0, ...newRows);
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
				const row = createRow(change.item, ctx);
				(oldRow?.node as ChildNode)?.replaceWith(row.node);
				rows[idx] = row;
				break;
			}

			case 'setField': {
				const change = ctx.changed as Extract<ArrayChangeDescriptor<T>, { type: 'setField' }>;
				for (const { index, field } of change.changes) {
					const row = rows[index];
					if (row) {
						const fields = Array.isArray(field) ? field : [field];
						for (const f of fields) {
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
					for (const item of items) {
						const row = createRow(item, ctx);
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
