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
	| { type: 'setField'; index: number; field: string };

export type FieldAccessor = (key: string, getter: () => any) => () => any;

// ─── ArrayEditor Factory ──────────────────────────────────────────────────────

export function arrayEditor<A extends unknown[], T = A[number]>() {
	return {
		push(prev: A, item: T): [A, ArrayChangeDescriptor<unknown>] {
			prev.push(item);
			return [prev, { type: 'push', items: [item] }];
		},

		pop(prev: A, count = 1): [A, ArrayChangeDescriptor<unknown>] {
			prev.splice(-count);
			return [prev, { type: 'pop', count }];
		},

		insert(prev: A, index: number, item: T): [A, ArrayChangeDescriptor<unknown>] {
			prev.splice(index, 0, item);
			return [prev, { type: 'insert', index, items: [item] }];
		},

		remove(prev: A, index: number, count = 1): [A, ArrayChangeDescriptor<unknown>] {
			prev.splice(index, count);
			return [prev, { type: 'remove', index, count }];
		},

		update(prev: A, index: number, item: T): [A, ArrayChangeDescriptor<unknown>] {
			prev[index] = item;
			return [prev, { type: 'update', index, item }];
		},

		setField(
			prev: A,
			index: number,
			key: string,
			mutator: (item: T) => void,
		): [A, ArrayChangeDescriptor<unknown>] {
			const item = prev[index];
			mutator(item as T);
			return [prev, { type: 'setField', index, field: key }];
		},
	};
}

export function arraySignal<T>(initialValue: T[]) {
	return signal(initialValue, arrayEditor<T[]>());
}

// ─── each ────────────────────────────────────────────────────────────────────

export type IndexAccessor = () => number;

type RowRecord = {
	node: Node;
	rid: number;
	subs: Set<Subscription>;
	fieldSubs: Map<string, Subscription>;
};

export function each<T>(
	getter: SignalGetter<T[]>,
	renderItem: (item: T, field: FieldAccessor, index: IndexAccessor) => Node,
): (ctx: RenderCtx) => Node[] {
	let rid = 0;
	const rows: RowRecord[] = [];

	/** 空 index 函数，当 renderItem 不需要 index 参数时使用 */
	const NOOP_INDEX = () => -1;

	/** 为指定行创建 field 访问器（每行一个闭包，捕获 row） */
	function createFieldAccessor(row: RowRecord): FieldAccessor {
		return (key: string, innerGetter: () => any) => {
			return () => {
				const sub = getCurrentSub();
				if (sub) {
					row.fieldSubs.set(key, sub);
					row.subs.add(sub);
				}
				return innerGetter();
			};
		};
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
		row.node = renderItem(item, createFieldAccessor(row), indexFn);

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
				const row = rows[change.index];
				if (row) {
					const sub = row.fieldSubs.get(change.field);
					if (sub) {
						pushTracking(sub);
						const result = sub.fn();
						popTracking();
						updateDOM(sub, result);
					}
				}
				break;
			}

			default: {
				// case 'replace'：全量重建
				const owner = ctx.owner!;

				// 先清理所有子订阅的 JS 状态（信号关联等）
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
					// === 原版（逐行删除 + 追加） ===
					// for (const row of rows) {
					// 	(row.node as ChildNode).remove();
					// }
					// rows.length = 0;
					// for (const item of items) {
					// 	const row = createRow(item, ctx);
					// 	rows.push(row);
					// 	owner.appendChild(row.node);
					// }

					// === 新版（先删旧行 DOM，再建新行，降低内存峰值） ===
					if (owner.childNodes.length === rows.length) {
						// 先批量清除旧 DOM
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
