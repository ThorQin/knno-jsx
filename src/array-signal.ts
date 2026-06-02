import {
	type ChangeDescriptor,
	cleanChildren,
	destroySubscription,
	getCurrentSub,
	linkParent,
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

type FieldRecord = {
	sub: Subscription;
};

type RowRecord = {
	node: Node;
	rid: number;
	subs: Set<Subscription>;
	fieldSubs: Map<string, FieldRecord>;
};

export function each<T>(
	getter: SignalGetter<T[]>,
	renderItem: (item: T, field: FieldAccessor, index: IndexAccessor) => Node,
): (ctx: RenderCtx) => Node[] {
	let rid = 0;
	const rows: RowRecord[] = [];

	function createFieldHelper(row: RowRecord): FieldAccessor {
		return (key: string, innerGetter: () => any) => {
			return () => {
				// 在 track() 内执行时，getCurrentSub() 返回当前 field 订阅
				const sub = getCurrentSub();
				if (sub) {
					row.fieldSubs.set(key, { sub });
					// 手动建立父子关系，让 eachSub.children 包含 field 订阅
					linkParent(sub);
				}
				return innerGetter();
			};
		};
	}

	/** 创建 index 函数 + node 引用容器 */
	function createIndexFn() {
		const nodeRef = { current: null as Node | null };
		const indexFn = () => {
			getter({
				filter: (changed: ChangeDescriptor) => {
					const idx = rows.findIndex((r) => r.node === nodeRef.current);
					if (idx === -1) return false;
					const c = changed as ArrayChangeDescriptor<T>;
					if (c.type === 'insert' && c.index <= idx) return true;
					if (c.type === 'remove' && c.index < idx) return true;
					return false;
				},
			});
			return rows.findIndex((r) => r.node === nodeRef.current);
		};
		return { indexFn, nodeRef };
	}

	/** 创建一行：分配 rid，代理 eachSub.children.add 捕获子订阅 */
	function createRow(item: T, ctx: RenderCtx): RowRecord {
		const row: RowRecord = { node: null!, rid: rid++, subs: new Set(), fieldSubs: new Map() };

		const currentSub = getCurrentSub();

		// 代理 eachSub.children.add：renderItem 期间新增的子订阅自动收集到 row.subs
		let originalAdd: ((value: Subscription) => Set<Subscription>) | null = null;
		if (currentSub) {
			originalAdd = currentSub.children.add.bind(currentSub.children);
			currentSub.children.add = ((sub: Subscription) => {
				row.subs.add(sub);
				return originalAdd!(sub);
			}) as typeof originalAdd;
		}

		const { indexFn, nodeRef } = createIndexFn();
		nodeRef.current = renderItem(item, createFieldHelper(row), indexFn);
		row.node = nodeRef.current;

		// 恢复原始 add
		if (currentSub && originalAdd) {
			currentSub.children.add = originalAdd;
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
		const items = getter();
		switch ((ctx.changed as ArrayChangeDescriptor<T> | undefined)?.type) {
			case 'push': {
				const change = ctx.changed as Extract<ArrayChangeDescriptor<T>, { type: 'push' }>;
				for (const item of change.items) {
					const row = createRow(item, ctx);
					rows.push(row);
					ctx.owner!.appendChild(row.node);
				}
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
				const frag = ctx.owner!.ownerDocument.createDocumentFragment();
				for (let i = 0; i < change.items.length; i++) {
					const item = change.items[i];
					const idx = change.index + i;
					const row = createRow(item, ctx);
					frag.appendChild(row.node);
					rows.splice(idx, 0, row);
				}
				const refNode = rows[change.index + change.items.length]?.node as ChildNode | undefined;
				if (refNode) {
					refNode.before(frag);
				} else {
					ctx.owner!.appendChild(frag);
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
				// 清理旧订阅但保留旧 DOM 节点用于 replaceWith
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
					const record = row.fieldSubs.get(change.field);
					if (record) {
						// 将 field 订阅压入执行栈，让 fn 内的 getCurrentSub/linkParent 正确工作
						pushTracking(record.sub);
						const result = record.sub.fn();
						popTracking();
						updateDOM(record.sub, result);
					}
				}
				break;
			}

			default: {
				// case 'replace'
				const currentSub = getCurrentSub();
				if (currentSub) cleanChildren(currentSub);
				for (const row of rows) {
					for (const sub of row.subs) {
						destroySubscription(sub);
					}
					(row.node as ChildNode).remove();
				}
				rows.length = 0;
				for (const item of items) {
					const row = createRow(item, ctx);
					rows.push(row);
					ctx.owner!.appendChild(row.node);
				}
				break;
			}
		}

		ctx.skipUpdateDOM = true;
		return rows.map((r) => r.node);
	};
}
